import {
  authentificationKeycloak,
  creerApplication,
  creerEmetteur,
  creerLogger,
  demarrer,
  ouvrirBase,
} from "@epouvante/commun";
import { ServiceAnnonces } from "./annonce.ts";
import { DepotAnnoncesPostgres } from "./depot-postgres.ts";
import { demarrerRelais } from "./relais.ts";
import { creerRoutes } from "./routes.ts";

const logger = creerLogger("annonces");
const pool = await ouvrirBase("annonces", new URL("../migrations/", import.meta.url), logger);

const depot = new DepotAnnoncesPostgres(pool);
const emetteur = creerEmetteur("annonces", logger);
const relais = demarrerRelais({ depot, envoyer: emetteur.envoyer, logger });

const app = creerApplication({
  service: "annonces",
  logger,
  authentification: authentificationKeycloak(logger),
  routes: creerRoutes(new ServiceAnnonces(depot)),
  estPret: () => pool.query("SELECT 1"),
});
demarrer(app, Number(process.env.PORT ?? 3001), logger, async () => {
  await relais.arreter();
  await emetteur.fermer();
  await pool.end();
});
