"use server";

import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { estCategorie, lireSaisie, validerAnnonce, type Erreurs, type Saisie } from "@/lib/annonce";
import { choisirInterets, masquerAnnonce, publierAnnonce } from "@/lib/api";
import { exigerUtilisateur, fermerSession } from "@/lib/session";

export interface Retour {
  succes: boolean;
  message: string;
}

export interface EtatAnnonce {
  /** Change à chaque envoi, pour réafficher le formulaire avec les bonnes valeurs. */
  cle: string;
  saisie?: Saisie;
  erreurs?: Erreurs;
  retour?: Retour;
}

const indisponible: Retour = {
  succes: false,
  message: "Le service ne répond pas. Rien n'a été enregistré : réessayez dans un instant.",
};

export async function seDeconnecter(): Promise<void> {
  await fermerSession();
  redirect("/");
}

export async function publier(_etat: EtatAnnonce, formulaire: FormData): Promise<EtatAnnonce> {
  const utilisateur = await exigerUtilisateur();
  const cle = crypto.randomUUID();
  const saisie = lireSaisie(formulaire);
  const resultat = validerAnnonce(saisie);
  if ("erreurs" in resultat) return { cle, saisie, erreurs: resultat.erreurs };

  try {
    await publierAnnonce(utilisateur, resultat.annonce);
  } catch (err) {
    unstable_rethrow(err); // laisse passer les redirections
    console.error(err);
    return { cle, saisie, retour: indisponible };
  }
  return { cle, retour: { succes: true, message: `Annonce « ${saisie.titre} » publiée.` } };
}

export async function masquer(_retour: Retour | null, formulaire: FormData): Promise<Retour> {
  // Le rôle est contrôlé par le microservice annonces.
  const utilisateur = await exigerUtilisateur();
  try {
    const { titre } = await masquerAnnonce(utilisateur, String(formulaire.get("id")));
    refresh();
    return { succes: true, message: `Annonce « ${titre} » masquée.` };
  } catch (err) {
    unstable_rethrow(err); // laisse passer les redirections
    console.error(err);
    return { succes: false, message: "L'annonce n'a pas pu être masquée." };
  }
}

export async function enregistrerInterets(_retour: Retour | null, formulaire: FormData): Promise<Retour> {
  const utilisateur = await exigerUtilisateur();
  try {
    await choisirInterets(utilisateur, formulaire.getAll("categories").filter(estCategorie));
  } catch (err) {
    unstable_rethrow(err); // laisse passer les redirections
    console.error(err);
    return indisponible;
  }
  refresh();
  return { succes: true, message: "Centres d'intérêt enregistrés." };
}
