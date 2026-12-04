import {
  choisirAuthentification,
  creerApplication,
  creerLogger,
  demarrer,
  ouvrirBase,
} from "@epouvante/commun";
import { ServiceAnnonces } from "./annonce.ts";
import { DepotAnnoncesPostgres } from "./depot-postgres.ts";
import { creerRoutes } from "./routes.ts";

const logger = creerLogger("annonces");
const pool = await ouvrirBase("annonces", new URL("../migrations/", import.meta.url), logger);

// L'événement est seulement journalisé pour l'instant : il partira dans Kafka à l'étape 5.
const service = new ServiceAnnonces(new DepotAnnoncesPostgres(pool), async (evenement) => {
  logger.info({ evenement }, "événement non transmis (Kafka absent)");
});

const app = creerApplication({
  service: "annonces",
  logger,
  authentification: choisirAuthentification(process.env.AUTH_MODE),
  routes: creerRoutes(service),
  estPret: () => pool.query("SELECT 1"),
});
demarrer(app, Number(process.env.PORT ?? 3001), logger, pool);
