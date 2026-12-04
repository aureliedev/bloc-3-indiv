"use client";

import { useActionState, useEffect, useRef } from "react";
import { masquer } from "@/app/actions";
import { categories, typesAnnonce, type Annonce } from "@/lib/annonce";
import { Message } from "./message";

interface Props {
  annonces: (Annonce & { date: string })[];
  peutMasquer: boolean;
}

export function ListeAnnonces({ annonces, peutMasquer }: Props) {
  const [retour, action] = useActionState(masquer, null);
  const zone = useRef<HTMLDivElement>(null);

  // Le bouton utilisé disparaît avec l'annonce : le focus est ramené sur le message.
  useEffect(() => {
    if (retour) zone.current?.focus();
  }, [retour]);

  return (
    <>
      <div ref={zone} tabIndex={-1}>
        <Message retour={retour} />
      </div>
      {annonces.length === 0 ? (
        <p>Aucune annonce pour le moment.</p>
      ) : (
        <ul className="annonces">
          {annonces.map((a) => (
            <li key={a.id}>
              <article>
                <p className="etiquettes">
                  <span className={`type ${a.type}`}>{typesAnnonce[a.type]}</span> {categories[a.categorie]}
                </p>
                <h2>{a.titre}</h2>
                {a.description && <p className="description">{a.description}</p>}
                <p className="aide">
                  Proposé par {a.auteurPseudo}, le <time dateTime={a.publieeLe}>{a.date}</time>
                </p>
                {peutMasquer && (
                  <form
                    action={action}
                    onSubmit={(e) => {
                      if (!confirm(`Masquer définitivement l'annonce « ${a.titre} » ?`)) e.preventDefault();
                    }}
                  >
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" className="discret">
                      Masquer<span className="invisible"> l&apos;annonce « {a.titre} »</span>
                    </button>
                  </form>
                )}
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
