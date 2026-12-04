import { randomUUID } from "node:crypto";
import { schemaCategorie, type AnnoncePubliee, type Categorie } from "@epouvante/commun";
import { z } from "zod";

// Une liste vide est acceptée : c'est la façon de ne plus recevoir de notifications.
export const schemaInterets = z.object({
  categories: z.array(schemaCategorie).transform((liste) => [...new Set(liste)].sort((a, b) => a.localeCompare(b, "en"))),
});

export interface Notification {
  id: string;
  utilisateurId: string;
  annonceId: string;
  titre: string;
  categorie: Categorie;
  creeeLe: string;
}

export interface DepotNotifications {
  lireInterets(utilisateurId: string): Promise<Categorie[]>;
  remplacerInterets(utilisateurId: string, categories: Categorie[]): Promise<void>;
  trouverInteresses(categorie: Categorie): Promise<string[]>;
  /** Renvoie false si l'utilisateur a déjà été notifié de cette annonce. */
  ajouter(notification: Notification): Promise<boolean>;
  /** Notifications de l'utilisateur, de la plus récente à la plus ancienne. */
  lister(utilisateurId: string): Promise<Notification[]>;
}

export class ServiceNotifications {
  readonly #depot: DepotNotifications;

  constructor(depot: DepotNotifications) {
    this.#depot = depot;
  }

  lireInterets(utilisateurId: string): Promise<Categorie[]> {
    return this.#depot.lireInterets(utilisateurId);
  }

  async choisirInterets(utilisateurId: string, categories: Categorie[]): Promise<Categorie[]> {
    await this.#depot.remplacerInterets(utilisateurId, categories);
    return categories;
  }

  lister(utilisateurId: string): Promise<Notification[]> {
    return this.#depot.lister(utilisateurId);
  }

  /**
   * Notifie les personnes intéressées, sauf l'auteur, et renvoie le nombre de créations.
   * Peut être rejoué sans créer de doublon : Kafka peut livrer un événement plusieurs fois.
   */
  async traiterAnnoncePubliee(evenement: AnnoncePubliee): Promise<number> {
    const interesses = await this.#depot.trouverInteresses(evenement.categorie);
    let creees = 0;
    for (const utilisateurId of interesses) {
      if (utilisateurId === evenement.auteurId) continue;
      const ajoutee = await this.#depot.ajouter({
        id: randomUUID(),
        utilisateurId,
        annonceId: evenement.annonceId,
        titre: evenement.titre,
        categorie: evenement.categorie,
        creeeLe: new Date().toISOString(),
      });
      if (ajoutee) creees++;
    }
    return creees;
  }
}
