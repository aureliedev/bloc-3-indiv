import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Grenze_Gotisch } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Compte } from "@/components/compte";
import { Navigation } from "@/components/navigation";
import "./globals.css";

// Police conçue pour la basse vision.
const texte = Atkinson_Hyperlegible({ variable: "--police-texte", subsets: ["latin"], weight: ["400", "700"] });
const titre = Grenze_Gotisch({ variable: "--police-titre", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = {
  title: {
    default: "La Petite Maison de l'Épouvante",
    template: "%s | La Petite Maison de l'Épouvante",
  },
  description: "L'espace de troc des passionnés d'horreur, de fantastique et d'heroic fantasy.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${texte.variable} ${titre.variable}`}>
      <body>
        <a className="evitement" href="#contenu">
          Aller au contenu
        </a>
        <header>
          <div className="bandeau">
            <Link href="/" className="marque">
              La Petite Maison de l&apos;Épouvante
            </Link>
            <div className="compte">
              <Suspense fallback={<span>Chargement du compte…</span>}>
                <Compte />
              </Suspense>
            </div>
          </div>
          <Navigation />
        </header>
        <main id="contenu" tabIndex={-1}>
          {children}
        </main>
        <footer>
          <p>Le lieu de rêve pour frissonner. Prototype de démonstration.</p>
        </footer>
      </body>
    </html>
  );
}
