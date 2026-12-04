import type { Express } from "express";
import { pino, type Logger } from "pino";

export function creerLogger(service: string): Logger {
  return pino({
    level: process.env.LOG_LEVEL ?? "info",
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

/** Démarre le serveur. À l'arrêt du conteneur, termine les requêtes en cours, puis appelle fermer. */
export function demarrer(app: Express, port: number, logger: Logger, fermer: () => Promise<void>): void {
  const serveur = app.listen(port, process.env.HOST ?? "0.0.0.0", (err) => {
    if (err) {
      logger.fatal({ err }, "démarrage impossible");
      process.exit(1);
    }
    logger.info({ port }, "service démarré");
  });

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      logger.info({ signal }, "arrêt demandé");
      serveur.close(() => {
        fermer().then(
          () => process.exit(0),
          (err) => {
            logger.error({ err }, "arrêt incomplet");
            process.exit(1);
          },
        );
      });
      setTimeout(() => process.exit(1), 8000).unref();
    });
  }
}
