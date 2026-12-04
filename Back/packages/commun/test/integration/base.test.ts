import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { pino } from "pino";
import { migrer, ouvrirBase } from "../../src/index.ts";
import { demarrerPostgres } from "../postgres.ts";

describe("base PostgreSQL", () => {
  let pg: Awaited<ReturnType<typeof demarrerPostgres>>;
  let chemin: string;
  let dossier: URL;

  before(async () => {
    pg = await demarrerPostgres();
  });
  after(() => pg?.arreter());
  beforeEach(async () => {
    chemin = await mkdtemp(join(tmpdir(), "migrations-"));
    dossier = pathToFileURL(`${chemin}/`);
  });

  const ecrire = (nom: string, sql: string) => writeFile(join(chemin, nom), sql);

  it("interdit à un service de se connecter à la base d'un autre", async () => {
    await assert.rejects(pg.connecter("annonces", "notifications").query("SELECT 1"), /permission denied/);
    await assert.rejects(pg.connecter("notifications", "annonces").query("SELECT 1"), /permission denied/);
  });

  it("applique chaque migration une seule fois, même avec des démarrages simultanés", async () => {
    const pool = pg.connecter("annonces");
    await ecrire("001_a.sql", "CREATE TABLE a (i int)");
    await ecrire("002_b.sql", "ALTER TABLE a ADD COLUMN j int");
    const resultats = await Promise.all([migrer(pool, dossier), migrer(pool, dossier), migrer(pool, dossier)]);
    assert.deepEqual(resultats.flat(), ["001_a.sql", "002_b.sql"]);
    await rm(chemin, { recursive: true });
  });

  it("annule tout si une migration échoue", async () => {
    const pool = pg.connecter("notifications");
    await ecrire("001_ok.sql", "CREATE TABLE ok (i int)");
    await ecrire("002_ko.sql", "CREATE TABL erreur");
    await assert.rejects(migrer(pool, dossier), /syntax error/);
    const { rows } = await pool.query("SELECT to_regclass('ok') AS ok, to_regclass('migrations') AS migrations");
    assert.deepEqual(rows[0], { ok: null, migrations: null });
    await rm(chemin, { recursive: true });
  });

  it("ouvre la base d'un service à partir de son environnement", async () => {
    const logger = pino({ level: "silent" });
    await assert.rejects(ouvrirBase("keycloak", dossier, logger), /KEYCLOAK_DB_PASSWORD/);

    Object.assign(process.env, { PGHOST: pg.host, PGPORT: String(pg.port), KEYCLOAK_DB_PASSWORD: pg.motDePasse });
    await ecrire("001_c.sql", "CREATE TABLE c (i int)");
    const pool = await ouvrirBase("keycloak", dossier, logger);
    assert.equal((await pool.query("SELECT * FROM c")).rowCount, 0);
    await pool.end();
    await rm(chemin, { recursive: true });
  });
});
