import "server-only";
import { redirect } from "next/navigation";
import type { Annonce, Categorie, NouvelleAnnonce, Notification } from "./annonce";
import type { Utilisateur } from "./session";

// Les microservices sont appelés depuis le serveur Next.js, jamais depuis le navigateur.
const services = {
  annonces: () => process.env.ANNONCES_URL ?? "http://localhost:3001",
  notifications: () => process.env.NOTIFICATIONS_URL ?? "http://localhost:3002",
};

interface Options {
  methode?: "GET" | "POST" | "PUT" | "PATCH";
  utilisateur?: Utilisateur;
  corps?: unknown;
}

async function appeler<T>(service: keyof typeof services, chemin: string, options: Options = {}): Promise<T> {
  const { methode = "GET", utilisateur, corps } = options;
  const reponse = await fetch(services[service]() + chemin, {
    method: methode,
    headers: {
      ...(corps !== undefined && { "content-type": "application/json" }),
      ...(utilisateur && { authorization: `Bearer ${utilisateur.jeton}` }),
    },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    signal: AbortSignal.timeout(5000),
  });
  // Le jeton n'est plus accepté : il faut se reconnecter.
  if (reponse.status === 401) redirect("/connexion");
  if (!reponse.ok) throw new Error(`${service} a répondu ${reponse.status} à ${methode} ${chemin}`);
  return (await reponse.json()) as T;
}

export const listerAnnonces = (categorie?: Categorie) =>
  appeler<Annonce[]>("annonces", categorie ? `/annonces?categorie=${categorie}` : "/annonces");

export const publierAnnonce = (utilisateur: Utilisateur, corps: NouvelleAnnonce) =>
  appeler<Annonce>("annonces", "/annonces", { methode: "POST", utilisateur, corps });

export const masquerAnnonce = (utilisateur: Utilisateur, id: string) =>
  appeler<Annonce>("annonces", `/annonces/${encodeURIComponent(id)}/masquer`, { methode: "PATCH", utilisateur });

export const lireInterets = async (utilisateur: Utilisateur) =>
  (await appeler<{ categories: Categorie[] }>("notifications", "/interets", { utilisateur })).categories;

export const choisirInterets = (utilisateur: Utilisateur, categories: Categorie[]) =>
  appeler("notifications", "/interets", { methode: "PUT", utilisateur, corps: { categories } });

export const listerNotifications = (utilisateur: Utilisateur) =>
  appeler<Notification[]>("notifications", "/notifications", { utilisateur });
