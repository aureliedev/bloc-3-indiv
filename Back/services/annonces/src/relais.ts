import { setTimeout as attendre } from "node:timers/promises";
import type { Logger } from "pino";
import type { DepotAnnonces, EnvoyerEvenements } from "./annonce.ts";

interface Options {
  depot: Pick<DepotAnnonces, "transmettreEvenements">;
  envoyer: EnvoyerEvenements;
  logger: Logger;
  /** Appelé à chaque échec d'envoi (mesures). */
  surEchec?: () => void;
  /** Délais en millisecondes, entre deux lectures et après un échec. */
  intervalle?: number;
  pause?: number;
}

/** Transmet en continu les événements enregistrés en base. Si Kafka est arrêté, ils attendent. */
export function demarrerRelais({ depot, envoyer, logger, surEchec, intervalle = 500, pause = 3000 }: Options) {
  const arret = new AbortController();
  const boucle = (async () => {
    while (!arret.signal.aborted) {
      let delai = intervalle;
      try {
        const nombre = await depot.transmettreEvenements(envoyer);
        if (nombre > 0) {
          logger.info({ nombre }, "événements transmis à Kafka");
          delai = 0; // il en reste peut-être
        }
      } catch (err) {
        logger.warn({ err }, "événements non transmis, nouvel essai");
        surEchec?.();
        delai = pause;
      }
      await attendre(delai, undefined, { signal: arret.signal }).catch(() => {});
    }
  })();

  return {
    async arreter(): Promise<void> {
      arret.abort();
      await boucle;
    },
  };
}
