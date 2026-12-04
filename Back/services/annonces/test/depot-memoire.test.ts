import { describe } from "node:test";
import { verifierDepotAnnonces } from "./contrat-depot.ts";
import { DepotAnnoncesMemoire } from "./depot-memoire.ts";

describe("dépôt d'annonces en mémoire", () => {
  verifierDepotAnnonces(async () => new DepotAnnoncesMemoire());
});
