import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it } from "node:test";
import { creerApplication, Registry, schemaAnnoncePubliee } from "@epouvante/commun";
import { authentificationTest, connecter } from "@epouvante/commun/test/jetons";
import { pino } from "pino";
import { ServiceAnnonces, type Annonce } from "../src/annonce.ts";
import { DepotAnnoncesMemoire } from "./depot-memoire.ts";
import { creerMetriques } from "../src/metriques.ts";
import { creerRoutes } from "../src/routes.ts";

const valide = { titre: "Figurine Nosferatu", categorie: "figurine", type: "echange" };
const membre = await connecter("alice", "membre");
const admin = await connecter("momo", "membre", "admin");
const sansRole = await connecter("zoe");

describe("API annonces", () => {
  let url: string;
  let fermer: () => void;
  let depot: DepotAnnoncesMemoire;

  beforeEach(async () => {
    depot = new DepotAnnoncesMemoire();
    const registre = new Registry();
    const metriques = creerMetriques(registre, depot);
    const app = creerApplication({
      service: "annonces",
      logger: pino({ level: "silent" }),
      authentification: authentificationTest,
      routes: creerRoutes(new ServiceAnnonces(depot, metriques.surPublication)),
      registre,
    });
    const serveur = app.listen(0);
    await once(serveur, "listening");
    url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    fermer = () => serveur.close();
  });
  afterEach(() => fermer());

  const lireEvenements = async () => {
    const evenements: unknown[] = [];
    await depot.transmettreEvenements(async (lot) => void evenements.push(...lot));
    return evenements;
  };

  const publier = (corps: object, headers: Record<string, string> = membre) =>
    fetch(`${url}/annonces`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(corps),
    });
  const lister = async (filtre = "") => (await (await fetch(`${url}/annonces${filtre}`)).json()) as Annonce[];
  const masquer = (id: string, headers: Record<string, string>) =>
    fetch(`${url}/annonces/${id}/masquer`, { method: "PATCH", headers });

  it("compte les publications et les événements en attente dans /metrics", async () => {
    await publier(valide);
    await publier({ ...valide, categorie: "film" });
    await publier({ ...valide, categorie: "film" });
    const metriques = await (await fetch(`${url}/metrics`)).text();
    assert.match(metriques, /^annonces_publiees_total\{categorie="film",service="annonces"\} 2$/m);
    assert.match(metriques, /^evenements_en_attente\{service="annonces"\} 3$/m);
    assert.match(metriques, /^evenements_attente_max_secondes\{service="annonces"\} \d/m);
    await lireEvenements();
    assert.match(await (await fetch(`${url}/metrics`)).text(), /^evenements_en_attente\{service="annonces"\} 0$/m);
  });

  it("publie l'annonce d'un membre et émet un événement conforme au contrat", async () => {
    const res = await publier(valide);
    assert.equal(res.status, 201);
    const annonce = (await res.json()) as Annonce;
    assert.equal(annonce.auteurId, "id-alice");
    assert.equal(annonce.auteurPseudo, "alice");
    assert.equal(annonce.statut, "publiee");

    const evenements = await lireEvenements();
    assert.equal(evenements.length, 1);
    assert.equal(schemaAnnoncePubliee.parse(evenements[0]).annonceId, annonce.id);
  });

  it("ignore un auteur ou un statut imposé par le client", async () => {
    const annonce = (await (await publier({ ...valide, auteurId: "id-bob", auteurPseudo: "bob", statut: "masquee" })).json()) as Annonce;
    assert.equal(annonce.auteurId, "id-alice");
    assert.equal(annonce.auteurPseudo, "alice");
    assert.equal(annonce.statut, "publiee");
  });

  it("refuse la publication sans connexion (401) et sans le rôle membre (403)", async () => {
    assert.equal((await publier(valide, {})).status, 401);
    assert.equal((await publier(valide, sansRole)).status, 403);
    assert.deepEqual(await lireEvenements(), []);
  });

  for (const champ of ["titre", "categorie", "type"] as const) {
    it(`refuse une annonce sans ${champ}`, async () => {
      const { [champ]: _retire, ...incomplete } = valide;
      const res = await publier(incomplete);
      assert.equal(res.status, 400);
      const corps = (await res.json()) as { details: { champ: string }[] };
      assert.deepEqual(corps.details.map((d) => d.champ), [champ]);
      assert.deepEqual(await lireEvenements(), []);
    });
  }

  it("liste les annonces sans connexion, de la plus récente à la plus ancienne, avec filtre", async () => {
    await publier(valide);
    await publier({ titre: "Suspiria en Blu-ray", categorie: "film", type: "don" });
    assert.deepEqual((await lister()).map((a) => a.categorie), ["film", "figurine"]);
    assert.deepEqual((await lister("?categorie=figurine")).map((a) => a.titre), ["Figurine Nosferatu"]);
    assert.equal((await fetch(`${url}/annonces?categorie=voiture`)).status, 400);
  });

  it("laisse un admin masquer une annonce, qui disparaît de la liste", async () => {
    const { id } = (await (await publier(valide)).json()) as Annonce;
    assert.equal((await masquer(id, admin)).status, 200);
    assert.deepEqual(await lister(), []);
  });

  it("refuse la modération à un visiteur (401) et à un membre (403)", async () => {
    const { id } = (await (await publier(valide)).json()) as Annonce;
    assert.equal((await masquer(id, {})).status, 401);
    assert.equal((await masquer(id, membre)).status, 403);
    assert.equal((await lister()).length, 1);
  });

  it("répond 404 pour une annonce inexistante et 400 pour un identifiant invalide", async () => {
    assert.equal((await masquer(crypto.randomUUID(), admin)).status, 404);
    assert.equal((await masquer("abc", admin)).status, 400);
  });
});
