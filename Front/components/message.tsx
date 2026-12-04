import type { Retour } from "@/app/actions";

/** Zone toujours présente dans la page, pour que les lecteurs d'écran annoncent son contenu. */
export function Message({ retour }: { retour?: Retour | null }) {
  return (
    <div role="status">
      {retour && <p className={retour.succes ? "message" : "message erreur"}>{retour.message}</p>}
    </div>
  );
}
