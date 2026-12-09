import { Counter, Histogram, type AnnoncePubliee, type Registry } from "@epouvante/commun";

/** Mesures propres au service, ajoutées à celles du socle commun. */
export function creerMetriques(registre: Registry) {
  const creees = new Counter({
    name: "notifications_creees_total",
    help: "Notifications créées",
    registers: [registre],
  });
  const delai = new Histogram({
    name: "evenement_delai_traitement_secondes",
    help: "Délai entre la publication d'une annonce et son traitement par ce service",
    buckets: [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 300, 900],
    registers: [registre],
  });

  return {
    surTraitement(evenement: AnnoncePubliee, nombre: number, maintenant = Date.now()) {
      creees.inc(nombre);
      delai.observe(Math.max(0, maintenant - Date.parse(evenement.publieeLe)) / 1000);
    },
  };
}
