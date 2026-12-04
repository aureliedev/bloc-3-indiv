import type { Categorie } from "@epouvante/commun";
import type { Annonce, DepotAnnonces } from "./annonce.ts";

/** Stockage temporaire, perdu à l'arrêt. Remplacé par PostgreSQL à l'étape 2. */
export class DepotAnnoncesMemoire implements DepotAnnonces {
  readonly #annonces = new Map<string, Annonce>();

  async ajouter(annonce: Annonce): Promise<void> {
    this.#annonces.set(annonce.id, annonce);
  }

  async listerPubliees(categorie?: Categorie): Promise<Annonce[]> {
    return [...this.#annonces.values()]
      .filter((a) => a.statut === "publiee" && (!categorie || a.categorie === categorie))
      .reverse();
  }

  async masquer(id: string): Promise<Annonce | undefined> {
    const annonce = this.#annonces.get(id);
    if (!annonce) return undefined;
    const masquee: Annonce = { ...annonce, statut: "masquee" };
    this.#annonces.set(id, masquee);
    return masquee;
  }
}
