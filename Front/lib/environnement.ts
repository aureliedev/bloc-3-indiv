export function lireVariable(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`La variable d'environnement ${nom} est obligatoire`);
  return valeur;
}
