import assert from "node:assert/strict";
import { it } from "node:test";
import type { AnnoncePubliee } from "@epouvante/commun";
import { LIMITE_LISTE, type Annonce, type DepotAnnonces } from "../src/annonce.ts";

export const annonce = (modifications: Partial<Annonce>): Annonce => ({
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

export const evenement = (a: Annonce): AnnoncePubliee => ({
  type: "annonce.publiee",
  annonceId: a.id,
  auteurId: a.auteurId,
  titre: a.titre,
  categorie: a.categorie,
  publieeLe: a.publieeLe,
});

/** Comportement attendu de tout stockage : exécuté sur la doublure en mémoire et sur PostgreSQL. */
export function verifierDepotAnnonces(creerDepotVide: () => Promise<DepotAnnonces>): void {
  it("restitue une annonce à l'identique, caractères spéciaux compris", async () => {
    const depot = await creerDepotVide();
    const a = annonce({ titre: "L'Orc'); DROP TABLE annonces;--", description: "Été 👻" });
    await depot.ajouter(a, evenement(a));
    assert.deepEqual(await depot.listerPubliees(), [a]);
  });

  it("trie de la plus récente à la plus ancienne et filtre par catégorie", async () => {
    const depot = await creerDepotVide();
    const ancienne = annonce({});
    const recente = annonce({ categorie: "film", publieeLe: "2026-01-02T10:00:00.000Z" });
    await depot.ajouter(ancienne, evenement(ancienne));
    await depot.ajouter(recente, evenement(recente));
    assert.deepEqual(await depot.listerPubliees(), [recente, ancienne]);
    assert.deepEqual(await depot.listerPubliees("figurine"), [ancienne]);
    assert.deepEqual(await depot.listerPubliees("bd"), []);
  });

  it(`ne renvoie que les ${LIMITE_LISTE} annonces les plus récentes`, async () => {
    const depot = await creerDepotVide();
    const annonces = Array.from({ length: LIMITE_LISTE + 5 }, (_, i) =>
      annonce({ publieeLe: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }),
    );
    for (const a of annonces) await depot.ajouter(a, evenement(a));
    const liste = await depot.listerPubliees();
    assert.equal(liste.length, LIMITE_LISTE);
    assert.deepEqual(liste[0], annonces.at(-1));
    assert.deepEqual(liste.at(-1), annonces[5]);
  });

  it("masque une annonce et signale celle qui n'existe pas", async () => {
    const depot = await creerDepotVide();
    const a = annonce({});
    await depot.ajouter(a, evenement(a));
    assert.deepEqual(await depot.masquer(a.id), { ...a, statut: "masquee" });
    assert.deepEqual(await depot.listerPubliees(), []);
    assert.equal(await depot.masquer(crypto.randomUUID()), undefined);
  });

  it("transmet chaque événement une fois, dans l'ordre", async () => {
    const depot = await creerDepotVide();
    const [a, b] = [annonce({}), annonce({})];
    await depot.ajouter(a, evenement(a));
    await depot.ajouter(b, evenement(b));
    const recus: AnnoncePubliee[] = [];
    const envoyer = async (lot: AnnoncePubliee[]) => void recus.push(...lot);
    // Deux relais en même temps, comme avec deux réplicas
    const nombres = await Promise.all([depot.transmettreEvenements(envoyer), depot.transmettreEvenements(envoyer)]);
    assert.equal(nombres[0] + nombres[1], 2);
    assert.deepEqual(recus, [evenement(a), evenement(b)]);
    assert.equal(await depot.transmettreEvenements(envoyer), 0);
  });

  it("compte les événements en attente et l'âge du plus ancien", async () => {
    const depot = await creerDepotVide();
    assert.deepEqual(await depot.etatEvenements(), { nombre: 0, plusAncienSecondes: 0 });
    const [a, b] = [annonce({}), annonce({})];
    await depot.ajouter(a, evenement(a));
    await depot.ajouter(b, evenement(b));
    const etat = await depot.etatEvenements();
    assert.equal(etat.nombre, 2);
    assert.ok(etat.plusAncienSecondes >= 0 && etat.plusAncienSecondes < 60);
    await depot.transmettreEvenements(async () => {});
    assert.deepEqual(await depot.etatEvenements(), { nombre: 0, plusAncienSecondes: 0 });
  });

  it("garde les événements si l'envoi échoue", async () => {
    const depot = await creerDepotVide();
    const a = annonce({});
    await depot.ajouter(a, evenement(a));
    await assert.rejects(
      depot.transmettreEvenements(async () => {
        throw new Error("Kafka arrêté");
      }),
      /Kafka arrêté/,
    );
    const recus: AnnoncePubliee[] = [];
    assert.equal(await depot.transmettreEvenements(async (lot) => void recus.push(...lot)), 1);
    assert.deepEqual(recus, [evenement(a)]);
  });
}
