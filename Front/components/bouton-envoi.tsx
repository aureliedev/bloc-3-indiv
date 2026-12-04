"use client";

import { useFormStatus } from "react-dom";

/** Reste focalisable pendant l'envoi (aria-disabled), mais bloque un second envoi. */
export function BoutonEnvoi({ children, enCours }: { children: React.ReactNode; enCours: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-disabled={pending}
      onClick={(e) => {
        if (pending) e.preventDefault();
      }}
    >
      {pending ? enCours : children}
    </button>
  );
}
