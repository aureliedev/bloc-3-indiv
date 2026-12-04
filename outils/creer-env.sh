#!/bin/bash
# Crée Back/.env à partir de Back/.env.example, avec un secret aléatoire par variable.
set -euo pipefail
cd "$(dirname "$0")/../Back"

if [ -e .env ]; then
  echo "Back/.env existe déjà : il n'est pas modifié." >&2
  exit 0
fi

umask 077
while IFS= read -r ligne; do
  case "$ligne" in
    SESSION_SECRET=*) echo "SESSION_SECRET=$(openssl rand -hex 32)" ;;
    # SonarQube impose une majuscule, une minuscule, un chiffre et un caractère spécial
    SONARQUBE_ADMIN_PASSWORD=*) echo "SONARQUBE_ADMIN_PASSWORD=Aa1-$(openssl rand -hex 16)" ;;
    *=change-me*) echo "${ligne%%=*}=$(openssl rand -hex 16)" ;;
    *) echo "$ligne" ;;
  esac
done < .env.example > .env
echo "Back/.env créé."
