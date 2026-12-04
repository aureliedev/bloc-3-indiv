import { describe } from "node:test";
import { verifierDepotNotifications } from "./contrat-depot.ts";
import { DepotNotificationsMemoire } from "./depot-memoire.ts";

describe("dépôt de notifications en mémoire", () => {
  verifierDepotNotifications(async () => new DepotNotificationsMemoire());
});
