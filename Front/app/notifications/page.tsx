import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { categories } from "@/lib/annonce";
import { listerNotifications } from "@/lib/api";
import { formaterDate } from "@/lib/dates";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Mes notifications" };

export default function PageNotifications() {
  return (
    <>
      <h1>Mes notifications</h1>
      <Suspense fallback={<p>Chargement de vos notifications…</p>}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  const notifications = await listerNotifications(await exigerUtilisateur());
  if (notifications.length === 0) {
    return (
      <p>
        Aucune notification. Vous serez prévenu des nouvelles annonces selon{" "}
        <Link href="/interets">vos centres d&apos;intérêt</Link>.
      </p>
    );
  }
  return (
    <ul className="notifications">
      {notifications.map((n) => (
        <li key={n.id}>
          <p>
            Nouvelle annonce : <strong>{n.titre}</strong>
          </p>
          <p className="aide">
            <time dateTime={n.creeeLe}>{formaterDate(n.creeeLe)}</time>, dans{" "}
            <Link href={`/?categorie=${n.categorie}`}>{categories[n.categorie]}</Link>
          </p>
        </li>
      ))}
    </ul>
  );
}
