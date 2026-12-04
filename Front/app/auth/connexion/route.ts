import { connection, NextResponse, type NextRequest } from "next/server";
import { chiffrer, COOKIE_DEMANDE, DUREE_DEMANDE, optionsCookie } from "@/lib/cookies";
import { preparerConnexion } from "@/lib/keycloak";

export async function GET(requete: NextRequest) {
  await connection(); // jamais exécuté à la construction, où les secrets sont absents
  const { url, demande } = await preparerConnexion(requete.nextUrl.searchParams.has("inscription"));
  const reponse = NextResponse.redirect(url);
  reponse.cookies.set(
    COOKIE_DEMANDE,
    await chiffrer(COOKIE_DEMANDE, demande, DUREE_DEMANDE),
    optionsCookie(DUREE_DEMANDE),
  );
  return reponse;
}
