#!/bin/bash
# Cherche les vulnérabilités avec Trivy et échoue s'il en reste une, haute ou critique, qui a un correctif.
#   outils/trivy.sh fichiers          dépendances, secrets et Dockerfile du dépôt
#   outils/trivy.sh images [préfixe]  les images du projet (préfixe par défaut : bloc-3-indiv)
set -euo pipefail
cd "$(dirname "$0")/.."

# L'empreinte garantit que l'image n'a pas été remplacée depuis.
TRIVY=aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36

trivy() {
  local dossier=$1 commande=$2
  shift 2
  docker run --rm -v epouvante-trivy:/root/.cache/trivy -v "$dossier:/projet:ro" \
    -v "$PWD/.trivyignore.yaml:/trivyignore.yaml:ro" "$TRIVY" "$commande" --quiet \
    --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 --ignorefile /trivyignore.yaml "$@"
}

case "${1:-}" in
  fichiers)
    # Back/.env est ignoré par Git : il contient normalement des secrets.
    trivy "$PWD" fs --scanners vuln,secret,misconfig \
      --skip-dirs '**/node_modules' --skip-dirs '**/.next' --skip-files Back/.env /projet
    ;;
  images)
    prefixe=${2:-bloc-3-indiv}
    dossier=$(mktemp -d)
    trap 'rm -rf "$dossier"' EXIT
    echec=0
    for nom in front back-annonces back-notifications syslog; do
      if ! docker image inspect "$prefixe-$nom" > /dev/null 2>&1; then
        echo "Image $prefixe-$nom absente : ignorée"
        continue
      fi
      echo "Image $prefixe-$nom"
      # Une archive évite de donner à Trivy l'accès à Docker.
      docker save "$prefixe-$nom" -o "$dossier/image.tar"
      trivy "$dossier" image --scanners vuln,secret --input /projet/image.tar || echec=1
    done
    exit "$echec"
    ;;
  *)
    echo "Usage : $0 fichiers | images [préfixe]" >&2
    exit 2
    ;;
esac
