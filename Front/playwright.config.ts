import { defineConfig, devices } from "@playwright/test";

// Mot de passe des comptes de démonstration.
process.loadEnvFile("../Back/.env");

export default defineConfig({
  testDir: "e2e",
  // Les tests partagent une même base : ils s'exécutent l'un après l'autre.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3100",
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
