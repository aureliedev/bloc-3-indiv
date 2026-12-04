import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { migrer } from "@epouvante/commun";
import { demarrerPostgres } from "@epouvante/commun/test/postgres";
import type { Pool } from "pg";
import { DepotAnnoncesPostgres } from "../../src/depot-postgres.ts";
import { annonce, evenement, verifierDepotAnnonces } from "../contrat-depot.ts";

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
    await pool.query("TRUNCATE annonces, evenements");
    return new DepotAnnoncesPostgres(pool);
  });

  it("n'enregistre pas l'événement si l'annonce est refusée", async () => {
    await pool.query("TRUNCATE annonces, evenements");
    const depot = new DepotAnnoncesPostgres(pool);
    const a = annonce({});
    await depot.ajouter(a, evenement(a));
    await assert.rejects(depot.ajouter(a, evenement(a)), /duplicate key/);
    assert.equal((await pool.query("SELECT 1 FROM evenements")).rowCount, 1);
  });
});
