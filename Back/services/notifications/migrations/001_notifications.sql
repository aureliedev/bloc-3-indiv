CREATE TABLE interets (
  utilisateur_id text PRIMARY KEY,
  categories     text[] NOT NULL
    CHECK (categories <@ ARRAY['figurine', 'jeu', 'film', 'bd', 'fanzine', 'goodie'])
);

-- Recherche des personnes intéressées par une catégorie.
CREATE INDEX interets_categories ON interets USING gin (categories);

CREATE TABLE notifications (
  id             uuid PRIMARY KEY,
  utilisateur_id text NOT NULL,
  annonce_id     uuid NOT NULL,
  titre          text NOT NULL,
  categorie      text NOT NULL,
  creee_le       timestamptz NOT NULL,
  -- Un événement reçu deux fois ne crée pas de doublon.
  UNIQUE (utilisateur_id, annonce_id)
);

CREATE INDEX notifications_par_utilisateur ON notifications (utilisateur_id, creee_le DESC);
