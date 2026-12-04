import { expect, test } from "@playwright/test";
import {
  arreterKafka,
  attendreNotification,
  choisirInterets,
  publier,
  relancerKafka,
  seConnecter,
} from "./outils";

test("une annonce prévient les membres intéressés, mais ni l'auteur ni les autres", async ({ page }) => {
  await seConnecter(page, "bob");
  await choisirInterets(page, "Films");
  await seConnecter(page, "momo");
  await choisirInterets(page, "Jeux");
  await seConnecter(page, "alice");
  await choisirInterets(page, "Films", "Jeux");
  await publier(page, "Profondo rosso", "Films", "Don");

  await seConnecter(page, "bob");
  await attendreNotification(page, "Profondo rosso");
  await page.getByRole("main").getByRole("link", { name: "Films" }).click();
  await expect(page.getByRole("heading", { name: "Profondo rosso" })).toBeVisible();

  // Bob est déjà prévenu : le message a été traité pour tout le monde.
  for (const nom of ["alice", "momo"] as const) {
    await seConnecter(page, nom);
    await page.goto("/notifications");
    await expect(page.getByText("Aucune notification.")).toBeVisible();
  }
});

test("une annonce publiée pendant une panne de Kafka est notifiée à son retour", async ({ page }) => {
  test.setTimeout(90_000);
  await seConnecter(page, "bob");
  await choisirInterets(page, "Fanzines");
  arreterKafka();
  try {
    await seConnecter(page, "alice");
    await publier(page, "Fanzine numéro 1", "Fanzines", "Échange");
  } finally {
    relancerKafka();
  }
  await seConnecter(page, "bob");
  await attendreNotification(page, "Fanzine numéro 1");
});
