import type { Metadata } from "next";
import { seConnecter } from "@/app/actions";
import { comptes } from "@/lib/comptes";

export const metadata: Metadata = { title: "Connexion" };

export default function PageConnexion() {
  return (
    <>
      <h1>Connexion</h1>
      <p>Cette version de démonstration propose des comptes fictifs, sans mot de passe.</p>
      <form action={seConnecter}>
        <ul className="comptes">
          {comptes.map((c) => (
            <li key={c.id}>
              <button name="compte" value={c.id}>
                Continuer avec {c.nom} ({c.role === "moderateur" ? "modération" : "membre"})
              </button>
            </li>
          ))}
        </ul>
      </form>
    </>
  );
}
