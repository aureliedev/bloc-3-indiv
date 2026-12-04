import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { comptes, type Utilisateur } from "./comptes";

const COOKIE = "session_demo";

// Connexion SIMULÉE : le cookie contient seulement l'identifiant d'un compte fictif.
function verifierMode(): void {
  if (process.env.AUTH_MODE !== "simulee") {
    throw new Error("AUTH_MODE doit valoir « simulee » (seul mode disponible avant Keycloak)");
  }
}

export async function utilisateurCourant(): Promise<Utilisateur | undefined> {
  const id = (await cookies()).get(COOKIE)?.value;
  verifierMode();
  return comptes.find((c) => c.id === id);
}

export async function exigerUtilisateur(): Promise<Utilisateur> {
  return (await utilisateurCourant()) ?? redirect("/connexion");
}

export async function ouvrirSession(id: unknown): Promise<boolean> {
  verifierMode();
  const compte = comptes.find((c) => c.id === id);
  if (!compte) return false;
  (await cookies()).set(COOKIE, compte.id, { httpOnly: true, sameSite: "lax", path: "/" });
  return true;
}

export async function fermerSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
