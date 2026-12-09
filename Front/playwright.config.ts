import { defineConfig, devices } from "@playwright/test";

// Mot de passe des comptes de démonstration.
process.loadEnvFile("../Back/.env");

// Adresse du site à tester : la pile jetable, ou le cluster Minikube (npm run test:minikube).
const minikube = process.env.E2E_URL;

export default defineConfig({
  testDir: "e2e",
  // Les tests partagent une même base : ils s'exécutent l'un après l'autre.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: minikube ?? "http://localhost:3110",
    // Le navigateur de test ne connaît pas l'autorité locale du cluster.
    ignoreHTTPSErrors: !!minikube,
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
