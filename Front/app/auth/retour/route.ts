import { connection, NextResponse, type NextRequest } from "next/server";
import {
  chiffrer,
  COOKIE_DEMANDE,
  COOKIE_SESSION,
  dechiffrer,
  DUREE_SESSION,
  optionsCookie,
  type Demande,
} from "@/lib/cookies";
import { lireVariable } from "@/lib/environnement";
import { terminerConnexion } from "@/lib/keycloak";

export async function GET(requete: NextRequest) {
  await connection(); // jamais exécuté à la construction, où les secrets sont absents
  const site = lireVariable("FRONT_URL");
  const demande = await dechiffrer<Demande>(COOKIE_DEMANDE, requete.cookies.get(COOKIE_DEMANDE)?.value);
  let reponse: NextResponse;
  try {
    if (!demande) throw new Error("Demande de connexion absente ou expirée");
    const session = await terminerConnexion(requete.nextUrl.searchParams, demande);
    reponse = NextResponse.redirect(`${site}/`);
    reponse.cookies.set(
      COOKIE_SESSION,
      await chiffrer(COOKIE_SESSION, session, DUREE_SESSION),
      optionsCookie(DUREE_SESSION),
    );
  } catch (err) {
    console.error("Connexion refusée :", err);
    reponse = NextResponse.redirect(`${site}/connexion?erreur=1`);
  }
  // La demande ne sert qu'une fois.
  reponse.cookies.delete(COOKIE_DEMANDE);
  return reponse;
}
