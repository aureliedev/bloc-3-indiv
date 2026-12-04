#!/bin/bash
# Démarre SonarQube, le configure si besoin, analyse le projet et échoue si le seuil de qualité n'est pas atteint.
# Les rapports de couverture doivent exister (npm run test:coverage dans Back et dans Front).
set -euo pipefail
cd "$(dirname "$0")/.."

URL=http://127.0.0.1:9000
PROJET=bloc-3-indiv
SEUIL=Epouvante

for dossier in Back Front; do
  if [ ! -f "$dossier/coverage/lcov.info" ]; then
    echo "Couverture absente : lancez d'abord npm run test:coverage dans $dossier." >&2
    exit 1
  fi
  # Les chemins du rapport partent du dossier ; SonarQube les attend depuis la racine.
  sed "s#^SF:#SF:$dossier/#" "$dossier/coverage/lcov.info" > "$dossier/coverage/sonar.info"
done

(cd Back && docker compose --profile qualite up -d --wait sonarqube)

MOT_DE_PASSE=$(sed -n 's/^SONARQUBE_ADMIN_PASSWORD=//p' Back/.env)
: "${MOT_DE_PASSE:?SONARQUBE_ADMIN_PASSWORD manque dans Back/.env}"

api() {
  local chemin=$1
  shift
  curl -fsS -u "admin:$MOT_DE_PASSE" "$URL/api/$chemin" "$@"
}

# Premier démarrage : remplace le mot de passe par défaut.
if grep -q '"valid":true' <<< "$(curl -fsS -u admin:admin "$URL/api/authentication/validate")"; then
  curl -fsS -u admin:admin "$URL/api/users/change_password" \
    -d login=admin -d previousPassword=admin --data-urlencode "password=$MOT_DE_PASSE"
fi

if ! grep -q "\"key\":\"$PROJET\"" <<< "$(api "projects/search?projects=$PROJET")"; then
  api projects/create -d "project=$PROJET" -d "name=$PROJET" -d mainBranch=main > /dev/null
fi

# Le seuil par défaut ne juge que le nouveau code. Celui-ci juge aussi l'ensemble du projet.
if ! grep -q "\"name\":\"$SEUIL\"" <<< "$(api qualitygates/list)"; then
  api qualitygates/create -d "name=$SEUIL" > /dev/null
  condition() {
    api qualitygates/create_condition -d "gateName=$SEUIL" -d "metric=$1" -d "op=$2" -d "error=$3" > /dev/null
  }
  condition coverage LT 80
  condition duplicated_lines_density GT 3
  # 1 = note A
  condition software_quality_security_rating GT 1
  condition software_quality_reliability_rating GT 1
  condition software_quality_maintainability_rating GT 1
fi
api qualitygates/select -d "gateName=$SEUIL" -d "projectKey=$PROJET"

# Jeton limité à l'analyse, supprimé à la fin.
JETON_NOM="analyse-$$-$(date +%s)"
trap 'api user_tokens/revoke -d "name=$JETON_NOM" || true' EXIT
SONAR_TOKEN=$(api user_tokens/generate -d "name=$JETON_NOM" -d type=PROJECT_ANALYSIS_TOKEN -d "projectKey=$PROJET" |
  sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
export SONAR_TOKEN SONAR_HOST_URL=$URL

Back/node_modules/.bin/sonar-scanner-npm
