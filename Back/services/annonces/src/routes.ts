import { exigerConnexion, exigerRole, schemaCategorie, utilisateurCourant } from "@epouvante/commun";
import { Router } from "express";
import { z } from "zod";
import { schemaNouvelleAnnonce, type ServiceAnnonces } from "./annonce.ts";

const schemaFiltre = z.object({ categorie: schemaCategorie.optional() });
const schemaParametres = z.object({ id: z.uuid() });

export function creerRoutes(service: ServiceAnnonces): Router {
  const routes = Router();

  routes.get("/annonces", async (req, res) => {
    const { categorie } = schemaFiltre.parse(req.query);
    res.json(await service.lister(categorie));
  });

  routes.post("/annonces", exigerConnexion, async (req, res) => {
    const donnees = schemaNouvelleAnnonce.parse(req.body);
    res.status(201).json(await service.publier(utilisateurCourant(res).id, donnees));
  });

  routes.patch("/annonces/:id/masquer", exigerRole("moderateur"), async (req, res) => {
    const { id } = schemaParametres.parse(req.params);
    res.json(await service.masquer(id));
  });

  return routes;
}
