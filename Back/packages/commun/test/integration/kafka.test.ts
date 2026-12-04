import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as attendre } from "node:timers/promises";
import { pino } from "pino";
import { consommerAnnonces, creerEmetteur, type AnnoncePubliee } from "../../src/index.ts";
import { demarrerKafka } from "../kafka.ts";

const logger = pino({ level: "silent" });

const evenement = (titre: string): AnnoncePubliee => ({
  type: "annonce.publiee",
  annonceId: crypto.randomUUID(),
  auteurId: "id-alice",
  titre,
  categorie: "film",
  publieeLe: new Date().toISOString(),
});

async function jusqua(condition: () => boolean): Promise<void> {
  const limite = Date.now() + 20_000;
  while (!condition()) {
    if (Date.now() > limite) assert.fail("délai dépassé");
    await attendre(50);
  }
}

describe("échanges par Kafka", () => {
  let kafka: Awaited<ReturnType<typeof demarrerKafka>>;
  before(async () => {
    kafka = await demarrerKafka();
    process.env.KAFKA_BROKERS = kafka.adresse;
  });
  after(() => kafka?.arreter());

  it("réessaie un événement en échec, ignore un message invalide et ne retraite rien au redémarrage", async () => {
    const emetteur = creerEmetteur("test", logger);
    const recus: string[] = [];
    let pannes = 2;
    const ecouter = () =>
      consommerAnnonces({
        service: "lecteur",
        logger,
        pause: 10,
        async traiter(e) {
          if (e.titre === "difficile" && pannes-- > 0) throw new Error("base coupée");
          recus.push(e.titre);
        },
      });

    let consommateur = ecouter();
    await emetteur.envoyer([{ annonceId: "invalide" } as AnnoncePubliee, evenement("difficile"), evenement("facile")]);
    await jusqua(() => recus.length === 2);
    assert.deepEqual(recus.toSorted(), ["difficile", "facile"]);
    assert.equal(pannes, -1);
    await consommateur.fermer();

    // Envoyé pendant l'arrêt : traité au redémarrage, sans revoir les précédents.
    await emetteur.envoyer([evenement("pendant l'arrêt")]);
    consommateur = ecouter();
    await jusqua(() => recus.length === 3);
    await attendre(500);
    assert.equal(recus.length, 3);
    assert.equal(recus[2], "pendant l'arrêt");

    await consommateur.fermer();
    await emetteur.fermer();
  });
});

describe("Kafka arrêté", () => {
  it("fait échouer l'envoi, et laisse le consommateur s'arrêter proprement", async () => {
    process.env.KAFKA_BROKERS = "127.0.0.1:1";
    const emetteur = creerEmetteur("test", logger);
    await assert.rejects(emetteur.envoyer([evenement("perdu ?")]));
    await emetteur.fermer();

    const consommateur = consommerAnnonces({ service: "test", logger, pause: 10, traiter: async () => {} });
    await attendre(100);
    await consommateur.fermer();
  });

  it("exige KAFKA_BROKERS", () => {
    delete process.env.KAFKA_BROKERS;
    assert.throws(() => creerEmetteur("test", logger), /KAFKA_BROKERS/);
  });
});
