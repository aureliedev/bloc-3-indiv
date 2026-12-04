import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Connexion" };

type Props = Pick<PageProps<"/connexion">, "searchParams">;

export default function PageConnexion({ searchParams }: Props) {
  return (
    <>
      <h1>Connexion</h1>
      <Suspense>
        <Erreur searchParams={searchParams} />
      </Suspense>
      <p>Connectez-vous pour publier une annonce et recevoir des notifications.</p>
      {/* Liens simples, et non <Link> : ces adresses renvoient vers Keycloak. */}
      <p className="actions">
        <a className="bouton" href="/auth/connexion">
          Se connecter
        </a>
        <a className="bouton discret" href="/auth/connexion?inscription=1">
          Créer un compte
        </a>
      </p>
    </>
  );
}

async function Erreur({ searchParams }: Props) {
  if (!(await searchParams).erreur) return null;
  return (
    <p role="alert" className="message erreur">
      La connexion n&apos;a pas abouti. Réessayez.
    </p>
  );
}
