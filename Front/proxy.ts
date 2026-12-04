import { NextResponse, type NextRequest } from "next/server";
import { chiffrer, COOKIE_SESSION, dechiffrer, DUREE_SESSION, optionsCookie, type Session } from "@/lib/cookies";
import { prolonger } from "@/lib/keycloak";

// Le jeton Keycloak dure 5 minutes. Il est renouvelé ici, car une page ne peut pas modifier les cookies.
const MARGE = 30_000;

export async function proxy(requete: NextRequest) {
  const cookie = requete.cookies.get(COOKIE_SESSION)?.value;
  if (!cookie) return NextResponse.next();

  const session = await dechiffrer<Session>(COOKIE_SESSION, cookie);
  if (session && session.expireLe - Date.now() > MARGE) return NextResponse.next();

  let nouvelle: Session | undefined;
  try {
    nouvelle = session && (await prolonger(session));
  } catch (err) {
    // Keycloak injoignable : la session est gardée, pour reprendre à son retour.
    console.error(err);
    return NextResponse.next();
  }

  // La requête en cours doit voir le nouveau cookie, et le navigateur l'enregistrer.
  if (!nouvelle) {
    requete.cookies.delete(COOKIE_SESSION);
    const reponse = NextResponse.next({ request: { headers: requete.headers } });
    reponse.cookies.delete(COOKIE_SESSION);
    return reponse;
  }
  const valeur = await chiffrer(COOKIE_SESSION, nouvelle, DUREE_SESSION);
  requete.cookies.set(COOKIE_SESSION, valeur);
  const reponse = NextResponse.next({ request: { headers: requete.headers } });
  reponse.cookies.set(COOKIE_SESSION, valeur, optionsCookie(DUREE_SESSION));
  return reponse;
}

export const config = { matcher: "/((?!_next/|auth/|health|icon.svg).*)" };
