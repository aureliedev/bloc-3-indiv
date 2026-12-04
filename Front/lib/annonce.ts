export const categories = {
  figurine: "Figurines",
  jeu: "Jeux",
  film: "Films",
  bd: "Bandes dessinées",
  fanzine: "Fanzines",
  goodie: "Goodies",
} as const;
export type Categorie = keyof typeof categories;

export const typesAnnonce = { echange: "Échange", don: "Don" } as const;
export type TypeAnnonce = keyof typeof typesAnnonce;

export interface NouvelleAnnonce {
  titre: string;
  description: string;
  categorie: Categorie;
  type: TypeAnnonce;
}

export interface Annonce extends NouvelleAnnonce {
  id: string;
  auteurPseudo: string;
  publieeLe: string;
}

export interface Notification {
  id: string;
  annonceId: string;
  titre: string;
  categorie: Categorie;
  creeeLe: string;
}

export const estCategorie = (valeur: unknown): valeur is Categorie =>
  typeof valeur === "string" && Object.hasOwn(categories, valeur);

const estType = (valeur: string): valeur is TypeAnnonce => Object.hasOwn(typesAnnonce, valeur);

export type Saisie = Record<keyof NouvelleAnnonce, string>;
export type Erreurs = Partial<Record<keyof NouvelleAnnonce, string>>;

export function lireSaisie(formulaire: FormData): Saisie {
  const lire = (nom: string) => {
    const valeur = formulaire.get(nom);
    return typeof valeur === "string" ? valeur.trim() : "";
  };
  return {
    titre: lire("titre"),
    description: lire("description"),
    categorie: lire("categorie"),
    type: lire("type"),
  };
}

/**
 * Contrôle la saisie pour afficher des messages clairs.
 * Le microservice annonces refait ses propres contrôles : c'est lui qui fait autorité.
 */
export function validerAnnonce(saisie: Saisie): { annonce: NouvelleAnnonce } | { erreurs: Erreurs } {
  const { titre, description, categorie, type } = saisie;
  const erreurs: Erreurs = {};
  if (titre.length < 3) erreurs.titre = "Saisissez un titre d'au moins 3 caractères.";
  else if (titre.length > 100) erreurs.titre = "Raccourcissez le titre : 100 caractères au maximum.";
  if (description.length > 1000) {
    erreurs.description = "Raccourcissez la description : 1 000 caractères au maximum.";
  }
  if (!estCategorie(categorie)) erreurs.categorie = "Choisissez une catégorie.";
  if (!estType(type)) erreurs.type = "Indiquez si vous échangez ou donnez l'article.";

  if (Object.keys(erreurs).length > 0 || !estCategorie(categorie) || !estType(type)) return { erreurs };
  return { annonce: { titre, description, categorie, type } };
}
