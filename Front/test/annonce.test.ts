import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estCategorie, lireSaisie, validerAnnonce, type Saisie } from "../lib/annonce.ts";

const valide: Saisie = { titre: "Figurine Nosferatu", description: "", categorie: "figurine", type: "don" };
const erreurs = (modifications: Partial<Saisie>) => {
  const resultat = validerAnnonce({ ...valide, ...modifications });
  return "erreurs" in resultat ? Object.keys(resultat.erreurs) : [];
};

describe("saisie d'une annonce", () => {
  it("accepte une annonce complète", () => {
    assert.deepEqual(validerAnnonce(valide), { annonce: valide });
  });

  it("signale tous les champs manquants à la fois", () => {
    assert.deepEqual(erreurs({ titre: "", categorie: "", type: "" }), ["titre", "categorie", "type"]);
  });

  it("applique les mêmes limites de longueur que le microservice", () => {
    assert.deepEqual(erreurs({ titre: "ab" }), ["titre"]);
    assert.deepEqual(erreurs({ titre: "a".repeat(100), description: "a".repeat(1000) }), []);
    assert.deepEqual(erreurs({ titre: "a".repeat(101), description: "a".repeat(1001) }), ["titre", "description"]);
  });

  it("refuse les valeurs hors liste, y compris les propriétés héritées", () => {
    assert.deepEqual(erreurs({ categorie: "voiture", type: "vente" }), ["categorie", "type"]);
    assert.equal(estCategorie("toString"), false);
    assert.equal(estCategorie(["film"]), false);
  });

  it("retire les espaces superflus et ignore les champs absents", () => {
    const formulaire = new FormData();
    formulaire.set("titre", "  Suspiria  ");
    assert.deepEqual(lireSaisie(formulaire), { titre: "Suspiria", description: "", categorie: "", type: "" });
  });
});
