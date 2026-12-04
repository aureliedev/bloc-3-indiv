import { choisirAuthentification, creerApplication, creerLogger, demarrer } from "@epouvante/commun";
import { DepotNotificationsMemoire } from "./depot-memoire.ts";
import { ServiceNotifications } from "./notification.ts";
import { creerRoutes } from "./routes.ts";

const logger = creerLogger("notifications");

// traiterAnnoncePubliee sera appelé par le consommateur Kafka à l'étape 5.
const service = new ServiceNotifications(new DepotNotificationsMemoire());

const app = creerApplication({
  service: "notifications",
  logger,
  authentification: choisirAuthentification(process.env.AUTH_MODE),
  routes: creerRoutes(service),
});
demarrer(app, Number(process.env.PORT ?? 3002), logger);
