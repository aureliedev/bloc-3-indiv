import { expect, test } from "@playwright/test";
import { ID_BOB, arreterAnnonces, publier, relancerAnnonces, seConnecter, simulerNotification } from "./outils";

test("un visiteur consulte les annonces, mais doit se connecter pour le reste", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Annonces de troc");
  for (const chemin of ["/annonces/nouvelle", "/interets", "/notifications"]) {
    await page.goto(chemin);
    await expect(page).toHaveURL("/connexion");
  }
});

test("un membre publie une annonce, visible et filtrable par tous", async ({ page }) => {
  await seConnecter(page, "alice");
  await publier(page, "Suspiria en Blu-ray", "Films", "Don");

  await page.getByRole("link", { name: "Annonces", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Suspiria en Blu-ray" })).toBeVisible();
  await expect(page.getByText("Proposé par alice")).toBeVisible();

  await page.getByRole("link", { name: "Jeux" }).click();
  await expect(page.getByText("Aucune annonce pour le moment.")).toBeVisible();
  await page.getByRole("link", { name: "Films" }).click();
  await expect(page.getByRole("heading", { name: "Suspiria en Blu-ray" })).toBeVisible();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Suspiria en Blu-ray" })).toBeVisible();
});

test("une saisie incomplète est expliquée, sans perdre ce qui a été rempli", async ({ page }) => {
  await seConnecter(page, "alice");
  await page.goto("/annonces/nouvelle");
  await page.getByLabel("Titre").fill("ab");
  await page.getByLabel("Description").fill("Très bon état");
  await page.getByLabel("Catégorie").selectOption("Jeux");
  await page.getByRole("button", { name: "Publier l'annonce" }).click();

  const titre = page.getByLabel("Titre");
  await expect(titre).toBeFocused();
  await expect(titre).toHaveAccessibleDescription(/Saisissez un titre d'au moins 3 caractères/);
  await expect(titre).toHaveValue("ab");
  await expect(page.getByLabel("Description")).toHaveValue("Très bon état");
  await expect(page.getByLabel("Catégorie")).toHaveValue("jeu");
  await expect(page.getByText("Indiquez si vous échangez ou donnez l'article.")).toBeVisible();
});

test("un membre choisit ses centres d'intérêt et les retrouve", async ({ page }) => {
  await seConnecter(page, "bob");
  await page.goto("/interets");
  await page.getByLabel("Films").check();
  await page.getByLabel("Jeux").check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Centres d'intérêt enregistrés.");
  await expect(page.getByLabel("Films")).toBeChecked();

  await page.reload();
  await expect(page.getByLabel("Films")).toBeChecked();
  await expect(page.getByLabel("Jeux")).toBeChecked();
  await expect(page.getByLabel("Figurines")).not.toBeChecked();
});

test("un membre ne voit que ses propres notifications", async ({ page }) => {
  simulerNotification(ID_BOB, "Profondo rosso");
  await seConnecter(page, "bob");
  await page.goto("/notifications");
  await expect(page.getByText("Nouvelle annonce : Profondo rosso")).toBeVisible();

  await seConnecter(page, "alice");
  await page.goto("/notifications");
  await expect(page.getByText("Aucune notification.")).toBeVisible();
});

test("seul un admin peut masquer une annonce", async ({ page }) => {
  await seConnecter(page, "alice");
  await publier(page, "Annonce à masquer", "Goodies", "Échange");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Annonce à masquer" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Masquer/ })).toHaveCount(0);

  await seConnecter(page, "momo");
  await page.goto("/");
  const bouton = page.getByRole("button", { name: "Masquer l'annonce « Annonce à masquer »" });
  page.once("dialog", (d) => d.dismiss());
  await bouton.click();
  await expect(page.getByRole("heading", { name: "Annonce à masquer" })).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await bouton.click();
  await expect(page.getByRole("status")).toHaveText("Annonce « Annonce à masquer » masquée.");
  await expect(page.getByRole("heading", { name: "Annonce à masquer" })).toHaveCount(0);
});

test("une panne du service annonces est expliquée, sans perdre la saisie ni bloquer le reste", async ({ page }) => {
  await seConnecter(page, "alice");
  await page.goto("/annonces/nouvelle");
  await page.getByLabel("Titre").fill("Écrite pendant la panne");
  await page.getByLabel("Catégorie").selectOption("Jeux");
  await page.getByLabel("Don").check();

  arreterAnnonces();
  try {
    await page.getByRole("button", { name: "Publier l'annonce" }).click();
    await expect(page.getByRole("status")).toContainText("Le service ne répond pas");
    await expect(page.getByRole("status")).toBeInViewport();
    await expect(page.getByLabel("Titre")).toHaveValue("Écrite pendant la panne");
    await expect(page.getByLabel("Don")).toBeChecked();

    await page.goto("/interets");
    await expect(page.getByRole("button", { name: "Enregistrer" })).toBeVisible();

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Le service ne répond pas" })).toBeVisible();
  } finally {
    relancerAnnonces();
  }
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByRole("heading", { name: "Annonces de troc" })).toBeVisible();
});
