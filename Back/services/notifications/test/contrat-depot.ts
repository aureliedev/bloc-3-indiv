import assert from "node:assert/strict";
import { it } from "node:test";
import type { DepotNotifications, Notification } from "../src/notification.ts";

const notification = (modifications: Partial<Notification>): Notification => ({
  id: crypto.randomUUID(),
  utilisateurId: "bob",
  annonceId: crypto.randomUUID(),
  titre: "Figurine Nosferatu",
  categorie: "figurine",
  creeeLe: "2026-01-01T10:00:00.000Z",
  ...modifications,
});

/** Comportement attendu de tout stockage : exécuté sur la doublure en mémoire et sur PostgreSQL. */
export function verifierDepotNotifications(creerDepotVide: () => Promise<DepotNotifications>): void {
  it("enregistre puis remplace les centres d'intérêt", async () => {
    const depot = await creerDepotVide();
    assert.deepEqual(await depot.lireInterets("bob"), []);
    await depot.remplacerInterets("bob", ["bd", "film"]);
    assert.deepEqual(await depot.lireInterets("bob"), ["bd", "film"]);
    await depot.remplacerInterets("bob", []);
    assert.deepEqual(await depot.lireInterets("bob"), []);
  });

  it("trouve les personnes intéressées par une catégorie", async () => {
    const depot = await creerDepotVide();
    await depot.remplacerInterets("bob", ["bd", "film"]);
    await depot.remplacerInterets("chloe", ["film"]);
    assert.deepEqual((await depot.trouverInteresses("film")).sort(), ["bob", "chloe"]);
    assert.deepEqual(await depot.trouverInteresses("bd"), ["bob"]);
    assert.deepEqual(await depot.trouverInteresses("jeu"), []);
  });

  it("refuse un doublon, même en cas d'ajouts simultanés", async () => {
    const depot = await creerDepotVide();
    const n = notification({});
    const ajouts = await Promise.all([1, 2, 3].map(() => depot.ajouter({ ...n, id: crypto.randomUUID() })));
    assert.equal(ajouts.filter(Boolean).length, 1);
    assert.equal((await depot.lister("bob")).length, 1);
  });

  it("liste les notifications d'une seule personne, de la plus récente à la plus ancienne", async () => {
    const depot = await creerDepotVide();
    const ancienne = notification({});
    const recente = notification({ creeeLe: "2026-01-02T10:00:00.000Z" });
    await depot.ajouter(ancienne);
    await depot.ajouter(recente);
    await depot.ajouter(notification({ utilisateurId: "chloe" }));
    assert.deepEqual(await depot.lister("bob"), [recente, ancienne]);
  });
}
