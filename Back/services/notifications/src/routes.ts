import { exigerRole, utilisateurCourant } from "@epouvante/commun";
import { Router } from "express";
import { schemaInterets, type ServiceNotifications } from "./notification.ts";

export function creerRoutes(service: ServiceNotifications): Router {
  const routes = Router();

  routes.get("/interets", exigerRole("membre"), async (_req, res) => {
    res.json({ categories: await service.lireInterets(utilisateurCourant(res).id) });
  });

  routes.put("/interets", exigerRole("membre"), async (req, res) => {
    const { categories } = schemaInterets.parse(req.body);
    res.json({ categories: await service.choisirInterets(utilisateurCourant(res).id, categories) });
  });

  routes.get("/notifications", exigerRole("membre"), async (_req, res) => {
    res.json(await service.lister(utilisateurCourant(res).id));
  });

  return routes;
}
