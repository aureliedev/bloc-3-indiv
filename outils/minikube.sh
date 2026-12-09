#!/bin/bash
# Gère le cluster Minikube du projet. Il est séparé des autres clusters de la machine (profil bloc-3-indiv).
#   outils/minikube.sh deployer [commit]  crée ou démarre le cluster, puis installe les images de ce commit
#                                         (par défaut : le dernier commit poussé sur dev)
#   outils/minikube.sh verifier           vérifie que la supervision reçoit mesures et journaux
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
    # Les images sont téléchargées en parallèle : une par une, la supervision dépassait le délai d'attente.
    minikube start -p "$PROFIL" --driver=docker --container-runtime=containerd \
      --kubernetes-version=v1.37.0 --cpus=4 --memory=5g --addons=metrics-server \
      --extra-config=kubelet.serialize-image-pulls=false \
      --ports=127.0.0.1:80:30080,127.0.0.1:443:30443
  fi
  helm upgrade --install cert-manager cert-manager --repo https://charts.jetstack.io --version "$CERT_MANAGER" \
    --kube-context "$PROFIL" -n cert-manager --create-namespace --set crds.enabled=true --wait --timeout 5m > /dev/null
  helm upgrade --install traefik traefik --repo https://traefik.github.io/charts --version "$TRAEFIK" \
    --kube-context "$PROFIL" -n traefik --create-namespace -f k8s/socle/traefik.yaml --wait --timeout 5m > /dev/null
  k apply -f k8s/socle/autorite.yaml
}

# Explique pourquoi une ressource n'est pas prête : état des pods, événements, journaux.
# Dans GitHub Actions, le résumé devient aussi une annotation (lisible sans ouvrir les journaux).
diagnostiquer() {
  local espace=$1 ressource=$2 app resume
  app=${ressource#*/}
  echo "::group::Diagnostic de $ressource"
  k get pods -n "$espace" -o wide || true
  k describe pods -n "$espace" -l "app=$app" || true
  k logs -n "$espace" -l "app=$app" --all-containers --prefix --tail=50 || true
  k logs -n "$espace" -l "app=$app" --all-containers --prefix --tail=50 --previous 2> /dev/null || true
  echo "::endgroup::"
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    resume=$({
      k get pods -n "$espace" -l "app=$app" -o 'custom-columns=POD:.metadata.name,PHASE:.status.phase,ATTENTE:.status.containerStatuses[*].state.waiting.reason,ARRET:.status.containerStatuses[*].lastState.terminated.reason,REDEMARRAGES:.status.containerStatuses[*].restartCount'
      k get events -n "$espace" --field-selector type=Warning --sort-by=.lastTimestamp | tail -8
      k logs -n "$espace" -l "app=$app" --all-containers --prefix --tail=10
    } 2>&1 | cut -c1-300 | awk '{ gsub(/%/, "%25"); printf "%s%%0A", $0 }')
    echo "::error title=$ressource pas prête::$resume"
  fi
}

attendre() {
  local espace=$1 ressource=$2 delai=$3
  k rollout status -n "$espace" "$ressource" --timeout="$delai" || { diagnostiquer "$espace" "$ressource"; return 1; }
}

deployer() {
  local version=$1 ressource
  k apply -f k8s/namespace.yaml
  # Seuls les secrets utiles sont copiés depuis Back/.env.
  grep -E '^((POSTGRES|ANNONCES_DB|NOTIFICATIONS_DB|KEYCLOAK_DB|SONARQUBE_DB|KEYCLOAK_ADMIN|DEMO)_PASSWORD|KEYCLOAK_CLIENT_SECRET|SESSION_SECRET)=' Back/.env |
    k create secret generic epouvante -n "$ESPACE" --from-env-file=/dev/stdin --dry-run=client -o yaml |
    k apply -f -
  kubectl kustomize --load-restrictor LoadRestrictionsNone k8s | sed "s/:VERSION\$/:$version/" | k apply -f -

  k apply -f k8s/observabilite/namespace.yaml
  grep -E '^GRAFANA_ADMIN_PASSWORD=' Back/.env |
    k create secret generic grafana -n observabilite --from-env-file=/dev/stdin --dry-run=client -o yaml |
    k apply -f -
  kubectl kustomize --load-restrictor LoadRestrictionsNone k8s/observabilite | sed "s/:VERSION\$/:$version/" | k apply -f -

  for ressource in statefulset/postgres statefulset/kafka deployment/keycloak \
    deployment/annonces deployment/notifications deployment/front; do
    attendre "$ESPACE" "$ressource" 10m
  done
  for ressource in statefulset/prometheus statefulset/loki statefulset/syslog statefulset/grafana \
    deployment/kube-state-metrics daemonset/fluent-bit; do
    attendre observabilite "$ressource" 10m
  done
  k wait -n "$ESPACE" --for=condition=Ready certificate/certificat-site --timeout=2m
  k wait -n observabilite --for=condition=Ready certificate/certificat-grafana --timeout=2m
  echo "Version $version déployée : https://epouvante.localhost (supervision : https://grafana.epouvante.localhost)"
}

# Vérifie que la supervision reçoit bien les mesures et les journaux.
verifier() {
  local cibles journaux
  echo "Attente des premières mesures et des premiers journaux…"
  for _ in $(seq 1 30); do
    cibles=$(k exec -n observabilite statefulset/prometheus -- wget -qO- 'http://localhost:9090/api/v1/query?query=sum(up)/count(up)' |
      sed -n 's/.*"value":\[[^,]*,"\([^"]*\)".*/\1/p')
    journaux=$(k exec -n observabilite statefulset/syslog -c rsyslog -- find /var/log/epouvante -name '*.log' | wc -l)
    if [ "$cibles" = "1" ] && [ "$journaux" -gt 0 ]; then
      echo "Toutes les cibles de Prometheus répondent ; $journaux fichiers de journaux sur le serveur syslog."
      return 0
    fi
    sleep 10
  done
  echo "Échec : cibles de Prometheus disponibles = ${cibles:-?}, fichiers syslog = ${journaux:-0}" >&2
  k exec -n observabilite statefulset/prometheus -- wget -qO- 'http://localhost:9090/api/v1/query?query=up==0' >&2
  return 1
}

case "${1:-}" in
  deployer)
    version=$(git rev-parse --verify "${2:-origin/dev}^{commit}")
    [ -f Back/.env ] || { echo "Back/.env manque : lancez outils/creer-env.sh." >&2; exit 1; }
    demarrer
    deployer "$version"
    ;;
  verifier) verifier ;;
  certificat)
    k get secret autorite-locale -n cert-manager -o jsonpath='{.data.ca\.crt}' | base64 -d > autorite-locale.crt
    echo "Certificat enregistré dans autorite-locale.crt"
    ;;
  arreter) minikube stop -p "$PROFIL" ;;
  supprimer) minikube delete -p "$PROFIL" ;;
  *)
    sed -n '2,8s/^# \{0,1\}//p' "$0" >&2
    exit 2
    ;;
esac
