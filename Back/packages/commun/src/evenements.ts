import { z } from "zod";

// Contrat partagé entre les services : toute modification doit rester compatible.

export const categories = ["figurine", "jeu", "film", "bd", "fanzine", "goodie"] as const;
export const schemaCategorie = z.enum(categories);
export type Categorie = z.infer<typeof schemaCategorie>;

export const schemaAnnoncePubliee = z.object({
  type: z.literal("annonce.publiee"),
  annonceId: z.uuid(),
  auteurId: z.string().min(1),
  titre: z.string().min(1),
  categorie: schemaCategorie,
  publieeLe: z.iso.datetime(),
});
export type AnnoncePubliee = z.infer<typeof schemaAnnoncePubliee>;
