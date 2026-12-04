import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListeAnnonces } from "@/components/liste-annonces";
import { categories, estCategorie } from "@/lib/annonce";
import { listerAnnonces } from "@/lib/api";
import { formaterDate } from "@/lib/dates";
import { utilisateurCourant } from "@/lib/session";

export const metadata: Metadata = {
  // Le modèle de titre du layout ne s'applique pas à la page du même dossier.
  title: { absolute: "Annonces de troc | La Petite Maison de l'Épouvante" },
};

type Props = Pick<PageProps<"/">, "searchParams">;

export default function PageAnnonces({ searchParams }: Props) {
  return (
    <>
      <h1>Annonces de troc</h1>
      <p>Figurines, films, jeux : échangez ou donnez entre passionnés.</p>
      <Suspense fallback={<p>Chargement des annonces…</p>}>
        <Annonces searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Annonces({ searchParams }: Props) {
  const { categorie } = await searchParams;
  const filtre = estCategorie(categorie) ? categorie : undefined;
  const [annonces, utilisateur] = await Promise.all([listerAnnonces(filtre), utilisateurCourant()]);

  return (
    <>
      <nav aria-label="Filtrer par catégorie" className="filtres">
        <ul>
          <li>
            <Link href="/" aria-current={filtre ? undefined : "true"}>
              Toutes
            </Link>
          </li>
          {Object.entries(categories).map(([valeur, texte]) => (
            <li key={valeur}>
              <Link href={`/?categorie=${valeur}`} aria-current={filtre === valeur ? "true" : undefined}>
                {texte}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <ListeAnnonces
        annonces={annonces.map((a) => ({ ...a, date: formaterDate(a.publieeLe) }))}
        peutModerer={utilisateur?.role === "moderateur"}
      />
    </>
  );
}
