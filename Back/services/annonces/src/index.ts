import { choisirAuthentification, creerApplication, creerLogger, demarrer } from "@epouvante/commun";
import { ServiceAnnonces } from "./annonce.ts";
import { DepotAnnoncesMemoire } from "./depot-memoire.ts";
import { creerRoutes } from "./routes.ts";

const logger = creerLogger("annonces");

// L'événement est seulement journalisé pour l'instant : il partira dans Kafka à l'étape 5.
const service = new ServiceAnnonces(new DepotAnnoncesMemoire(), async (evenement) => {
  logger.info({ evenement }, "événement non transmis (Kafka absent)");
});

const app = creerApplication({
  service: "annonces",
  logger,
  authentification: choisirAuthentification(process.env.AUTH_MODE),
  routes: creerRoutes(service),
});
demarrer(app, Number(process.env.PORT ?? 3001), logger);
