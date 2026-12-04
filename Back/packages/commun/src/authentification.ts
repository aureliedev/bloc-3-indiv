import type { RequestHandler, Response } from "express";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Logger } from "pino";
import { z } from "zod";
import { ErreurHttp } from "./erreurs.ts";

/** Dans Keycloak, le rôle admin inclut le rôle membre : son jeton contient les deux. */
export type Role = "membre" | "admin";

export interface Utilisateur {
  id: string;
  pseudo: string;
  roles: readonly string[];
}

// Les jetons doivent être destinés à l'API : un jeton d'identité (ID token) est donc refusé.
const AUDIENCE = "api-troc";

const schemaJeton = z.object({
  sub: z.string().min(1),
  preferred_username: z.string().min(1),
  realm_access: z.object({ roles: z.array(z.string()) }).default({ roles: [] }),
});

/** Configure la vérification des jetons à partir de l'environnement du service. */
export function authentificationKeycloak(logger: Logger): RequestHandler {
  const url = process.env.KEYCLOAK_URL;
  if (!url) throw new Error("KEYCLOAK_URL est obligatoire");
  // Dans Docker, le service joint Keycloak par une autre adresse que le navigateur.
  const interne = process.env.KEYCLOAK_INTERNE_URL ?? url;
  const cles = createRemoteJWKSet(new URL(`${interne}/realms/epouvante/protocol/openid-connect/certs`));
  return verifierJeton(`${url}/realms/epouvante`, cles, logger);
}

/**
 * Identifie l'utilisateur à partir du jeton JWT de l'en-tête Authorization.
 * Sans jeton, la requête reste anonyme ; avec un jeton invalide, elle est refusée.
 */
export function verifierJeton(emetteur: string, cles: JWTVerifyGetKey, logger: Logger): RequestHandler {
  return async (req, res, next) => {
    const entete = req.get("authorization");
    if (entete === undefined) {
      next();
      return;
    }
    const jeton = /^Bearer (\S+)$/i.exec(entete)?.[1];
    if (!jeton) throw refus(res, "Jeton invalide");

    try {
      const { payload } = await jwtVerify(jeton, cles, {
        issuer: emetteur,
        audience: AUDIENCE,
        algorithms: ["RS256"],
        requiredClaims: ["exp"],
      });
      const { sub, preferred_username, realm_access } = schemaJeton.parse(payload);
      res.locals.utilisateur = { id: sub, pseudo: preferred_username, roles: realm_access.roles } satisfies Utilisateur;
    } catch (err) {
      if (clesInaccessibles(err)) {
        logger.error({ err }, "clés de Keycloak inaccessibles");
        throw new ErreurHttp(503, "Authentification indisponible");
      }
      logger.warn({ motif: (err as Error).name, requeteId: res.locals.requeteId }, "jeton refusé");
      throw refus(res, "Jeton invalide");
    }
    next();
  };
}

/** Distingue une panne de Keycloak d'un jeton réellement invalide. */
function clesInaccessibles(err: unknown): boolean {
  if (err instanceof z.ZodError) return false;
  if (!(err instanceof errors.JOSEError)) return true;
  return err instanceof errors.JWKSTimeout || err instanceof errors.JWKSInvalid || err.code === "ERR_JOSE_GENERIC";
}

function refus(res: Response, message: string): ErreurHttp {
  res.set("www-authenticate", "Bearer");
  return new ErreurHttp(401, message);
}

/** Répond 401 sans connexion, et 403 si la personne connectée n'a pas le rôle. */
export function exigerRole(role: Role): RequestHandler {
  return (_req, res, next) => {
    if (!utilisateurCourant(res).roles.includes(role)) throw new ErreurHttp(403, "Accès refusé");
    next();
  };
}

export function utilisateurCourant(res: Response): Utilisateur {
  const utilisateur = res.locals.utilisateur as Utilisateur | undefined;
  if (!utilisateur) throw refus(res, "Connexion requise");
  return utilisateur;
}
