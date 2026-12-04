import { expect, test, type Page } from "@playwright/test";
import { publier, reglerDureeJeton, saisirIdentifiants, seConnecter } from "./outils";

const cookieSession = async (page: Page) =>
  (await page.context().cookies()).find((c) => c.name === "session");

test("un mauvais mot de passe est refusé", async ({ page }) => {
  await page.goto("/auth/connexion");
  await saisirIdentifiants(page, "alice", "mauvais-mot-de-passe");
  await expect(page.locator("#password")).toBeVisible();
  expect(await cookieSession(page)).toBeUndefined();
});

test("une personne qui crée un compte devient membre et peut publier", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await page.locator("#username").fill("dario");
  await page.locator("#email").fill("dario@example.com");
  await page.locator("#password").fill("profondo-rosso-1975");
  await page.locator("#password-confirm").fill("profondo-rosso-1975");
  await page.locator("form input[type=submit], form button[type=submit]").first().click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("dario", { exact: true })).toBeVisible();
  await publier(page, "Affiche d'époque", "Goodies", "Échange");
});

test("la déconnexion ferme aussi la session Keycloak", async ({ page }) => {
  await seConnecter(page, "alice");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  expect(await cookieSession(page)).toBeUndefined();

  await page.goto("/auth/connexion");
  await expect(page.locator("#password")).toBeVisible();
});

test("le cookie de session est protégé et ne peut pas être modifié", async ({ page }) => {
  await seConnecter(page, "alice");
  const cookie = (await cookieSession(page))!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.secure).toBe(page.url().startsWith("https:"));
  expect(cookie.sameSite).toBe("Lax");
  expect(cookie.value).not.toContain("alice");

  const milieu = Math.floor(cookie.value.length / 2);
  const autre = cookie.value[milieu] === "A" ? "B" : "A";
  const modifie = cookie.value.slice(0, milieu) + autre + cookie.value.slice(milieu + 1);
  await page.context().addCookies([{ ...cookie, value: modifie }]);
  await page.goto("/notifications");
  await expect(page).toHaveURL("/connexion");
});

test("un retour de connexion qui ne correspond à aucune demande est refusé", async ({ page }) => {
  await page.goto("/auth/retour?code=abc&state=xyz");
  await expect(page).toHaveURL("/connexion?erreur=1");
  await expect(page.getByText("La connexion n'a pas abouti.")).toBeVisible();
  expect(await cookieSession(page)).toBeUndefined();
});

test("la session est prolongée avant l'expiration du jeton", async ({ page }) => {
  // Le site renouvelle un jeton 30 secondes avant sa fin : ici, au bout de 2 secondes.
  reglerDureeJeton(32);
  try {
    await seConnecter(page, "bob");
    const avant = (await cookieSession(page))!.value;
    await page.waitForTimeout(3000);
    await page.goto("/interets");
    await expect(page.getByRole("button", { name: "Enregistrer" })).toBeVisible();
    expect((await cookieSession(page))!.value).not.toBe(avant);
  } finally {
    reglerDureeJeton(300);
  }
});
