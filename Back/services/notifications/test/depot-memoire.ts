import type { Categorie } from "@epouvante/commun";
import type { DepotNotifications, Notification } from "../src/notification.ts";

/** Doublure de test : même comportement que PostgreSQL (voir contrat-depot.ts), sans Docker. */
export class DepotNotificationsMemoire implements DepotNotifications {
  readonly #interets = new Map<string, Categorie[]>();
  readonly #notifications: Notification[] = [];

  async lireInterets(utilisateurId: string): Promise<Categorie[]> {
    return this.#interets.get(utilisateurId) ?? [];
  }

  async remplacerInterets(utilisateurId: string, categories: Categorie[]): Promise<void> {
    this.#interets.set(utilisateurId, categories);
  }

  async trouverInteresses(categorie: Categorie): Promise<string[]> {
    return [...this.#interets]
      .filter(([, categories]) => categories.includes(categorie))
      .map(([utilisateurId]) => utilisateurId);
  }

  async ajouter(notification: Notification): Promise<boolean> {
    const existe = this.#notifications.some(
      (n) => n.utilisateurId === notification.utilisateurId && n.annonceId === notification.annonceId,
    );
    if (!existe) this.#notifications.push(notification);
    return !existe;
  }

  async lister(utilisateurId: string): Promise<Notification[]> {
    return this.#notifications.filter((n) => n.utilisateurId === utilisateurId).reverse();
  }
}
