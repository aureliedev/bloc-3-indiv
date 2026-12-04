import "server-only";
import { decodeJwt } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESSION, dechiffrer, type Session } from "./cookies";
import { terminerSession } from "./keycloak";

export interface Utilisateur {
  nom: string;
  /** Sert à l'affichage : les droits sont contrôlés par les microservices. */
  admin: boolean;
  /** À ne jamais transmettre à un composant client. */
  jeton: string;
}

const lireSession = async () =>
  dechiffrer<Session>(COOKIE_SESSION, (await cookies()).get(COOKIE_SESSION)?.value);

export async function utilisateurCourant(): Promise<Utilisateur | undefined> {
  const session = await lireSession();
  if (!session) return undefined;
  // Le jeton vient directement de Keycloak et le cookie est chiffré : sa signature n'est pas revérifiée ici.
  const { preferred_username, realm_access } = decodeJwt<{
    preferred_username: string;
    realm_access?: { roles: string[] };
  }>(session.jeton);
  return {
    nom: preferred_username,
    admin: realm_access?.roles.includes("admin") ?? false,
    jeton: session.jeton,
  };
}

export async function exigerUtilisateur(): Promise<Utilisateur> {
  return (await utilisateurCourant()) ?? redirect("/connexion");
}

export async function fermerSession(): Promise<void> {
  const session = await lireSession();
  (await cookies()).delete(COOKIE_SESSION);
  // Si Keycloak est injoignable, la personne est tout de même déconnectée du site.
  if (session) await terminerSession(session).catch((err) => console.error(err));
}
