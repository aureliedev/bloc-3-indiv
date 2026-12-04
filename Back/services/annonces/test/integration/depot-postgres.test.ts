import { after, before, describe } from "node:test";
import { migrer } from "@epouvante/commun";
import { demarrerPostgres } from "@epouvante/commun/test/postgres";
import type { Pool } from "pg";
import { DepotAnnoncesPostgres } from "../../src/depot-postgres.ts";
import { verifierDepotAnnonces } from "../contrat-depot.ts";

describe("dépôt d'annonces PostgreSQL", () => {
  let pg: Awaited<ReturnType<typeof demarrerPostgres>>;
  let pool: Pool;

  before(async () => {
    pg = await demarrerPostgres();
    pool = pg.connecter("annonces");
    await migrer(pool, new URL("../../migrations/", import.meta.url));
  });
  after(() => pg?.arreter());

  verifierDepotAnnonces(async () => {
    await pool.query("TRUNCATE annonces");
    return new DepotAnnoncesPostgres(pool);
  });
});
