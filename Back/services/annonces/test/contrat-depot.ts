import assert from "node:assert/strict";
import { it } from "node:test";
import type { Annonce, DepotAnnonces } from "../src/annonce.ts";

const annonce = (modifications: Partial<Annonce>): Annonce => ({
  id: crypto.randomUUID(),
  auteurId: "id-alice",
  auteurPseudo: "alice",
  titre: "Figurine Nosferatu",
  description: "",
  categorie: "figurine",
  type: "echange",
  statut: "publiee",
  publieeLe: "2026-01-01T10:00:00.000Z",
  ...modifications,
});

/** Comportement attendu de tout stockage : exécuté sur la doublure en mémoire et sur PostgreSQL. */
export function verifierDepotAnnonces(creerDepotVide: () => Promise<DepotAnnonces>): void {
  it("restitue une annonce à l'identique, caractères spéciaux compris", async () => {
    const depot = await creerDepotVide();
    const a = annonce({ titre: "L'Orc'); DROP TABLE annonces;--", description: "Été 👻" });
    await depot.ajouter(a);
    assert.deepEqual(await depot.listerPubliees(), [a]);
  });

  it("trie de la plus récente à la plus ancienne et filtre par catégorie", async () => {
    const depot = await creerDepotVide();
    const ancienne = annonce({});
    const recente = annonce({ categorie: "film", publieeLe: "2026-01-02T10:00:00.000Z" });
    await depot.ajouter(ancienne);
    await depot.ajouter(recente);
    assert.deepEqual(await depot.listerPubliees(), [recente, ancienne]);
    assert.deepEqual(await depot.listerPubliees("figurine"), [ancienne]);
    assert.deepEqual(await depot.listerPubliees("bd"), []);
  });

  it("masque une annonce et signale celle qui n'existe pas", async () => {
    const depot = await creerDepotVide();
    const a = annonce({});
    await depot.ajouter(a);
    assert.deepEqual(await depot.masquer(a.id), { ...a, statut: "masquee" });
    assert.deepEqual(await depot.listerPubliees(), []);
    assert.equal(await depot.masquer(crypto.randomUUID()), undefined);
  });
}
