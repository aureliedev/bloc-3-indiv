#!/bin/bash
# Vérifie la syntaxe des règles d'alerte et rejoue leurs tests (Monitoring/prometheus/alertes.test.yml).
set -euo pipefail
cd "$(dirname "$0")/../Monitoring/prometheus"
promtool() { docker run --rm -v "$PWD:/regles:ro" -w /regles --entrypoint promtool prom/prometheus:v3.16.0 "$@"; }
promtool check rules alertes.yml
promtool test rules alertes.test.yml
