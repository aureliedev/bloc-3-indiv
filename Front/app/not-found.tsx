import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page introuvable" };

export default function PageIntrouvable() {
  return (
    <>
      <h1>Page introuvable</h1>
      <p>
        Cette page n&apos;existe pas ou plus. <Link href="/">Voir les annonces</Link>
      </p>
    </>
  );
}
