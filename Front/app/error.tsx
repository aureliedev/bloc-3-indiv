"use client";

export default function Erreur({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert">
      <h1>Le service ne répond pas</h1>
      <p>Cette page n&apos;a pas pu être chargée. Réessayez dans un instant.</p>
      <button onClick={() => retry()}>Réessayer</button>
    </div>
  );
}
