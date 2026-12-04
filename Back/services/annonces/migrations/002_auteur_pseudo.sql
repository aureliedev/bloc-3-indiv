ALTER TABLE annonces ADD COLUMN auteur_pseudo text;
-- Avant Keycloak, l'identifiant des comptes fictifs servait aussi de nom.
UPDATE annonces SET auteur_pseudo = auteur_id;
ALTER TABLE annonces ALTER COLUMN auteur_pseudo SET NOT NULL;
