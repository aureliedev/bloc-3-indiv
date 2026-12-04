import type { RequestHandler, Response } from "express";
import { ErreurHttp } from "./erreurs.ts";

export type Role = "membre" | "moderateur";

export interface Utilisateur {
  id: string;
  role: Role;
}

/**
 * Authentification SIMULÉE : fait confiance aux en-têtes x-user-id et x-user-role.
 * À remplacer par la vérification des JWT Keycloak (étape 4). D'ici là, les services
 * ne doivent être accessibles qu'en local.
 */
export const authentificationSimulee: RequestHandler = (req, res, next) => {
  const id = req.get("x-user-id");
  if (id !== undefined) {
    const role = req.get("x-user-role") ?? "membre";
    if (!/^[\w-]{1,64}$/.test(id) || (role !== "membre" && role !== "moderateur")) {
      throw new ErreurHttp(401, "Identité invalide");
    }
    res.locals.utilisateur = { id, role } satisfies Utilisateur;
  }
  next();
};

/** Refuse de démarrer si l'authentification simulée n'est pas demandée explicitement. */
export function choisirAuthentification(mode: string | undefined): RequestHandler {
  if (mode !== "simulee") {
    throw new Error("AUTH_MODE doit valoir « simulee » (seul mode disponible avant Keycloak)");
  }
  return authentificationSimulee;
}

export const exigerConnexion: RequestHandler = (_req, res, next) => {
  if (!res.locals.utilisateur) throw new ErreurHttp(401, "Connexion requise");
  next();
};

export function exigerRole(role: Role): RequestHandler {
  return (_req, res, next) => {
    if (utilisateurCourant(res).role !== role) throw new ErreurHttp(403, "Accès refusé");
    next();
  };
}

export function utilisateurCourant(res: Response): Utilisateur {
  const utilisateur = res.locals.utilisateur as Utilisateur | undefined;
  if (!utilisateur) throw new ErreurHttp(401, "Connexion requise");
  return utilisateur;
}
