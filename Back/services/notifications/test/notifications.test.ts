import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it } from "node:test";
import { creerApplication, type AnnoncePubliee } from "@epouvante/commun";
import { authentificationTest, connecter } from "@epouvante/commun/test/jetons";
import { pino } from "pino";
import { DepotNotificationsMemoire } from "./depot-memoire.ts";
import { ServiceNotifications, type Notification } from "../src/notification.ts";
import { creerRoutes } from "../src/routes.ts";

const bob = await connecter("bob", "membre");
const chloe = await connecter("chloe", "membre");
const sansRole = await connecter("zoe");

const evenement = (modifications: Partial<AnnoncePubliee> = {}): AnnoncePubliee => ({
  type: "annonce.publiee",
  annonceId: crypto.randomUUID(),
  auteurId: "alice",
  titre: "Figurine Nosferatu",
  categorie: "figurine",
  publieeLe: new Date().toISOString(),
  ...modifications,
});

describe("règles de notification", () => {
  let service: ServiceNotifications;
  beforeEach(() => {
    service = new ServiceNotifications(new DepotNotificationsMemoire());
  });

  it("notifie uniquement les personnes intéressées par la catégorie", async () => {
    await service.choisirInterets("bob", ["figurine", "film"]);
    await service.choisirInterets("chloe", ["bd"]);
    assert.equal(await service.traiterAnnoncePubliee(evenement()), 1);
    assert.equal((await service.lister("bob"))[0]?.titre, "Figurine Nosferatu");
    assert.deepEqual(await service.lister("chloe"), []);
  });

  it("ne notifie pas l'auteur de l'annonce", async () => {
    await service.choisirInterets("alice", ["figurine"]);
    assert.equal(await service.traiterAnnoncePubliee(evenement()), 0);
  });

  it("ne crée pas de doublon si l'événement est reçu deux fois", async () => {
    await service.choisirInterets("bob", ["figurine"]);
    const e = evenement();
    assert.equal(await service.traiterAnnoncePubliee(e), 1);
    assert.equal(await service.traiterAnnoncePubliee(e), 0);
    assert.equal((await service.lister("bob")).length, 1);
  });

  it("ne notifie plus une personne qui a vidé ses centres d'intérêt", async () => {
    await service.choisirInterets("bob", ["figurine"]);
    await service.choisirInterets("bob", []);
    assert.equal(await service.traiterAnnoncePubliee(evenement()), 0);
  });
});

describe("API notifications", () => {
  let url: string;
  let fermer: () => void;
  let service: ServiceNotifications;

  beforeEach(async () => {
    service = new ServiceNotifications(new DepotNotificationsMemoire());
    const app = creerApplication({
      service: "notifications",
      logger: pino({ level: "silent" }),
      authentification: authentificationTest,
      routes: creerRoutes(service),
    });
    const serveur = app.listen(0);
    await once(serveur, "listening");
    url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    fermer = () => serveur.close();
  });
  afterEach(() => fermer());

  const choisir = (corps: object, headers = bob) =>
    fetch(`${url}/interets`, {
      method: "PUT",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(corps),
    });
  const lire = async (chemin: string, headers: Record<string, string>) =>
    (await fetch(`${url}${chemin}`, { headers })).json();

  it("enregistre, dédoublonne puis remplace les centres d'intérêt", async () => {
    assert.deepEqual(await lire("/interets", bob), { categories: [] });
    assert.equal((await choisir({ categories: ["film", "film", "bd"] })).status, 200);
    assert.deepEqual(await lire("/interets", bob), { categories: ["bd", "film"] });
    await choisir({ categories: ["jeu"] });
    assert.deepEqual(await lire("/interets", bob), { categories: ["jeu"] });
  });

  it("refuse une catégorie inconnue", async () => {
    assert.equal((await choisir({ categories: ["voiture"] })).status, 400);
  });

  it("ne montre à chacun que ses propres notifications", async () => {
    await choisir({ categories: ["figurine"] });
    await service.traiterAnnoncePubliee(evenement());
    assert.equal(((await lire("/notifications", bob)) as Notification[]).length, 1);
    assert.deepEqual(await lire("/notifications", chloe), []);
  });

  it("exige une connexion (401) et le rôle membre (403) sur toutes les routes", async () => {
    assert.equal((await fetch(`${url}/interets`)).status, 401);
    assert.equal((await fetch(`${url}/notifications`)).status, 401);
    assert.equal((await choisir({ categories: [] }, {})).status, 401);
    assert.equal((await fetch(`${url}/interets`, { headers: sansRole })).status, 403);
    assert.equal((await fetch(`${url}/notifications`, { headers: sansRole })).status, 403);
    assert.equal((await choisir({ categories: [] }, sansRole)).status, 403);
  });
});
