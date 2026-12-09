import { randomUUID } from "node:crypto";
import express, { type Express, type RequestHandler, type Router } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import { collectDefaultMetrics, Histogram, Registry } from "prom-client";
import { gestionErreurs, routeInconnue } from "./erreurs.ts";

interface Options {
  service: string;
  logger: Logger;
  authentification: RequestHandler;
  routes: Router;
  /** Échoue si une dépendance indispensable (la base) est inaccessible. */
  estPret?: () => Promise<unknown>;
  /** Registre des métriques, pour que le service y ajoute les siennes. */
  registre?: Registry;
}

/** Socle commun aux microservices : sécurité HTTP, logs, métriques, santé et erreurs. */
export function creerApplication({
  service,
  logger,
  authentification,
  routes,
  estPret,
  registre = new Registry(),
}: Options): Express {
  const app = express();
  registre.setDefaultLabels({ service });
  collectDefaultMetrics({ register: registre });

  app.use(helmet());

  app.get("/health", (_req, res) => {
    res.json({ statut: "ok", service });
  });
  // /health : le processus répond. /ready : il peut traiter des requêtes.
  // Distincts pour que Kubernetes ne redémarre pas le service quand seule la base est en panne.
  app.get("/ready", async (_req, res) => {
    try {
      await estPret?.();
      res.json({ statut: "pret", service });
    } catch (err) {
      logger.warn({ err }, "service non prêt");
      res.status(503).json({ statut: "indisponible", service });
    }
  });
  app.get("/metrics", async (_req, res) => {
    res.type(registre.contentType).send(await registre.metrics());
  });

  // Placé après les routes techniques, pour ne pas noyer les logs sous les sondes.
  app.use(observer(logger, registre));
  app.use(express.json({ limit: "20kb" }));
  app.use(authentification);
  app.use(routes);
  app.use(routeInconnue);
  app.use(gestionErreurs(logger));
  return app;
}

function observer(logger: Logger, registre: Registry): RequestHandler {
  const duree = new Histogram({
    name: "http_request_duration_seconds",
    help: "Durée des requêtes HTTP en secondes",
    labelNames: ["methode", "route", "statut"] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registre],
  });

  return (req, res, next) => {
    const debut = performance.now();
    const requeteId = randomUUID();
    res.locals.requeteId = requeteId;
    res.set("x-request-id", requeteId);

    res.on("finish", () => {
      const ms = performance.now() - debut;
      // Le modèle de route (/annonces/:id) et non l'URL, pour borner le nombre de séries.
      const route: string = req.route?.path ?? "inconnue";
      duree.observe({ methode: req.method, route, statut: res.statusCode }, ms / 1000);
      logger.info(
        {
          requeteId,
          methode: req.method,
          chemin: req.originalUrl.split("?")[0],
          statut: res.statusCode,
          dureeMs: Math.round(ms),
          utilisateurId: res.locals.utilisateur?.id,
        },
        "requete",
      );
    });
    next();
  };
}
