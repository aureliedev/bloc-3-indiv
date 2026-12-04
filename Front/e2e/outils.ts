import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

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

export async function choisirInterets(page: Page, ...categories: string[]) {
  await page.goto("/interets");
  for (const nom of ["Figurines", "Jeux", "Films", "Bandes dessinées", "Fanzines", "Goodies"]) {
    await page.getByLabel(nom).setChecked(categories.includes(nom));
  }
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Centres d'intérêt enregistrés.");
}

/** Recharge la page jusqu'à l'arrivée de la notification, qui passe par Kafka. */
export async function attendreNotification(page: Page, titre: string) {
  await expect(async () => {
    await page.goto("/notifications");
    await expect(page.getByText(`Nouvelle annonce : ${titre}`)).toHaveCount(1, { timeout: 1000 });
  }).toPass({ timeout: 25_000 });
}

// « start --wait » n'existe pas dans la version de Docker Compose des serveurs de GitHub.
const relancer = (service: string) => compose("up", "-d", "--wait", "--no-deps", "--no-recreate", "--no-build", service);

export const arreterKafka = () => compose("stop", "kafka");
export const relancerKafka = () => relancer("kafka");
export const arreterAnnonces = () => compose("stop", "annonces");
export const relancerAnnonces = () => relancer("annonces");

/** Modifie la durée de vie des jetons, pour tester leur renouvellement sans attendre 5 minutes. */
export const reglerDureeJeton = (secondes: number) =>
  compose(
    ...["exec", "-T", "keycloak", "bash", "-c"],
    `cd /opt/keycloak/bin && ./kcadm.sh config credentials --config /tmp/kcadm --server http://localhost:8080 \
      --realm master --user admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" &&
      ./kcadm.sh update realms/epouvante --config /tmp/kcadm -s accessTokenLifespan=${secondes}; rm /tmp/kcadm`,
  );
