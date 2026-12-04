import type { AnnoncePubliee, Categorie } from "@epouvante/commun";
import type { Annonce, DepotAnnonces, EnvoyerEvenements } from "../src/annonce.ts";

/** Doublure de test : même comportement que PostgreSQL (voir contrat-depot.ts), sans Docker. */
export class DepotAnnoncesMemoire implements DepotAnnonces {
  readonly #annonces = new Map<string, Annonce>();
  #evenements: AnnoncePubliee[] = [];

  async ajouter(annonce: Annonce, evenement: AnnoncePubliee): Promise<void> {
    this.#annonces.set(annonce.id, annonce);
    this.#evenements.push(evenement);
  }

  async transmettreEvenements(envoyer: EnvoyerEvenements): Promise<number> {
    const lot = this.#evenements.splice(0, 100);
    if (lot.length === 0) return 0;
    try {
      await envoyer(lot);
    } catch (err) {
      this.#evenements.unshift(...lot);
      throw err;
    }
    return lot.length;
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
