import assert from "node:assert/strict";
import { it } from "node:test";
import { Registry, type AnnoncePubliee } from "@epouvante/commun";
import { creerMetriques } from "../src/metriques.ts";

it("compte les notifications et mesure le délai depuis la publication", async () => {
  const registre = new Registry();
  const metriques = creerMetriques(registre);
  const evenement = { publieeLe: "2026-01-01T10:00:00.000Z" } as AnnoncePubliee;
  metriques.surTraitement(evenement, 2, Date.parse("2026-01-01T10:00:03.000Z"));
  metriques.surTraitement(evenement, 1, Date.parse("2026-01-01T10:00:00.500Z"));
  const texte = await registre.metrics();
  assert.match(texte, /^notifications_creees_total 3$/m);
  assert.match(texte, /^evenement_delai_traitement_secondes_bucket\{le="0.5"\} 1$/m);
  assert.match(texte, /^evenement_delai_traitement_secondes_bucket\{le="5"\} 2$/m);
  assert.match(texte, /^evenement_delai_traitement_secondes_sum 3.5$/m);
});
