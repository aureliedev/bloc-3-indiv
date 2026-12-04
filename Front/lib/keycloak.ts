import * as oidc from "openid-client";
import type { Demande, Session } from "./cookies";
import { lireVariable } from "./environnement";

const CHEMIN = "/realms/epouvante";

/** Adresse de Keycloak vue par le serveur : dans Docker, elle diffère de celle du navigateur. */
const adresseInterne = () => (process.env.KEYCLOAK_INTERNE_URL ?? lireVariable("KEYCLOAK_URL")) + CHEMIN;

function configuration(): oidc.Configuration {
  const publique = lireVariable("KEYCLOAK_URL") + CHEMIN;
  const interne = adresseInterne();
  const config = new oidc.Configuration(
    {
      issuer: publique,
      authorization_endpoint: `${publique}/protocol/openid-connect/auth`,
      token_endpoint: `${interne}/protocol/openid-connect/token`,
    },
    "front",
    lireVariable("KEYCLOAK_CLIENT_SECRET"),
  );
  config.timeout = 5;
  // Sans HTTPS uniquement si l'adresse configurée est en http (développement).
  if (interne.startsWith("http:")) oidc.allowInsecureRequests(config);
  return config;
}

const adresseRetour = () => `${lireVariable("FRONT_URL")}/auth/retour`;

const versSession = (jetons: oidc.TokenEndpointResponse & oidc.TokenEndpointResponseHelpers): Session => {
  if (!jetons.refresh_token) throw new Error("Keycloak n'a pas renvoyé de jeton de rafraîchissement");
  return {
    jeton: jetons.access_token,
    rafraichissement: jetons.refresh_token,
    expireLe: Date.now() + (jetons.expiresIn() ?? 0) * 1000,
  };
};

/** Prépare le renvoi vers Keycloak (code d'autorisation avec PKCE). */
export async function preparerConnexion(inscription: boolean): Promise<{ url: URL; demande: Demande }> {
  const demande: Demande = {
    verificateur: oidc.randomPKCECodeVerifier(),
    etat: oidc.randomState(),
    nonce: oidc.randomNonce(),
  };
  const url = oidc.buildAuthorizationUrl(configuration(), {
    redirect_uri: adresseRetour(),
    scope: "openid",
    code_challenge: await oidc.calculatePKCECodeChallenge(demande.verificateur),
    code_challenge_method: "S256",
    state: demande.etat,
    nonce: demande.nonce,
    ...(inscription && { prompt: "create" }),
  });
  return { url, demande };
}

/** Échange le code reçu de Keycloak contre des jetons. */
export async function terminerConnexion(parametres: URLSearchParams, demande: Demande): Promise<Session> {
  const jetons = await oidc.authorizationCodeGrant(configuration(), new URL(`${adresseRetour()}?${parametres}`), {
    pkceCodeVerifier: demande.verificateur,
    expectedState: demande.etat,
    expectedNonce: demande.nonce,
    idTokenExpected: true,
  });
  return versSession(jetons);
}

/** Renvoie undefined si la session Keycloak est terminée ; échoue si Keycloak est injoignable. */
export async function prolonger(session: Session): Promise<Session | undefined> {
  try {
    return versSession(await oidc.refreshTokenGrant(configuration(), session.rafraichissement));
  } catch (err) {
    if (err instanceof oidc.ResponseBodyError && err.error === "invalid_grant") return undefined;
    throw err;
  }
}

/** Termine aussi la session côté Keycloak, pour qu'une nouvelle connexion redemande le mot de passe. */
export async function terminerSession(session: Session): Promise<void> {
  const reponse = await fetch(`${adresseInterne()}/protocol/openid-connect/logout`, {
    method: "POST",
    body: new URLSearchParams({
      client_id: "front",
      client_secret: lireVariable("KEYCLOAK_CLIENT_SECRET"),
      refresh_token: session.rafraichissement,
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!reponse.ok) throw new Error(`Keycloak a répondu ${reponse.status} à la déconnexion`);
}
