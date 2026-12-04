import { Pool } from "pg";

// Connexion configurée par les variables PGHOST, PGPORT, PGUSER, PGPASSWORD et PGDATABASE.
export const pool = new Pool({ connectionTimeoutMillis: 5000 });

// Sans cet écouteur, une coupure de PostgreSQL ferait planter le serveur.
pool.on("error", (err) => {
  console.error("Erreur PostgreSQL :", err.message);
});
