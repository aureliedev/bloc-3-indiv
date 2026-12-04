import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";
import { z } from "zod";

z.config(z.locales.fr());

/** Erreur attendue, dont le message peut être renvoyé au client. */
export class ErreurHttp extends Error {
  readonly statut: number;

  constructor(statut: number, message: string) {
    super(message);
    this.statut = statut;
  }
}

export const routeInconnue: RequestHandler = () => {
  throw new ErreurHttp(404, "Route inconnue");
};

export function gestionErreurs(logger: Logger): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof z.ZodError) {
      res.status(400).json({
        erreur: "Données invalides",
        details: err.issues.map((i) => ({ champ: i.path.join("."), message: i.message })),
      });
      return;
    }
    if (err instanceof ErreurHttp) {
      res.status(err.statut).json({ erreur: err.message });
      return;
    }
    // Erreurs de lecture du corps par Express : JSON mal formé, corps trop volumineux...
    if (err?.expose === true && err.status >= 400 && err.status < 500) {
      res.status(err.status).json({ erreur: "Requête illisible" });
      return;
    }
    // Le détail reste dans les logs : il ne doit pas fuiter vers le client.
    logger.error({ err, requeteId: res.locals.requeteId }, "erreur inattendue");
    res.status(500).json({ erreur: "Erreur interne" });
  };
}
