"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const liens = [
  { href: "/", texte: "Annonces" },
  { href: "/annonces/nouvelle", texte: "Publier une annonce" },
  { href: "/interets", texte: "Centres d'intérêt" },
  { href: "/notifications", texte: "Notifications" },
];

export function Navigation() {
  const chemin = usePathname();
  return (
    <nav aria-label="Navigation principale">
      <ul>
        {liens.map(({ href, texte }) => (
          <li key={href}>
            <Link href={href} aria-current={chemin === href ? "page" : undefined}>
              {texte}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
