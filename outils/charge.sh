#!/bin/bash
# Test de charge JMeter (plan : outils/charge.jmx) du site déployé sur Minikube.
#   outils/charge.sh [-Jvisiteurs=30 -Jmembres=10 -Jmontee=60 -Jduree=300]
# Rapport HTML : outils/resultats/rapport/index.html.
# Échoue si plus de 1 % des requêtes échouent ou si le 95e centile dépasse 1 s.
set -euo pipefail
cd "$(dirname "$0")"

# Image JMeter : l'archive d'Apache est vérifiée par son empreinte (il n'existe pas d'image officielle).
docker build -q -t bloc-3-indiv-jmeter - > /dev/null <<'EOF'
FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
RUN apk upgrade --no-cache \
  && wget -q -O /tmp/jmeter.tgz https://archive.apache.org/dist/jmeter/binaries/apache-jmeter-5.6.3.tgz \
  && echo "5978a1a35edb5a7d428e270564ff49d2b1b257a65e17a759d259a9283fc17093e522fe46f474a043864aea6910683486340706d745fcdf3db1505fd71e689083  /tmp/jmeter.tgz" | sha512sum -c - \
  && tar -xzf /tmp/jmeter.tgz -C /opt && mv /opt/apache-jmeter-5.6.3 /opt/jmeter && rm /tmp/jmeter.tgz
USER 1000:1000
ENTRYPOINT ["/opt/jmeter/bin/jmeter"]
EOF

rm -rf resultats && mkdir resultats
# Le mot de passe des comptes de démonstration passe par un fichier, pas par la ligne de commande.
(umask 077; echo "mot_de_passe=$(grep -E '^DEMO_PASSWORD=' ../Back/.env | cut -d= -f2-)" > resultats/secret.properties)
trap 'rm -f resultats/secret.properties' EXIT

# Les noms du site mènent au Mac, où Minikube publie le port 443.
# JMeter est limité à un cœur, car il tourne sur la même machine que le cluster.
docker run --rm --cpus 1 --user "$(id -u):$(id -g)" -w /travail -v "$PWD:/travail" \
  --add-host epouvante.localhost:host-gateway --add-host auth.epouvante.localhost:host-gateway \
  bloc-3-indiv-jmeter -n -t charge.jmx -q resultats/secret.properties \
  -Jjmeter.save.saveservice.subresults=false \
  -l resultats/resultats.jtl -j resultats/jmeter.log -e -o resultats/rapport "$@"

node -e '
const s = require("./resultats/rapport/statistics.json").Total;
console.log(`${s.sampleCount} requêtes, ${s.errorPct.toFixed(2)} % d erreurs, médiane ${Math.round(s.medianResTime)} ms, ` +
  `95e centile ${Math.round(s.pct2ResTime)} ms, ${s.throughput.toFixed(1)} req/s`);
const ok = s.errorPct <= 1 && s.pct2ResTime <= 1000;
console.log(ok ? "Objectifs atteints" : "Objectifs manqués (1 % d erreurs et 1 s au 95e centile au plus)");
process.exit(ok ? 0 : 1);'
echo "Rapport : outils/resultats/rapport/index.html"
