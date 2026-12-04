import { after, before, describe } from "node:test";
import { migrer } from "@epouvante/commun";
import { demarrerPostgres } from "@epouvante/commun/test/postgres";
import type { Pool } from "pg";
import { DepotNotificationsPostgres } from "../../src/depot-postgres.ts";
import { verifierDepotNotifications } from "../contrat-depot.ts";

describe("dépôt de notifications PostgreSQL", () => {
  let pg: Awaited<ReturnType<typeof demarrerPostgres>>;
  let pool: Pool;

  before(async () => {
    pg = await demarrerPostgres();
    pool = pg.connecter("notifications");
    await migrer(pool, new URL("../../migrations/", import.meta.url));
  });
  after(() => pg?.arreter());

  verifierDepotNotifications(async () => {
    await pool.query("TRUNCATE interets, notifications");
    return new DepotNotificationsPostgres(pool);
  });
});
