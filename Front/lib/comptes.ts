export interface Utilisateur {
  id: string;
  nom: string;
  role: "membre" | "moderateur";
}

/** Comptes fictifs, sans mot de passe. Supprimés à l'arrivée de Keycloak (étape 4). */
export const comptes: readonly Utilisateur[] = [
  { id: "alice", nom: "Alice", role: "membre" },
  { id: "bob", nom: "Bob", role: "membre" },
  { id: "momo", nom: "Momo", role: "moderateur" },
];
