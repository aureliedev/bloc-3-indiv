-- Événements à transmettre à Kafka, écrits dans la même transaction que l'annonce.
-- Chaque ligne est supprimée une fois l'envoi confirmé.
CREATE TABLE evenements (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contenu jsonb NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now()
);
