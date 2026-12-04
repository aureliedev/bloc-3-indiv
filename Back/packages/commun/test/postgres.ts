import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { GenericContainer, Wait } from "testcontainers";

const motDePasse = "test";

/** Démarre un PostgreSQL jetable, initialisé par le vrai script db/init. */
export async function demarrerPostgres() {
  const conteneur = await new GenericContainer("postgres:17")
    .withEnvironment({
      POSTGRES_PASSWORD: motDePasse,
      ANNONCES_DB_PASSWORD: motDePasse,
      NOTIFICATIONS_DB_PASSWORD: motDePasse,
      KEYCLOAK_DB_PASSWORD: motDePasse,
      SONARQUBE_DB_PASSWORD: motDePasse,
    })
    .withCopyDirectoriesToContainer([
      {
        source: fileURLToPath(new URL("../../../db/init", import.meta.url)),
        target: "/docker-entrypoint-initdb.d",
      },
    ])
    .withExposedPorts(5432)
    // PostgreSQL redémarre une fois après les scripts d'initialisation.
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
    .start();

  const pools: Pool[] = [];
  return {
    host: conteneur.getHost(),
    port: conteneur.getMappedPort(5432),
    motDePasse,
    connecter(utilisateur: string, base = utilisateur): Pool {
      const pool = new Pool({
        host: conteneur.getHost(),
        port: conteneur.getMappedPort(5432),
        user: utilisateur,
        database: base,
        password: motDePasse,
      });
      pools.push(pool);
      return pool;
    },
    async arreter(): Promise<void> {
      await Promise.all(pools.map((p) => p.end()));
      await conteneur.stop();
    },
  };
}
