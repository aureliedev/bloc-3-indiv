import type { Metadata } from "next";
import { Suspense } from "react";
import { FormulaireInterets } from "@/components/formulaire-interets";
import { lireInterets } from "@/lib/api";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Mes centres d'intérêt" };

export default function PageInterets() {
  return (
    <>
      <h1>Mes centres d&apos;intérêt</h1>
      <Suspense fallback={<p>Chargement de vos choix…</p>}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  return <FormulaireInterets choisis={await lireInterets(await exigerUtilisateur())} />;
}
