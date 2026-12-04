# bloc-3-indiv

Prototype de la plateforme de **La Petite Maison de l'Épouvante** : un espace de troc où un membre publie un article à échanger ou à donner, et où les personnes intéressées par sa catégorie reçoivent une notification.

Le projet avance par étapes. Le back, ses bases PostgreSQL et le front sont en place. La suite : Keycloak, Kafka, CI/CD, Minikube et observabilité.

| Dossier | Contenu | Technologies |
|---|---|---|
| [`Front/`](Front/) | Interface web | Next.js 16, React 19, TypeScript |
| [`Back/`](Back/) | Microservices et base de données | Node 24, Express 5, TypeScript, PostgreSQL 17 |
| [`docs/`](docs/) | Journal des choix, difficultés et limites | Markdown |

## Prérequis

- Node.js 24 ou plus récent
- Docker avec Docker Compose

## Installation

Depuis la racine du projet :

```bash
(cd Front && npm install)
(cd Back && npm install && cp -n .env.example .env)
```

Remplacez ensuite tous les mots de passe `change-me` dans `Back/.env` **avant** le premier démarrage de la base : ils sont enregistrés à sa création. Utilisez une valeur différente pour chacun (par exemple avec `openssl rand -hex 16`). Ce fichier est ignoré par Git.

## Lancement

Toute l'application (front, microservices et PostgreSQL), dans Docker :

```bash
cd Back
npm run docker:up
```

Ouvrez ensuite http://localhost:3000 et connectez-vous avec un compte fictif, sans mot de passe : Alice et Bob sont membres, Momo fait la modération.

| Service | Adresse | Conteneur |
|---|---|---|
| Front | http://localhost:3000 | `bloc-3-indiv-front` |
| Microservice `annonces` | http://localhost:3001 | `bloc-3-indiv-back-annonces` |
| Microservice `notifications` | http://localhost:3002 | `bloc-3-indiv-back-notifications` |
| PostgreSQL | `localhost:5432` | `bloc-3-indiv-postgres` |

Pour développer avec rechargement automatique, arrêtez d'abord le conteneur concerné, depuis `Back` :

- front : `docker compose stop front`, puis `npm run dev` depuis `Front` ;
- microservice : `docker compose stop annonces`, puis `npm run dev:annonces` depuis `Back`.

## Pages

| Page | Accès | Rôle |
|---|---|---|
| `/` | public | Consulter et filtrer les annonces ; les masquer (modération) |
| `/annonces/nouvelle` | connecté | Publier une annonce |
| `/interets` | connecté | Choisir ses centres d'intérêt |
| `/notifications` | connecté | Lire ses notifications |
| `/connexion` | public | Choisir un compte fictif |

Le navigateur ne contacte jamais les microservices : c'est le serveur Next.js qui les appelle.

## API

| Service | Route | Accès | Rôle |
|---|---|---|---|
| `annonces` | `GET /annonces?categorie=film` | public | Lister les annonces (filtre facultatif) |
| `annonces` | `POST /annonces` | connecté | Publier une annonce |
| `annonces` | `PATCH /annonces/:id/masquer` | modérateur | Masquer une annonce |
| `notifications` | `GET /interets` | connecté | Lire ses centres d'intérêt |
| `notifications` | `PUT /interets` | connecté | Remplacer ses centres d'intérêt |
| `notifications` | `GET /notifications` | connecté | Lire ses notifications |
| les deux | `GET /health` | technique | Le service répond |
| les deux | `GET /ready` | technique | Le service accède à sa base (503 sinon) |
| les deux | `GET /metrics` | technique | Métriques Prometheus |

Catégories : `figurine`, `jeu`, `film`, `bd`, `fanzine`, `goodie`. Types d'annonce : `echange`, `don`.

> **Authentification simulée.** Avant l'arrivée de Keycloak, le front propose des comptes sans mot de passe, et les microservices lisent l'identité dans les en-têtes `x-user-id` et `x-user-role` (`membre` ou `moderateur`), que n'importe qui peut falsifier. Les services ne doivent donc pas être exposés hors de la machine.

```bash
curl -X POST http://localhost:3001/annonces \
  -H 'content-type: application/json' -H 'x-user-id: alice' \
  -d '{"titre":"Figurine Nosferatu","categorie":"figurine","type":"echange"}'
```

## Commandes

| Dossier | Commande | Rôle |
|---|---|---|
| `Front` | `npm run dev` | Lance le serveur de développement |
| `Front` | `npm run build` | Compile pour la production (l'image Docker le fait aussi) |
| `Front` | `npm run lint` | Analyse le code avec ESLint |
| `Front` | `npm run typecheck` | Vérifie les types |
| `Front` | `npm test` | Lance les tests unitaires |
| `Front` | `npm run test:e2e` | Teste l'application dans un navigateur, sur une pile Docker jetable |
| `Back` | `npm run docker:up` | Construit et démarre tous les conteneurs |
| `Back` | `npm run docker:down` | Arrête les conteneurs en conservant la base |
| `Back` | `npm run dev:annonces` | Lance `annonces` avec rechargement automatique |
| `Back` | `npm run dev:notifications` | Lance `notifications` avec rechargement automatique |
| `Back` | `npm test` | Lance les tests rapides, sans Docker |
| `Back` | `npm run test:integration` | Lance les tests sur un PostgreSQL jetable (Docker requis) |
| `Back` | `npm run test:coverage` | Lance tous les tests et échoue sous 80 % de couverture (Docker requis) |
| `Back` | `npm run typecheck` | Vérifie les types |
| `Back` | `npm run db:up` / `db:down` | Démarre / arrête PostgreSQL seul |

Avant le premier `npm run test:e2e`, installez le navigateur de test depuis `Front` : `npx playwright install chromium`.

## Base de données

Un seul serveur PostgreSQL héberge une base par service. Chaque base a son propre utilisateur, du même nom, qui ne peut pas se connecter aux autres.

| Base | Contenu |
|---|---|
| `annonces` | Table `annonces` |
| `notifications` | Tables `interets` et `notifications` |
| `keycloak` | Vide, prête pour Keycloak |
| `sonarqube` | Vide, prête pour SonarQube |

**Migrations :** chaque service applique au démarrage les fichiers SQL de son dossier `migrations/` qui ne l'ont pas encore été. Pour modifier une table, ajoutez un fichier (`002_….sql`) ; ne modifiez jamais un fichier déjà appliqué.

**Repartir de zéro :** `docker compose down -v`, depuis `Back`, supprime définitivement toutes les données. Les bases sont recréées au démarrage suivant.

Si le port 5432 est déjà utilisé, changez `PGPORT` dans `Back/.env`, puis relancez `npm run docker:up`.
