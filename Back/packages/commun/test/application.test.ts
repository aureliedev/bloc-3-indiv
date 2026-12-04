import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { Router } from "express";
import { pino } from "pino";
import { authentificationSimulee, choisirAuthentification, creerApplication } from "../src/index.ts";

describe("socle commun", () => {
  let url: string;
  let fermer: () => void;
  let basePrete = true;
  const logs: string[] = [];

  before(async () => {
    const routes = Router();
    routes.get("/panne", () => {
      throw new Error("mot de passe secret");
    });
    routes.post("/echo/:id", (req, res) => {
      res.json(req.body);
    });
    const logger = pino({}, { write: (ligne: string) => void logs.push(ligne) });
    const app = creerApplication({
      service: "test",
      logger,
      authentification: authentificationSimulee,
      routes,
      estPret: async () => {
        if (!basePrete) throw new Error("base coupée");
      },
    });
    const serveur = app.listen(0);
    await once(serveur, "listening");
    url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    fermer = () => serveur.close();
  });
  after(() => fermer());

  const poster = (corps: string) =>
    fetch(`${url}/echo/42`, { method: "POST", headers: { "content-type": "application/json" }, body: corps });

  it("répond sur /health avec les en-têtes de sécurité", async () => {
    const res = await fetch(`${url}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { statut: "ok", service: "test" });
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-powered-by"), null);
  });

  it("se déclare non prêt si la base est coupée, tout en restant vivant", async () => {
    assert.equal((await fetch(`${url}/ready`)).status, 200);
    basePrete = false;
    assert.equal((await fetch(`${url}/ready`)).status, 503);
    assert.equal((await fetch(`${url}/health`)).status, 200);
  });

  it("cache le détail d'une erreur inattendue au client, mais le journalise", async () => {
    const res = await fetch(`${url}/panne`);
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { erreur: "Erreur interne" });
    assert.ok(logs.some((l) => l.includes("mot de passe secret")));
  });

  it("refuse un JSON mal formé (400) et un corps trop gros (413)", async () => {
    assert.equal((await poster("{oups")).status, 400);
    assert.equal((await poster(JSON.stringify({ a: "x".repeat(30_000) }))).status, 413);
  });

  it("répond 404 sur une route inconnue", async () => {
    assert.equal((await fetch(`${url}/inconnue`)).status, 404);
  });

  it("refuse une identité simulée invalide", async () => {
    const identites: Record<string, string>[] = [
      { "x-user-id": "a b" },
      { "x-user-id": "alice", "x-user-role": "admin" },
    ];
    for (const headers of identites) {
      assert.equal((await fetch(`${url}/panne`, { headers })).status, 401);
    }
  });

  it("mesure les requêtes par modèle de route, sans l'identifiant", async () => {
    assert.equal((await poster("{}")).status, 200);
    const metriques = await (await fetch(`${url}/metrics`)).text();
    assert.match(metriques, /http_request_duration_seconds_count\{[^}]*route="\/echo\/:id"[^}]*\}/);
    assert.doesNotMatch(metriques, /echo\/42/);
  });

  it("refuse de démarrer sans mode d'authentification explicite", () => {
    assert.throws(() => choisirAuthentification(undefined), /AUTH_MODE/);
    assert.equal(choisirAuthentification("simulee"), authentificationSimulee);
  });
});
