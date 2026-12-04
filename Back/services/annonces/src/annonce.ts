import { randomUUID } from "node:crypto";
import {
  ErreurHttp,
  schemaCategorie,
  type AnnoncePubliee,
  type Categorie,
  type Utilisateur,
} from "@epouvante/commun";
import { z } from "zod";

export const schemaNouvelleAnnonce = z.object({
  titre: z.string().trim().min(3).max(100),
  description: z.string().trim().max(1000).default(""),
  categorie: schemaCategorie,
  type: z.enum(["echange", "don"]),
});
export type NouvelleAnnonce = z.infer<typeof schemaNouvelleAnnonce>;

export interface Annonce extends NouvelleAnnonce {
  id: string;
  auteurId: string;
  /** Copié à la publication, car l'identifiant Keycloak est illisible. */
  auteurPseudo: string;
  statut: "publiee" | "masquee";
  publieeLe: string;
}

export type EnvoyerEvenements = (evenements: AnnoncePubliee[]) => Promise<void>;

export interface DepotAnnonces {
  /** Enregistre l'annonce et son événement ensemble : soit les deux, soit aucun. */
  ajouter(annonce: Annonce, evenement: AnnoncePubliee): Promise<void>;
  /**
   * Envoie les événements en attente et les retire si l'envoi réussit. Renvoie leur nombre.
   * Une panne juste après l'envoi peut provoquer un second envoi, jamais une perte.
   */
  transmettreEvenements(envoyer: EnvoyerEvenements): Promise<number>;
  /** Annonces visibles, de la plus récente à la plus ancienne. */
  listerPubliees(categorie?: Categorie): Promise<Annonce[]>;
  /** Renvoie l'annonce masquée, ou undefined si elle n'existe pas. */
  masquer(id: string): Promise<Annonce | undefined>;
}

export class ServiceAnnonces {
  readonly #depot: DepotAnnonces;

  constructor(depot: DepotAnnonces) {
    this.#depot = depot;
  }

  async publier(auteur: Utilisateur, donnees: NouvelleAnnonce): Promise<Annonce> {
    const annonce: Annonce = {
      ...donnees,
      id: randomUUID(),
      auteurId: auteur.id,
      auteurPseudo: auteur.pseudo,
      statut: "publiee",
      publieeLe: new Date().toISOString(),
    };
    await this.#depot.ajouter(annonce, {
      type: "annonce.publiee",
      annonceId: annonce.id,
      auteurId: auteur.id,
      titre: annonce.titre,
      categorie: annonce.categorie,
      publieeLe: annonce.publieeLe,
    });
    return annonce;
  }

  lister(categorie?: Categorie): Promise<Annonce[]> {
    return this.#depot.listerPubliees(categorie);
  }

  async masquer(id: string): Promise<Annonce> {
    const annonce = await this.#depot.masquer(id);
    if (!annonce) throw new ErreurHttp(404, "Annonce introuvable");
    return annonce;
  }
}
