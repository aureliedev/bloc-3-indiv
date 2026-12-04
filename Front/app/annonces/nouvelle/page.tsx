import type { Metadata } from "next";
import { Suspense } from "react";
import { FormulaireAnnonce } from "@/components/formulaire-annonce";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Publier une annonce" };

export default function PageNouvelleAnnonce() {
  return (
    <>
      <h1>Publier une annonce</h1>
      <Suspense fallback={<p>Chargement du formulaire…</p>}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  await exigerUtilisateur();
  return <FormulaireAnnonce />;
}
