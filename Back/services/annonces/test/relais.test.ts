import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as attendre } from "node:timers/promises";
import type { AnnoncePubliee } from "@epouvante/commun";
import { pino } from "pino";
import { demarrerRelais } from "../src/relais.ts";
import { annonce, evenement } from "./contrat-depot.ts";
import { DepotAnnoncesMemoire } from "./depot-memoire.ts";

it("le relais réessaie tant que Kafka est arrêté, puis s'arrête proprement", async () => {
  const depot = new DepotAnnoncesMemoire();
  const recus: AnnoncePubliee[] = [];
  let pannes = 2;
  let echecs = 0;
  const relais = demarrerRelais({
    depot,
    logger: pino({ level: "silent" }),
    intervalle: 1,
    pause: 1,
    surEchec: () => echecs++,
    async envoyer(lot) {
      if (pannes-- > 0) throw new Error("Kafka arrêté");
      recus.push(...lot);
    },
  });

  const a = annonce({});
  await depot.ajouter(a, evenement(a));
  while (recus.length === 0) await attendre(2);
  assert.deepEqual(recus, [evenement(a)]);
  assert.equal(echecs, 2);

  await relais.arreter();
  await depot.ajouter(a, evenement(a));
  await attendre(20);
  assert.equal(recus.length, 1);
});
