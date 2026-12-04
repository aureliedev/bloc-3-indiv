import type { Categorie } from "@epouvante/commun";
import type { Pool } from "pg";
import type { DepotNotifications, Notification } from "./notification.ts";

type Ligne = Omit<Notification, "creeeLe"> & { creeeLe: Date };

export class DepotNotificationsPostgres implements DepotNotifications {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async lireInterets(utilisateurId: string): Promise<Categorie[]> {
    const { rows } = await this.#pool.query<{ categories: Categorie[] }>(
      "SELECT categories FROM interets WHERE utilisateur_id = $1",
      [utilisateurId],
    );
    return rows[0]?.categories ?? [];
  }

  async remplacerInterets(utilisateurId: string, categories: Categorie[]): Promise<void> {
    await this.#pool.query(
      `INSERT INTO interets (utilisateur_id, categories) VALUES ($1, $2)
       ON CONFLICT (utilisateur_id) DO UPDATE SET categories = EXCLUDED.categories`,
      [utilisateurId, categories],
    );
  }

  async trouverInteresses(categorie: Categorie): Promise<string[]> {
    const { rows } = await this.#pool.query<{ utilisateur_id: string }>(
      "SELECT utilisateur_id FROM interets WHERE categories @> ARRAY[$1::text]",
      [categorie],
    );
    return rows.map((r) => r.utilisateur_id);
  }

  async ajouter(n: Notification): Promise<boolean> {
    const { rowCount } = await this.#pool.query(
      `INSERT INTO notifications (id, utilisateur_id, annonce_id, titre, categorie, creee_le)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (utilisateur_id, annonce_id) DO NOTHING`,
      [n.id, n.utilisateurId, n.annonceId, n.titre, n.categorie, n.creeeLe],
    );
    return rowCount === 1;
  }

  async lister(utilisateurId: string): Promise<Notification[]> {
    const { rows } = await this.#pool.query<Ligne>(
      `SELECT id, utilisateur_id AS "utilisateurId", annonce_id AS "annonceId", titre, categorie, creee_le AS "creeeLe"
       FROM notifications WHERE utilisateur_id = $1 ORDER BY creee_le DESC`,
      [utilisateurId],
    );
    return rows.map((ligne) => ({ ...ligne, creeeLe: ligne.creeeLe.toISOString() }));
  }
}
