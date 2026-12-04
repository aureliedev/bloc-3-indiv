import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

// Identifiants fixés dans Back/keycloak/epouvante-realm.json
export const ID_BOB = "b0b00000-0000-4000-8000-000000000002";

/** Remplit la page de connexion de Keycloak. */
export async function saisirIdentifiants(page: Page, nom: string, motDePasse: string) {
  await page.locator("#username").fill(nom);
  await page.locator("#password").fill(motDePasse);
  await page.locator("#kc-login").click();
}

export async function seConnecter(page: Page, nom: "alice" | "bob" | "momo") {
  // Oublie aussi la session Keycloak d'une éventuelle connexion précédente.
  await page.context().clearCookies();
  await page.goto("/connexion");
  await page.getByRole("main").getByRole("link", { name: "Se connecter" }).click();
  await saisirIdentifiants(page, nom, process.env.DEMO_PASSWORD!);
  await expect(page).toHaveURL("/");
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

/** Modifie la durée de vie des jetons, pour tester leur renouvellement sans attendre 5 minutes. */
export const reglerDureeJeton = (secondes: number) =>
  compose(
    ...["exec", "-T", "keycloak", "bash", "-c"],
    `cd /opt/keycloak/bin && ./kcadm.sh config credentials --config /tmp/kcadm --server http://localhost:8080 \
      --realm master --user admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" &&
      ./kcadm.sh update realms/epouvante --config /tmp/kcadm -s accessTokenLifespan=${secondes}; rm /tmp/kcadm`,
  );
