import type { AnnoncePubliee, Categorie } from "@epouvante/commun";
import {
  LIMITE_LISTE,
  type Annonce,
  type DepotAnnonces,
  type EnvoyerEvenements,
  type EtatEvenements,
} from "../src/annonce.ts";

/** Doublure de test : même comportement que PostgreSQL (voir contrat-depot.ts), sans Docker. */
export class DepotAnnoncesMemoire implements DepotAnnonces {
  readonly #annonces = new Map<string, Annonce>();
  #evenements: AnnoncePubliee[] = [];
  #creesLe: number[] = [];

  async ajouter(annonce: Annonce, evenement: AnnoncePubliee): Promise<void> {
    this.#annonces.set(annonce.id, annonce);
    this.#evenements.push(evenement);
    this.#creesLe.push(Date.now());
  }

  async transmettreEvenements(envoyer: EnvoyerEvenements): Promise<number> {
    const lot = this.#evenements.splice(0, 100);
    const dates = this.#creesLe.splice(0, 100);
    if (lot.length === 0) return 0;
    try {
      await envoyer(lot);
    } catch (err) {
      this.#evenements.unshift(...lot);
      this.#creesLe.unshift(...dates);
      throw err;
    }
    return lot.length;
  }

  async etatEvenements(): Promise<EtatEvenements> {
    const plusAncien = this.#creesLe[0];
    return {
      nombre: this.#evenements.length,
      plusAncienSecondes: plusAncien === undefined ? 0 : (Date.now() - plusAncien) / 1000,
    };
  }

  async listerPubliees(categorie?: Categorie): Promise<Annonce[]> {
    return [...this.#annonces.values()]
      .filter((a) => a.statut === "publiee" && (!categorie || a.categorie === categorie))
      .reverse()
      .slice(0, LIMITE_LISTE);
  }

  async masquer(id: string): Promise<Annonce | undefined> {
    const annonce = this.#annonces.get(id);
    if (!annonce) return undefined;
    const masquee: Annonce = { ...annonce, statut: "masquee" };
    this.#annonces.set(id, masquee);
    return masquee;
  }
}
