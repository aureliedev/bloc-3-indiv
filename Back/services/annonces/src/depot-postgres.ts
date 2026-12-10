import type { AnnoncePubliee, Categorie } from "@epouvante/commun";
import type { Pool, PoolClient } from "pg";
import {
  LIMITE_LISTE,
  type Annonce,
  type DepotAnnonces,
  type EnvoyerEvenements,
  type EtatEvenements,
} from "./annonce.ts";

type Ligne = Omit<Annonce, "publieeLe"> & { publieeLe: Date };

const colonnes = `id, auteur_id AS "auteurId", auteur_pseudo AS "auteurPseudo", titre, description, categorie, type, statut, publiee_le AS "publieeLe"`;

const versAnnonce = (ligne: Ligne): Annonce => ({ ...ligne, publieeLe: ligne.publieeLe.toISOString() });

export class DepotAnnoncesPostgres implements DepotAnnonces {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async ajouter(a: Annonce, evenement: AnnoncePubliee): Promise<void> {
    await this.#transaction(async (client) => {
      await client.query(
        `INSERT INTO annonces (id, auteur_id, auteur_pseudo, titre, description, categorie, type, statut, publiee_le)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [a.id, a.auteurId, a.auteurPseudo, a.titre, a.description, a.categorie, a.type, a.statut, a.publieeLe],
      );
      await client.query("INSERT INTO evenements (contenu) VALUES ($1)", [evenement]);
    });
  }

  transmettreEvenements(envoyer: EnvoyerEvenements): Promise<number> {
    return this.#transaction(async (client) => {
      // SKIP LOCKED : plusieurs réplicas se répartissent les événements au lieu de les envoyer en double.
      const { rows } = await client.query<{ id: string; contenu: AnnoncePubliee }>(
        "SELECT id, contenu FROM evenements ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED",
      );
      if (rows.length === 0) return 0;
      await envoyer(rows.map((r) => r.contenu));
      await client.query("DELETE FROM evenements WHERE id = ANY($1::bigint[])", [rows.map((r) => r.id)]);
      return rows.length;
    });
  }

  async etatEvenements(): Promise<EtatEvenements> {
    const { rows } = await this.#pool.query<{ nombre: number; age: number }>(
      "SELECT count(*)::int AS nombre, coalesce(extract(epoch FROM now() - min(cree_le)), 0)::float AS age FROM evenements",
    );
    return { nombre: rows[0]!.nombre, plusAncienSecondes: rows[0]!.age };
  }

  async #transaction<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.#pool.connect();
    let erreur: Error | undefined;
    try {
      await client.query("BEGIN");
      const resultat = await action(client);
      await client.query("COMMIT");
      return resultat;
    } catch (err) {
      // Si l'annulation échoue aussi, la connexion est perdue : elle est retirée du pool.
      await client.query("ROLLBACK").catch((e: Error) => {
        erreur = e;
      });
      throw err;
    } finally {
      client.release(erreur);
    }
  }

  async listerPubliees(categorie?: Categorie): Promise<Annonce[]> {
    const { rows } = await this.#pool.query<Ligne>(
      `SELECT ${colonnes} FROM annonces
       WHERE statut = 'publiee' ${categorie ? "AND categorie = $1" : ""}
       ORDER BY publiee_le DESC LIMIT ${LIMITE_LISTE}`,
      categorie ? [categorie] : [],
    );
    return rows.map(versAnnonce);
  }

  async masquer(id: string): Promise<Annonce | undefined> {
    const { rows } = await this.#pool.query<Ligne>(
      `UPDATE annonces SET statut = 'masquee' WHERE id = $1 RETURNING ${colonnes}`,
      [id],
    );
    return rows[0] && versAnnonce(rows[0]);
  }
}
