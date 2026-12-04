import { readdir, readFile } from "node:fs/promises";
import { Pool } from "pg";
import type { Logger } from "pino";

/** Connecte un service à sa base (base et utilisateur portent le nom du service) et la met à jour. */
export async function ouvrirBase(service: string, migrations: URL, logger: Logger): Promise<Pool> {
  const variable = `${service.toUpperCase()}_DB_PASSWORD`;
  const password = process.env[variable];
  if (!password) throw new Error(`${variable} est obligatoire`);

  // L'hôte et le port viennent de PGHOST et PGPORT, lus par pg.
  const pool = new Pool({ user: service, database: service, password, connectionTimeoutMillis: 5000 });
  // Sans cet écouteur, une coupure de PostgreSQL ferait planter le service.
  pool.on("error", (err) => logger.error({ err }, "connexion PostgreSQL perdue"));

  try {
    const appliquees = await migrer(pool, migrations);
    logger.info({ appliquees }, "base à jour");
    return pool;
  } catch (err) {
    await pool.end();
    throw err;
  }
}

/**
 * Applique dans l'ordre les fichiers .sql pas encore exécutés, et renvoie leurs noms.
 * Tout passe dans une transaction : en cas d'erreur, la base reste dans son état initial.
 */
export async function migrer(pool: Pool, dossier: URL): Promise<string[]> {
  const fichiers = (await readdir(dossier)).filter((f) => f.endsWith(".sql")).sort((a, b) => a.localeCompare(b, "en"));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Si plusieurs réplicas démarrent ensemble, un seul migre et les autres attendent.
    await client.query("SELECT pg_advisory_xact_lock(1)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS migrations (nom text PRIMARY KEY, appliquee_le timestamptz NOT NULL DEFAULT now())",
    );
    const { rows } = await client.query<{ nom: string }>("SELECT nom FROM migrations");
    const dejaAppliquees = new Set(rows.map((r) => r.nom));
    const nouvelles = fichiers.filter((f) => !dejaAppliquees.has(f));
    for (const nom of nouvelles) {
      await client.query(await readFile(new URL(nom, dossier), "utf8"));
      await client.query("INSERT INTO migrations (nom) VALUES ($1)", [nom]);
    }
    await client.query("COMMIT");
    return nouvelles;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
