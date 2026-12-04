"use client";

import { useActionState } from "react";
import { enregistrerInterets } from "@/app/actions";
import { categories, type Categorie } from "@/lib/annonce";
import { BoutonEnvoi } from "./bouton-envoi";
import { Message } from "./message";

export function FormulaireInterets({ choisis }: { choisis: Categorie[] }) {
  const [retour, action] = useActionState(enregistrerInterets, null);
  return (
    <form action={action}>
      <fieldset key={choisis.join()}>
        <legend>Me prévenir des nouvelles annonces dans ces catégories</legend>
        {Object.entries(categories).map(([valeur, texte]) => (
          <label key={valeur} className="choix">
            <input
              type="checkbox"
              name="categories"
              value={valeur}
              defaultChecked={choisis.includes(valeur as Categorie)}
            />
            {texte}
          </label>
        ))}
      </fieldset>
      <p className="aide">Pour ne plus recevoir de notifications, décochez tout.</p>
      <Message retour={retour} />
      <BoutonEnvoi enCours="Enregistrement…">Enregistrer</BoutonEnvoi>
    </form>
  );
}
