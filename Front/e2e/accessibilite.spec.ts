import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { publier, seConnecter } from "./outils";

// axe ne détecte qu'une partie des défauts : ces tests ne remplacent pas un audit RGAA.
async function verifier(page: Page) {
  // Next.js envoie le titre après le début de la page.
  await expect(page).toHaveTitle(/La Petite Maison de l'Épouvante$/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

test("les pages n'ont pas de défaut détecté par axe", async ({ page }) => {
  await page.goto("/connexion");
  await verifier(page);
  await page.goto("/inconnue");
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  await verifier(page);

  await seConnecter(page, "momo");
  await publier(page, "Figurine Nosferatu", "Figurines", "Échange");
  await verifier(page);
  for (const [chemin, repere] of [
    ["/", page.getByRole("heading", { name: "Figurine Nosferatu" })],
    ["/interets", page.getByRole("button", { name: "Enregistrer" })],
    ["/notifications", page.getByText("Aucune notification.")],
  ] as const) {
    await page.goto(chemin);
    await expect(repere).toBeVisible();
    await verifier(page);
  }

  await page.goto("/annonces/nouvelle");
  await page.getByRole("button", { name: "Publier l'annonce" }).click();
  await expect(page.getByLabel("Titre")).toBeFocused();
  await verifier(page);
});

test("le lien d'évitement mène au contenu dès la première tabulation", async ({ page }) => {
  await page.goto("/connexion");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("main").getByRole("link", { name: "Se connecter" })).toBeFocused();
});

test("les pages restent lisibles sur 320 pixels de large, sans défilement horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seConnecter(page, "momo");
  for (const chemin of ["/", "/annonces/nouvelle", "/interets", "/notifications"]) {
    await page.goto(chemin);
    await expect(page.getByText(/^Chargement/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), chemin).toBeLessThanOrEqual(320);
  }
});
