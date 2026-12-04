import { setTimeout as attendre } from "node:timers/promises";
import Confluent from "@confluentinc/kafka-javascript";
import type { Logger } from "pino";
import { schemaAnnoncePubliee, type AnnoncePubliee } from "./evenements.ts";

const { Kafka, logLevel } = Confluent.KafkaJS;
type Client = InstanceType<typeof Kafka>;
type LoggerKafka = Confluent.KafkaJS.Logger;

export const SUJET_ANNONCES = "annonces";

function creerClient(service: string, logger: Logger): Client {
  const adresses = process.env.KAFKA_BROKERS;
  if (!adresses) throw new Error("KAFKA_BROKERS est obligatoire");
  const loggerKafka: LoggerKafka = {
    debug: (message) => logger.trace({ source: "kafka" }, message),
    info: (message) => logger.debug({ source: "kafka" }, message),
    warn: (message) => logger.warn({ source: "kafka" }, message),
    error: (message) => logger.error({ source: "kafka" }, message),
    namespace: () => loggerKafka,
    setLogLevel: () => {},
  };
  return new Kafka({
    kafkaJS: { clientId: service, brokers: adresses.split(","), logLevel: logLevel.WARN, logger: loggerKafka },
  });
}

/** Crée le sujet s'il n'existe pas. Trois partitions : jusqu'à trois réplicas se partagent les messages. */
async function creerSujet(client: Client): Promise<void> {
  const admin = client.admin({ kafkaJS: { retry: { retries: 0 } } });
  await admin.connect();
  try {
    await admin.createTopics({ topics: [{ topic: SUJET_ANNONCES, numPartitions: 3, replicationFactor: 1 }] });
  } finally {
    await admin.disconnect();
  }
}

export interface Emetteur {
  /** Se termine quand Kafka a confirmé l'enregistrement de tous les événements ; échoue sinon. */
  envoyer(evenements: AnnoncePubliee[]): Promise<void>;
  fermer(): Promise<void>;
}

/** La connexion n'est ouverte qu'au premier envoi : le service démarre même si Kafka est arrêté. */
export function creerEmetteur(service: string, logger: Logger): Emetteur {
  const client = creerClient(service, logger);
  let producteur: ReturnType<Client["producer"]> | undefined;

  return {
    async envoyer(evenements) {
      if (!producteur) {
        await creerSujet(client);
        const nouveau = client.producer({
          kafkaJS: { acks: -1, retry: { retries: 0 } },
          // Au-delà, l'envoi échoue : le relais réessaiera.
          "message.timeout.ms": 5000,
        });
        await nouveau.connect();
        producteur = nouveau;
      }
      await producteur.send({
        topic: SUJET_ANNONCES,
        messages: evenements.map((e) => ({ key: e.annonceId, value: JSON.stringify(e) })),
      });
    },
    async fermer() {
      await producteur?.disconnect();
    },
  };
}

interface OptionsConsommateur {
  service: string;
  logger: Logger;
  traiter: (evenement: AnnoncePubliee) => Promise<void>;
  /** Pause avant de reprendre après une erreur, en millisecondes. */
  pause?: number;
}

export interface Consommateur {
  fermer(): Promise<void>;
}

/**
 * Traite les événements d'annonces, au moins une fois chacun : un message n'est validé
 * qu'après son traitement, et il est représenté si celui-ci échoue.
 */
export function consommerAnnonces({ service, logger, traiter, pause = 1000 }: OptionsConsommateur): Consommateur {
  const client = creerClient(service, logger);
  const arret = new AbortController();
  let consommateur: ReturnType<Client["consumer"]> | undefined;

  const ouvrir = async () => {
    await creerSujet(client);
    const nouveau = client.consumer({
      kafkaJS: { groupId: service, fromBeginning: true, retry: { retries: 0 } },
    });
    await nouveau.connect();
    consommateur = nouveau;
    await nouveau.subscribe({ topics: [SUJET_ANNONCES] });
    await nouveau.run({
      eachMessage: async ({ partition, message }) => {
        const evenement = lire(message.value);
        if (!evenement) {
          // Le réessayer bloquerait la partition. Il reste lisible dans Kafka à cette position.
          logger.error({ partition, position: message.offset }, "événement invalide ignoré");
          return;
        }
        try {
          await traiter(evenement);
        } catch (err) {
          logger.error({ err, annonceId: evenement.annonceId }, "événement non traité, nouvel essai");
          await attendre(pause, undefined, { signal: arret.signal }).catch(() => {});
          throw err;
        }
      },
    });
    logger.info("à l'écoute des annonces");
  };

  // Kafka peut démarrer après le service : on réessaie, puis le client gère lui-même les coupures.
  const demarrage = (async () => {
    while (!arret.signal.aborted) {
      try {
        await ouvrir();
        return;
      } catch (err) {
        logger.warn({ err }, "Kafka inaccessible, nouvel essai");
        await consommateur?.disconnect().catch(() => {});
        consommateur = undefined;
        await attendre(pause, undefined, { signal: arret.signal }).catch(() => {});
      }
    }
  })();

  return {
    async fermer() {
      arret.abort();
      await demarrage;
      await consommateur?.disconnect();
    },
  };
}

function lire(valeur: Buffer | null): AnnoncePubliee | undefined {
  try {
    return schemaAnnoncePubliee.parse(JSON.parse(String(valeur)));
  } catch {
    return undefined;
  }
}
