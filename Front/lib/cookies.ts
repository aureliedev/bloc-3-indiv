import { EncryptJWT, jwtDecrypt } from "jose";
import { lireVariable } from "./environnement";

export interface Session {
  jeton: string;
  rafraichissement: string;
  /** Fin de validité du jeton, en millisecondes. */
  expireLe: number;
}

/** Valeurs à retrouver au retour de Keycloak, pour vérifier que la réponse correspond à la demande. */
export interface Demande {
  verificateur: string;
  etat: string;
  nonce: string;
}

export const COOKIE_SESSION = "session";
export const COOKIE_DEMANDE = "connexion";
// La session Keycloak expire d'elle-même après 30 minutes d'inactivité.
export const DUREE_SESSION = 30 * 60;
export const DUREE_DEMANDE = 10 * 60;

export const optionsCookie = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: lireVariable("FRONT_URL").startsWith("https:"),
  path: "/",
  maxAge,
});

function cle(): Uint8Array {
  const secret = Buffer.from(lireVariable("SESSION_SECRET"), "hex");
  if (secret.length !== 32) throw new Error("SESSION_SECRET doit contenir 64 caractères hexadécimaux");
  return secret;
}

/** Chiffre le contenu d'un cookie : le navigateur ne peut ni le lire ni le modifier. */
export const chiffrer = (usage: string, contenu: Session | Demande, duree: number): Promise<string> =>
  new EncryptJWT({ contenu })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setAudience(usage)
    .setExpirationTime(`${duree}s`)
    .encrypt(cle());

/** Renvoie undefined si le cookie est absent, expiré, modifié ou prévu pour un autre usage. */
export async function dechiffrer<T extends Session | Demande>(
  usage: string,
  valeur: string | undefined,
): Promise<T | undefined> {
  if (!valeur) return undefined;
  const secret = cle();
  try {
    const { payload } = await jwtDecrypt(valeur, secret, {
      audience: usage,
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    return payload.contenu as T;
  } catch {
    return undefined;
  }
}
