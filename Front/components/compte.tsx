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
        {utilisateur.role === "moderateur" && " (modération)"}
      </span>
      <button className="discret">Se déconnecter</button>
    </form>
  );
}
