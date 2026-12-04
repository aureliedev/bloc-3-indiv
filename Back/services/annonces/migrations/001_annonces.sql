CREATE TABLE annonces (
  id          uuid PRIMARY KEY,
  auteur_id   text NOT NULL,
  titre       text NOT NULL CHECK (char_length(titre) BETWEEN 3 AND 100),
  description text NOT NULL CHECK (char_length(description) <= 1000),
  categorie   text NOT NULL CHECK (categorie IN ('figurine', 'jeu', 'film', 'bd', 'fanzine', 'goodie')),
  type        text NOT NULL CHECK (type IN ('echange', 'don')),
  statut      text NOT NULL CHECK (statut IN ('publiee', 'masquee')),
  publiee_le  timestamptz NOT NULL
);

-- Liste publique, avec et sans filtre par catégorie.
CREATE INDEX annonces_publiees ON annonces (publiee_le DESC) WHERE statut = 'publiee';
CREATE INDEX annonces_publiees_par_categorie ON annonces (categorie, publiee_le DESC) WHERE statut = 'publiee';
