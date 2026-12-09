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
  new Gauge({
    name: "evenements_en_attente",
    help: "Événements pas encore transmis à Kafka",
    registers: [registre],
    async collect() {
      this.set((await depot.etatEvenements()).nombre);
    },
  });
  new Gauge({
    name: "evenements_attente_max_secondes",
    help: "Âge de l'événement en attente le plus ancien, en secondes",
    registers: [registre],
    async collect() {
      this.set((await depot.etatEvenements()).plusAncienSecondes);
    },
  });

  return {
    surPublication: (annonce: Annonce) => publiees.inc({ categorie: annonce.categorie }),
    surEchecEnvoi: () => echecsEnvoi.inc(),
  };
}
