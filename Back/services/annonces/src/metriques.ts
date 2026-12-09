import { Counter, Gauge, type Registry } from "@epouvante/commun";
import type { Annonce, DepotAnnonces } from "./annonce.ts";

/** Mesures propres au service, ajoutées à celles du socle commun. */
export function creerMetriques(registre: Registry, depot: Pick<DepotAnnonces, "etatEvenements">) {
  const publiees = new Counter({
    name: "annonces_publiees_total",
    help: "Annonces publiées",
    labelNames: ["categorie"] as const,
    registers: [registre],
  });
  const echecsEnvoi = new Counter({
    name: "evenements_envoi_echecs_total",
    help: "Échecs d'envoi d'événements à Kafka",
    registers: [registre],
  });
  // Lus en base à chaque collecte : tous les réplicas voient la même valeur.
  const enAttente = new Gauge({
    name: "evenements_en_attente",
    help: "Événements pas encore transmis à Kafka",
    registers: [],
    async collect() {
      this.set((await depot.etatEvenements()).nombre);
    },
  });
  const attenteMax = new Gauge({
    name: "evenements_attente_max_secondes",
    help: "Âge de l'événement en attente le plus ancien, en secondes",
    registers: [],
    async collect() {
      this.set((await depot.etatEvenements()).plusAncienSecondes);
    },
  });
  registre.registerMetric(enAttente);
  registre.registerMetric(attenteMax);

  return {
    surPublication: (annonce: Annonce) => publiees.inc({ categorie: annonce.categorie }),
    surEchecEnvoi: () => echecsEnvoi.inc(),
  };
}
