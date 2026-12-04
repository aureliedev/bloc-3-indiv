#!/bin/bash
# Crée l'utilisateur et la base de SonarQube.
# Exécuté une seule fois, à la première création du volume postgres_data.
set -e

psql -v ON_ERROR_STOP=1 \
  -v user="$SONAR_DB_USER" -v password="$SONAR_DB_PASSWORD" -v db="$SONAR_DB_NAME" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE USER :"user" WITH PASSWORD :'password';
CREATE DATABASE :"db" OWNER :"user" ENCODING 'UTF8' TEMPLATE template0;
SQL
