#!/bin/bash
# Gère le cluster Minikube du projet. Il est séparé des autres clusters de la machine (profil bloc-3-indiv).
#   outils/minikube.sh deployer [commit]  crée ou démarre le cluster, puis installe les images de ce commit
#                                         (par défaut : le dernier commit poussé sur dev)
#   outils/minikube.sh certificat         enregistre le certificat de l'autorité locale dans un fichier
#   outils/minikube.sh arreter            arrête le cluster en conservant ses données
#   outils/minikube.sh supprimer          supprime le cluster et toutes ses données
set -euo pipefail
cd "$(dirname "$0")/.."

PROFIL=bloc-3-indiv
ESPACE=epouvante
TRAEFIK=43.0.0
CERT_MANAGER=v1.21.3

k() { kubectl --context "$PROFIL" "$@"; }

# Minikube peut changer le cluster par défaut de kubectl : il est rétabli à la fin.
contexte=$(kubectl config current-context 2> /dev/null || true)
retablir() { [ -z "$contexte" ] || kubectl config use-context "$contexte" > /dev/null 2>&1 || true; }
trap retablir EXIT

demarrer() {
  if ! minikube status -p "$PROFIL" > /dev/null 2>&1; then
    # Les ports 80 et 443 de la machine mènent à Traefik.
    minikube start -p "$PROFIL" --driver=docker --container-runtime=containerd \
      --kubernetes-version=v1.37.0 --cpus=4 --memory=4g --addons=metrics-server \
      --ports=127.0.0.1:80:30080,127.0.0.1:443:30443
  fi
  helm upgrade --install cert-manager cert-manager --repo https://charts.jetstack.io --version "$CERT_MANAGER" \
    --kube-context "$PROFIL" -n cert-manager --create-namespace --set crds.enabled=true --wait --timeout 5m > /dev/null
  helm upgrade --install traefik traefik --repo https://traefik.github.io/charts --version "$TRAEFIK" \
    --kube-context "$PROFIL" -n traefik --create-namespace -f k8s/socle/traefik.yaml --wait --timeout 5m > /dev/null
  k apply -f k8s/socle/autorite.yaml
}

deployer() {
  local version=$1 ressource
  k apply -f k8s/namespace.yaml
  # Seuls les secrets utiles sont copiés depuis Back/.env.
  grep -E '^((POSTGRES|ANNONCES_DB|NOTIFICATIONS_DB|KEYCLOAK_DB|SONARQUBE_DB|KEYCLOAK_ADMIN|DEMO)_PASSWORD|KEYCLOAK_CLIENT_SECRET|SESSION_SECRET)=' Back/.env |
    k create secret generic epouvante -n "$ESPACE" --from-env-file=/dev/stdin --dry-run=client -o yaml |
    k apply -f -
  kubectl kustomize --load-restrictor LoadRestrictionsNone k8s | sed "s/:VERSION\$/:$version/" | k apply -f -

  for ressource in statefulset/postgres statefulset/kafka deployment/keycloak \
    deployment/annonces deployment/notifications deployment/front; do
    k rollout status -n "$ESPACE" "$ressource" --timeout=10m
  done
  k wait -n "$ESPACE" --for=condition=Ready certificate/certificat-site --timeout=2m
  echo "Version $version déployée : https://epouvante.localhost"
}

case "${1:-}" in
  deployer)
    version=$(git rev-parse --verify "${2:-origin/dev}^{commit}")
    [ -f Back/.env ] || { echo "Back/.env manque : lancez outils/creer-env.sh." >&2; exit 1; }
    demarrer
    deployer "$version"
    ;;
  certificat)
    k get secret autorite-locale -n cert-manager -o jsonpath='{.data.ca\.crt}' | base64 -d > autorite-locale.crt
    echo "Certificat enregistré dans autorite-locale.crt"
    ;;
  arreter) minikube stop -p "$PROFIL" ;;
  supprimer) minikube delete -p "$PROFIL" ;;
  *)
    sed -n '2,7s/^# \{0,1\}//p' "$0" >&2
    exit 2
    ;;
esac
