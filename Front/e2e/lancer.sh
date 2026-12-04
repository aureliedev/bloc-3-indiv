#!/bin/bash
# Démarre une pile Docker jetable, lance Playwright, puis supprime la pile et ses données.
# Le nom de projet est imposé : la pile de développement n'est jamais touchée.
set -e
cd "$(dirname "$0")/.."

pile() {
  docker compose -p bloc-3-indiv-e2e -f ../Back/docker-compose.yml -f ../Back/docker-compose.e2e.yml "$@"
}
# Adresses propres à cette pile ; elles remplacent celles de Back/.env.
export FRONT_URL=http://localhost:3100 KEYCLOAK_URL=http://localhost:8180

trap 'pile down -v' EXIT

pile down -v
pile up -d --build --wait
npx playwright test "$@"
