import type { Express } from "express";
import { pino, type Logger } from "pino";

export function creerLogger(service: string): Logger {
  return pino({
    level: process.env.LOG_LEVEL ?? "info",
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

/** Démarre le serveur et termine les requêtes en cours avant l'arrêt du conteneur. */
export function demarrer(app: Express, port: number, logger: Logger): void {
  const serveur = app.listen(port, (err) => {
    if (err) {
      logger.fatal({ err }, "démarrage impossible");
      process.exit(1);
    }
    logger.info({ port }, "service démarré");
  });

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      logger.info({ signal }, "arrêt demandé");
      serveur.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 8000).unref();
    });
  }
}
