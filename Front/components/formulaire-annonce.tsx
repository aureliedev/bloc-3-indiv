"use client";

import { useActionState, useEffect, useRef } from "react";
import { publier, type EtatAnnonce } from "@/app/actions";
import { categories, typesAnnonce } from "@/lib/annonce";
import { BoutonEnvoi } from "./bouton-envoi";
import { Message } from "./message";

export function FormulaireAnnonce() {
  const [etat, action] = useActionState<EtatAnnonce, FormData>(publier, { cle: "initial" });
  const formulaire = useRef<HTMLFormElement>(null);
  const { saisie, erreurs = {} } = etat;

  useEffect(() => {
    formulaire.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [etat]);

  const lierErreur = (champ: keyof typeof erreurs, aide?: string) => ({
    "aria-invalid": erreurs[champ] ? true : undefined,
    "aria-describedby": [aide, erreurs[champ] && `${champ}-erreur`].filter(Boolean).join(" ") || undefined,
  });
  const afficherErreur = (champ: keyof typeof erreurs) =>
    erreurs[champ] && (
      <p className="erreur" id={`${champ}-erreur`}>
        Erreur : {erreurs[champ]}
      </p>
    );

  return (
    <form ref={formulaire} action={action} noValidate>
      <p>Tous les champs sont obligatoires, sauf la description.</p>

      <div key={etat.cle} className="champs">
        <div>
          <label htmlFor="titre">Titre</label>
          <p className="aide" id="titre-aide">
            De 3 à 100 caractères, par exemple « Figurine Nosferatu ».
          </p>
          <input id="titre" name="titre" required defaultValue={saisie?.titre} {...lierErreur("titre", "titre-aide")} />
          {afficherErreur("titre")}
        </div>

        <div>
          <label htmlFor="description">Description (facultative)</label>
          <p className="aide" id="description-aide">
            État de l&apos;article, ce que vous cherchez en échange… 1 000 caractères au maximum.
          </p>
          <textarea
            id="description"
            name="description"
            rows={5}
            defaultValue={saisie?.description}
            {...lierErreur("description", "description-aide")}
          />
          {afficherErreur("description")}
        </div>

        <div>
          <label htmlFor="categorie">Catégorie</label>
          <select
            id="categorie"
            name="categorie"
            required
            defaultValue={saisie?.categorie ?? ""}
            {...lierErreur("categorie")}
          >
            <option value="">Choisir une catégorie</option>
            {Object.entries(categories).map(([valeur, texte]) => (
              <option key={valeur} value={valeur}>
                {texte}
              </option>
            ))}
          </select>
          {afficherErreur("categorie")}
        </div>

        <fieldset aria-describedby={erreurs.type && "type-erreur"}>
          <legend>Vous proposez</legend>
          {Object.entries(typesAnnonce).map(([valeur, texte]) => (
            <label key={valeur} className="choix">
              <input
                type="radio"
                name="type"
                value={valeur}
                required
                defaultChecked={saisie?.type === valeur}
                {...lierErreur("type")}
              />
              {texte}
            </label>
          ))}
          {afficherErreur("type")}
        </fieldset>
      </div>

      <Message retour={etat.retour} />
      <BoutonEnvoi enCours="Publication…">Publier l&apos;annonce</BoutonEnvoi>
    </form>
  );
}
