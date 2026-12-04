# bloc-3-indiv

Prototype de la plateforme de **La Petite Maison de l'Épouvante** : un espace de troc où un membre publie un article à échanger ou à donner, et où les personnes intéressées par sa catégorie reçoivent une notification.

Le projet avance par étapes. Le back est en place, avec des données encore stockées en mémoire. La suite : PostgreSQL, front, Keycloak, Kafka, CI/CD, Minikube et observabilité.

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

Remplacez ensuite les deux mots de passe `change-me` dans `Back/.env` **avant** le premier démarrage de la base : ils sont enregistrés à sa création. Ce fichier est ignoré par Git.

## Lancement

Le back (les deux microservices et PostgreSQL), dans Docker :

```bash
cd Back
npm run docker:up
```

Le front, dans un autre terminal :

```bash
cd Front
npm run dev
```

| Service | Adresse |
|---|---|
| Front | http://localhost:3000 |
| Microservice `annonces` | http://localhost:3001 |
| Microservice `notifications` | http://localhost:3002 |
| PostgreSQL | `localhost:5432` |

Pour développer un microservice avec rechargement automatique, arrêtez son conteneur (`docker compose stop annonces`), puis lancez `npm run dev:annonces`.

## API

| Service | Route | Accès | Rôle |
|---|---|---|---|
| `annonces` | `GET /annonces?categorie=film` | public | Lister les annonces (filtre facultatif) |
| `annonces` | `POST /annonces` | connecté | Publier une annonce |
| `annonces` | `PATCH /annonces/:id/masquer` | modérateur | Masquer une annonce |
| `notifications` | `GET /interets` | connecté | Lire ses centres d'intérêt |
| `notifications` | `PUT /interets` | connecté | Remplacer ses centres d'intérêt |
| `notifications` | `GET /notifications` | connecté | Lire ses notifications |
| les deux | `GET /health`, `GET /metrics` | technique | État et métriques Prometheus |

Catégories : `figurine`, `jeu`, `film`, `bd`, `fanzine`, `goodie`. Types d'annonce : `echange`, `don`.

> **Authentification simulée.** Avant l'arrivée de Keycloak, l'identité est lue dans les en-têtes `x-user-id` et `x-user-role` (`membre` ou `moderateur`), que n'importe qui peut falsifier. Les services ne doivent donc pas être exposés hors de la machine.

```bash
curl -X POST http://localhost:3001/annonces \
  -H 'content-type: application/json' -H 'x-user-id: alice' \
  -d '{"titre":"Figurine Nosferatu","categorie":"figurine","type":"echange"}'
```

## Commandes

| Dossier | Commande | Rôle |
|---|---|---|
| `Front` | `npm run dev` | Lance le serveur de développement |
| `Front` | `npm run build` | Compile pour la production |
| `Front` | `npm start` | Lance la version compilée |
| `Front` | `npm run lint` | Analyse le code avec ESLint |
| `Back` | `npm run docker:up` | Construit et démarre tous les conteneurs |
| `Back` | `npm run docker:down` | Arrête les conteneurs en conservant la base |
| `Back` | `npm run dev:annonces` | Lance `annonces` avec rechargement automatique |
| `Back` | `npm run dev:notifications` | Lance `notifications` avec rechargement automatique |
| `Back` | `npm test` | Lance les tests |
| `Back` | `npm run test:coverage` | Lance les tests et échoue sous 80 % de couverture |
| `Back` | `npm run typecheck` | Vérifie les types |
| `Back` | `npm run db:up` / `db:down` | Démarre / arrête PostgreSQL seul |

## Base de données

Le serveur PostgreSQL héberge deux bases, créées au premier démarrage :

| Base | Utilisateur | Usage |
|---|---|---|
| `app` | `app` | Pas encore utilisée : remplacée à l'étape 2 par une base par microservice |
| `sonarqube` | `sonar` | SonarQube |

SonarQube n'est pas encore installé ; seule sa base est prête.

Si le port 5432 est déjà utilisé, changez `PGPORT` dans `Back/.env`, puis relancez `npm run db:up`.
