import type { RequestHandler } from "express";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { pino } from "pino";
import { verifierJeton, type Role } from "../src/index.ts";

const EMETTEUR = "http://keycloak.test/realms/epouvante";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const cles = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256" }] });

/** Vraie vérification des jetons, avec une clé de test à la place de celle de Keycloak. */
export const authentificationTest: RequestHandler = verifierJeton(EMETTEUR, cles, pino({ level: "silent" }));

export const signer = (contenu: JWTPayload = {}, cle: CryptoKey = privateKey): Promise<string> =>
  new SignJWT({
    iss: EMETTEUR,
    aud: "api-troc",
    sub: "id-alice",
    preferred_username: "alice",
    realm_access: { roles: ["membre"] },
    exp: Math.floor(Date.now() / 1000) + 60,
    ...contenu,
  })
    .setProtectedHeader({ alg: "RS256" })
    .sign(cle);

/** En-tête d'une personne connectée, dont l'identifiant est « id-<pseudo> ». */
export async function connecter(pseudo: string, ...roles: Role[]): Promise<Record<string, string>> {
  const jeton = await signer({ sub: `id-${pseudo}`, preferred_username: pseudo, realm_access: { roles } });
  return { authorization: `Bearer ${jeton}` };
}
