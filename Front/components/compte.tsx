import Link from "next/link";
import { seDeconnecter } from "@/app/actions";
import { utilisateurCourant } from "@/lib/session";

export async function Compte() {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return <Link href="/connexion">Se connecter</Link>;
  return (
    <form action={seDeconnecter}>
      <span>
        {utilisateur.nom}
        {utilisateur.admin && " (admin)"}
      </span>
      <button type="submit" className="discret">Se déconnecter</button>
    </form>
  );
}
