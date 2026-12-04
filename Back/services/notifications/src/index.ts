import {
  authentificationKeycloak,
  creerApplication,
  creerLogger,
  demarrer,
  ouvrirBase,
} from "@epouvante/commun";
import { DepotNotificationsPostgres } from "./depot-postgres.ts";
import { ServiceNotifications } from "./notification.ts";
import { creerRoutes } from "./routes.ts";

const logger = creerLogger("notifications");
const pool = await ouvrirBase("notifications", new URL("../migrations/", import.meta.url), logger);

// traiterAnnoncePubliee sera appelé par le consommateur Kafka à l'étape 5.
const service = new ServiceNotifications(new DepotNotificationsPostgres(pool));

const app = creerApplication({
  service: "notifications",
  logger,
  authentification: authentificationKeycloak(logger),
  routes: creerRoutes(service),
  estPret: () => pool.query("SELECT 1"),
});
demarrer(app, Number(process.env.PORT ?? 3002), logger, pool);
