import {
  authentificationKeycloak,
  consommerAnnonces,
  creerApplication,
  creerLogger,
  demarrer,
  ouvrirBase,
  Registry,
} from "@epouvante/commun";
import { DepotNotificationsPostgres } from "./depot-postgres.ts";
import { creerMetriques } from "./metriques.ts";
import { ServiceNotifications } from "./notification.ts";
import { creerRoutes } from "./routes.ts";

const logger = creerLogger("notifications");
const pool = await ouvrirBase("notifications", new URL("../migrations/", import.meta.url), logger);

const service = new ServiceNotifications(new DepotNotificationsPostgres(pool));
const registre = new Registry();
const metriques = creerMetriques(registre);

const consommateur = consommerAnnonces({
  service: "notifications",
  logger,
  async traiter(evenement) {
    const creees = await service.traiterAnnoncePubliee(evenement);
    metriques.surTraitement(evenement, creees);
    logger.info({ annonceId: evenement.annonceId, creees }, "annonce traitée");
  },
});

const app = creerApplication({
  service: "notifications",
  logger,
  authentification: authentificationKeycloak(logger),
  routes: creerRoutes(service),
  estPret: () => pool.query("SELECT 1"),
  registre,
});
demarrer(app, Number(process.env.PORT ?? 3002), logger, async () => {
  await consommateur.fermer();
  await pool.end();
});
