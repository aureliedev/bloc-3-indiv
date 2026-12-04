#!/bin/bash
# Crée une base et un utilisateur du même nom pour chaque service.
# Exécuté une seule fois, à la première création du volume postgres_data.
set -e

for nom in annonces notifications keycloak sonarqube; do
  variable="$(echo "$nom" | tr '[:lower:]' '[:upper:]')_DB_PASSWORD"
  psql -v ON_ERROR_STOP=1 -v nom="$nom" -v motdepasse="${!variable:?}" \
    --username "$POSTGRES_USER" --dbname postgres <<'SQL'
CREATE ROLE :"nom" LOGIN PASSWORD :'motdepasse';
CREATE DATABASE :"nom" OWNER :"nom" TEMPLATE template0 ENCODING 'UTF8';
-- Par défaut, tout utilisateur peut se connecter à toute base : on l'interdit.
REVOKE CONNECT ON DATABASE :"nom" FROM PUBLIC;
SQL
done
