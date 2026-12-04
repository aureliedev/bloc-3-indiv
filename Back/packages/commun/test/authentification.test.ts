import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { Router } from "express";
import { generateKeyPair } from "jose";
import { pino } from "pino";
import { authentificationKeycloak, creerApplication, exigerRole, utilisateurCourant } from "../src/index.ts";
import { authentificationTest, connecter, signer } from "./jetons.ts";

const logger = pino({ level: "silent" });

async function demarrer(authentification = authentificationTest) {
  const routes = Router();
  routes.get("/public", (_req, res) => void res.json({}));
  routes.get("/moi", exigerRole("membre"), (_req, res) => void res.json(utilisateurCourant(res)));
  routes.get("/admin", exigerRole("admin"), (_req, res) => void res.json({}));
  const serveur = creerApplication({ service: "test", logger, authentification, routes }).listen(0);
  await once(serveur, "listening");
  const url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  return {
    appeler: (chemin: string, authorization?: string) =>
      fetch(url + chemin, { headers: authorization === undefined ? {} : { authorization } }),
    fermer: () => serveur.close(),
  };
}

describe("authentification", () => {
  let serveur: Awaited<ReturnType<typeof demarrer>>;
  before(async () => {
    serveur = await demarrer();
  });
  after(() => serveur.fermer());

  it("reconnaît la personne à partir d'un jeton valide", async () => {
    const res = await serveur.appeler("/moi", `Bearer ${await signer()}`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { id: "id-alice", pseudo: "alice", roles: ["membre"] });
  });

  it("laisse les pages publiques ouvertes sans jeton, et répond 401 sur les autres", async () => {
    assert.equal((await serveur.appeler("/public")).status, 200);
    const res = await serveur.appeler("/moi");
    assert.equal(res.status, 401);
    assert.equal(res.headers.get("www-authenticate"), "Bearer");
  });

  it("répond 403 à une personne connectée qui n'a pas le rôle", async () => {
    const entete = async (...roles: ("membre" | "admin")[]) => (await connecter("bob", ...roles)).authorization;
    assert.equal((await serveur.appeler("/admin", await entete("membre"))).status, 403);
    assert.equal((await serveur.appeler("/moi", await entete())).status, 403);
    assert.equal((await serveur.appeler("/admin", await entete("membre", "admin"))).status, 200);
  });

  it("n'accepte plus l'ancienne identité simulée", async () => {
    const res = await fetch((await serveur.appeler("/public")).url.replace("/public", "/moi"), {
      headers: { "x-user-id": "alice", "x-user-role": "admin" },
    });
    assert.equal(res.status, 401);
  });

  const base64 = (objet: object) => Buffer.from(JSON.stringify(objet)).toString("base64url");
  const invalides: Record<string, () => Promise<string> | string> = {
    "un jeton illisible": () => "abc",
    "un jeton expiré": () => signer({ exp: Math.floor(Date.now() / 1000) - 10 }),
    "un jeton sans expiration": () => signer({ exp: undefined }),
    "un jeton d'un autre émetteur": () => signer({ iss: "http://pirate.test" }),
    "un jeton destiné à une autre application": () => signer({ aud: "front" }),
    "un jeton sans identifiant": () => signer({ sub: undefined }),
    "une signature faite avec une autre clé": async () => signer({}, (await generateKeyPair("RS256")).privateKey),
    "un jeton sans signature (alg none)": async () =>
      `${base64({ alg: "none" })}.${(await signer()).split(".")[1]}.`,
    "un jeton dont le contenu a été modifié": async () => {
      const [entete, , signature] = (await signer()).split(".");
      return `${entete}.${base64({ sub: "id-alice", realm_access: { roles: ["admin"] } })}.${signature}`;
    },
  };
  for (const [nom, creer] of Object.entries(invalides)) {
    it(`refuse ${nom}, même sur une page publique`, async () => {
      assert.equal((await serveur.appeler("/public", `Bearer ${await creer()}`)).status, 401);
    });
  }

  it("refuse un en-tête qui n'est pas de type Bearer", async () => {
    assert.equal((await serveur.appeler("/public", "Basic YWxpY2U6eA==")).status, 401);
  });
});

describe("configuration de Keycloak", () => {
  it("exige KEYCLOAK_URL", () => {
    delete process.env.KEYCLOAK_URL;
    assert.throws(() => authentificationKeycloak(logger), /KEYCLOAK_URL/);
  });

  it("répond 503, et non 401, si les clés de Keycloak sont inaccessibles", async () => {
    process.env.KEYCLOAK_URL = "http://127.0.0.1:1";
    const serveur = await demarrer(authentificationKeycloak(logger));
    try {
      assert.equal((await serveur.appeler("/moi", `Bearer ${await signer()}`)).status, 503);
      assert.equal((await serveur.appeler("/public")).status, 200);
    } finally {
      serveur.fermer();
    }
  });
});
