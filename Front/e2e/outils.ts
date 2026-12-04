import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

export async function seConnecter(page: Page, nom: "Alice" | "Bob" | "Momo") {
  await page.goto("/connexion");
  await page.getByRole("button", { name: `Continuer avec ${nom}` }).click();
  await expect(page.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
}

export async function publier(page: Page, titre: string, categorie: string, type: "Échange" | "Don") {
  await page.goto("/annonces/nouvelle");
  await page.getByLabel("Titre").fill(titre);
  await page.getByLabel("Catégorie").selectOption(categorie);
  await page.getByLabel(type).check();
  await page.getByRole("button", { name: "Publier l'annonce" }).click();
  await expect(page.getByRole("status")).toHaveText(`Annonce « ${titre} » publiée.`);
}

function compose(...args: string[]) {
  execFileSync("docker", ["compose", "-p", "bloc-3-indiv-e2e", "-f", "../Back/docker-compose.yml", ...args]);
}

/** Crée une notification directement en base, en attendant que Kafka le fasse (étape 5). */
export function simulerNotification(utilisateurId: string, titre: string) {
  const sql = `INSERT INTO notifications VALUES (gen_random_uuid(), '${utilisateurId}', gen_random_uuid(), '${titre}', 'film', now())`;
  compose("exec", "-T", "postgres", "psql", "-U", "postgres", "-d", "notifications", "-c", sql);
}

export const arreterAnnonces = () => compose("stop", "annonces");
export const relancerAnnonces = () => compose("start", "--wait", "annonces");
