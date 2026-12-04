# bloc-3-indiv

Application web composée d'un front Next.js et d'une API Express reliée à PostgreSQL.

| Dossier | Contenu | Technologies |
|---|---|---|
| [`Front/`](Front/) | Interface web | Next.js 16, React 19, TypeScript |
| [`Back/`](Back/) | API et base de données | Node 24, Express 5, TypeScript, PostgreSQL 17 |

## Prérequis

- Node.js 24 ou plus récent
- Docker avec Docker Compose (pour PostgreSQL)

## Installation

Depuis la racine du projet :

```bash
(cd Front && npm install)
(cd Back && npm install && cp -n .env.example .env)
```

Remplacez ensuite les deux mots de passe `change-me` dans `Back/.env` **avant** le premier démarrage de la base : ils sont enregistrés à sa création. Ce fichier est ignoré par Git.

## Lancement

Dans un premier terminal, la base puis l'API :

```bash
cd Back
npm run db:up
npm run dev
```

Dans un second terminal, le front :

```bash
cd Front
npm run dev
```

| Service | Adresse |
|---|---|
| Front | http://localhost:3000 |
| API | http://localhost:3001 |
| PostgreSQL | `localhost:5432` |

Pour vérifier que l'API accède à la base, ouvrez http://localhost:3001/health. Réponse attendue :

```json
{"status":"ok","database":"ok"}
```

## Commandes

| Dossier | Commande | Rôle |
|---|---|---|
| `Front` | `npm run dev` | Lance le serveur de développement |
| `Front` | `npm run build` | Compile pour la production |
| `Front` | `npm start` | Lance la version compilée |
| `Front` | `npm run lint` | Analyse le code avec ESLint |
| `Back` | `npm run dev` | Lance l'API avec rechargement automatique |
| `Back` | `npm start` | Lance l'API sans rechargement |
| `Back` | `npm run typecheck` | Vérifie les types |
| `Back` | `npm run db:up` | Démarre PostgreSQL |
| `Back` | `npm run db:down` | Arrête PostgreSQL en conservant les données |

## Base de données

Le serveur PostgreSQL héberge deux bases, créées au premier démarrage :

| Base | Utilisateur | Usage |
|---|---|---|
| `app` | `app` | API |
| `sonarqube` | `sonar` | SonarQube |

SonarQube n'est pas encore installé ; seule sa base est prête.

Si le port 5432 est déjà utilisé, changez `PGPORT` dans `Back/.env`, puis relancez `npm run db:up`.
