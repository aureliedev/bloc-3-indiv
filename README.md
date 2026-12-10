# bloc-3-indiv

Prototype de la plateforme de **La Petite Maison de l'Épouvante** : un espace de troc où un membre publie un article à échanger ou à donner, et où les personnes intéressées par sa catégorie reçoivent une notification.

Le projet avance par étapes. Le back, ses bases PostgreSQL, le front, la connexion par Keycloak, les notifications par Kafka, le pipeline CI/CD, le déploiement sur Minikube, la supervision, les tests de charge et l'audit de sécurité sont en place. La suite : la soutenance.

| Dossier | Contenu | Technologies |
|---|---|---|
| [`Front/`](Front/) | Interface web | Next.js 16, React 19, TypeScript |
| [`Back/`](Back/) | Microservices, base de données et messages | Node 24, Express 5, TypeScript, PostgreSQL 17, Kafka 4 |
| [`.github/workflows/`](.github/workflows/) | Pipeline CI/CD | GitHub Actions |
| [`k8s/`](k8s/) | Déploiement sur Kubernetes | Minikube, Traefik, cert-manager |
| [`Monitoring/`](Monitoring/) | Supervision : mesures, alertes, tableaux de bord, journaux | Prometheus, Grafana, Loki, Fluent Bit, rsyslog |
| [`outils/`](outils/) | Scripts utilisés sur le poste et dans le pipeline, tests de charge | Bash, SonarQube, Trivy, JMeter |
| [`docs/`](docs/) | Journal des choix, difficultés et limites ; audit de sécurité et tests de charge | Markdown |

## Prérequis

- Node.js 24 ou plus récent
- Docker avec Docker Compose
- Pour Kubernetes seulement : Minikube, kubectl et Helm

## Installation

Depuis la racine du projet :

```bash
(cd Front && npm install)
(cd Back && npm install)
outils/creer-env.sh
```

Le script crée `Back/.env` avec des mots de passe aléatoires, sans modifier un fichier existant. Ce fichier est ignoré par Git. Les mots de passe sont enregistrés à la création de la base : les changer ensuite dans le fichier ne suffit pas.

## Lancement

Toute l'application (front, microservices, Keycloak, Kafka et PostgreSQL), dans Docker :

```bash
cd Back
npm run docker:up
```

Ouvrez ensuite http://localhost:3200. Créez un compte, ou connectez-vous avec un compte de démonstration (mot de passe : `DEMO_PASSWORD`, dans `Back/.env`) :

| Compte | Rôle |
|---|---|
| `alice`, `bob` | `membre` |
| `momo` | `admin` |

| Service | Adresse | Conteneur |
|---|---|---|
| Front | http://localhost:3200 | `bloc-3-indiv-front` |
| Microservice `annonces` | http://localhost:3001 | `bloc-3-indiv-back-annonces` |
| Microservice `notifications` | http://localhost:3002 | `bloc-3-indiv-back-notifications` |
| Keycloak | http://localhost:8090 | `bloc-3-indiv-keycloak` |
| Kafka | `127.0.0.1:9094` | `bloc-3-indiv-kafka` |
| PostgreSQL | `localhost:5440` | `bloc-3-indiv-postgres` |
| SonarQube (seulement après `npm run sonar`) | http://localhost:9020 | `bloc-3-indiv-sonarqube` |

Pour développer avec rechargement automatique, arrêtez d'abord le conteneur concerné, depuis `Back` :

- front : `docker compose stop front`, puis `npm run dev` depuis `Front` ;
- microservice : `docker compose stop annonces`, puis `npm run dev:annonces` depuis `Back`.

## Pages

| Page | Accès | Rôle |
|---|---|---|
| `/` | public | Consulter et filtrer les annonces ; les masquer (admin) |
| `/annonces/nouvelle` | membre | Publier une annonce |
| `/interets` | membre | Choisir ses centres d'intérêt |
| `/notifications` | membre | Lire ses notifications |
| `/connexion` | public | Se connecter ou créer un compte, sur Keycloak |

Le navigateur ne contacte jamais les microservices : c'est le serveur Next.js qui les appelle.

## API

| Service | Route | Accès | Rôle |
|---|---|---|---|
| `annonces` | `GET /annonces?categorie=film` | public | Lister les 50 annonces les plus récentes (filtre facultatif) |
| `annonces` | `POST /annonces` | `membre` | Publier une annonce |
| `annonces` | `PATCH /annonces/:id/masquer` | `admin` | Masquer une annonce |
| `notifications` | `GET /interets` | `membre` | Lire ses centres d'intérêt |
| `notifications` | `PUT /interets` | `membre` | Remplacer ses centres d'intérêt |
| `notifications` | `GET /notifications` | `membre` | Lire ses notifications |
| les deux | `GET /health` | technique | Le service répond |
| les deux | `GET /ready` | technique | Le service accède à sa base (503 sinon) |
| les deux | `GET /metrics` | technique | Métriques Prometheus |

Catégories : `figurine`, `jeu`, `film`, `bd`, `fanzine`, `goodie`. Types d'annonce : `echange`, `don`.

Les routes protégées attendent un jeton Keycloak dans l'en-tête `Authorization: Bearer …`. Elles répondent 401 sans jeton valide, et 403 sans le rôle demandé.

```bash
curl http://localhost:3001/annonces
```

## Connexion et rôles

| Rôle | Droits | Attribution |
|---|---|---|
| aucun (visiteur) | Consulter les annonces | |
| `membre` | Publier, choisir ses centres d'intérêt, lire ses notifications | Automatique à la création du compte |
| `admin` | Comme `membre`, et masquer une annonce | À la main, dans la console Keycloak |

**Console Keycloak :** http://localhost:8090, utilisateur `admin`, mot de passe `KEYCLOAK_ADMIN_PASSWORD` (dans `Back/.env`). Ce compte gère Keycloak ; il n'a rien à voir avec le rôle `admin` du site.

**Donner le rôle `admin` :** dans la console, choisissez le realm `epouvante`, puis *Users*, la personne, *Role mapping* et *Assign role*. Elle doit ensuite se reconnecter.

**Configuration :** `Back/keycloak/epouvante-realm.json` n'est importé que si le realm n'existe pas encore. Une modification de ce fichier, ou de `FRONT_URL`, `KEYCLOAK_CLIENT_SECRET` et `DEMO_PASSWORD`, n'a donc pas d'effet sur un Keycloak déjà initialisé.

## Notifications

1. Un membre publie une annonce. Le service `annonces` enregistre, dans la même transaction, l'annonce et un événement à envoyer.
2. Le service `annonces` envoie l'événement dans le sujet Kafka `annonces`, puis l'efface de sa base.
3. Le service `notifications` le reçoit et crée une notification pour chaque personne intéressée par la catégorie, sauf l'auteur.

Si Kafka ou `notifications` est arrêté, la publication fonctionne quand même : les notifications arrivent à son retour.

**Essayer :** connectez-vous avec `bob` et choisissez « Films » dans ses centres d'intérêt. Dans une fenêtre de navigation privée, publiez un film avec `alice`. Rechargez ensuite la page Notifications de `bob`.

**Voir les messages**, depuis `Back` (Ctrl+C pour quitter) :

```bash
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 --topic annonces --from-beginning
```

## Commandes

| Dossier | Commande | Rôle |
|---|---|---|
| `Front` | `npm run dev` | Lance le serveur de développement |
| `Front` | `npm run build` | Compile pour la production (l'image Docker le fait aussi) |
| `Front` | `npm run lint` | Analyse le code avec ESLint |
| `Front` | `npm run typecheck` | Vérifie les types |
| `Front` | `npm test` | Lance les tests unitaires |
| `Front` | `npm run test:coverage` | Lance les tests unitaires et mesure la couverture |
| `Front` | `npm run test:minikube` | Teste le site déployé sur Minikube (y crée des annonces d'essai) |
| `Front` | `npm run test:e2e` | Teste l'application dans un navigateur, sur une pile Docker jetable |
| `Back` | `npm run docker:up` | Construit et démarre tous les conteneurs |
| `Back` | `npm run docker:down` | Arrête les conteneurs en conservant la base |
| `Back` | `npm run dev:annonces` | Lance `annonces` avec rechargement automatique |
| `Back` | `npm run dev:notifications` | Lance `notifications` avec rechargement automatique |
| `Back` | `npm test` | Lance les tests rapides, sans Docker |
| `Back` | `npm run test:integration` | Lance les tests sur un PostgreSQL et un Kafka jetables (Docker requis) |
| `Back` | `npm run test:coverage` | Lance tous les tests et échoue sous 80 % de couverture (Docker requis) |
| `Back` | `npm run typecheck` | Vérifie les types |
| `Back` | `npm run sonar` | Lance les tests, puis analyse le code avec SonarQube (Docker requis) |
| `Back` | `npm run sonar:down` | Arrête SonarQube en conservant ses résultats |
| `Back` | `npm run trivy` | Cherche les vulnérabilités du dépôt et des images (après `docker:up`) |
| `Back` | `npm run observabilite:up` / `observabilite:down` | Démarre / arrête Prometheus et Grafana |
| `Back` | `npm run db:up` / `db:down` | Démarre / arrête PostgreSQL seul |

Avant le premier `npm run test:e2e`, installez le navigateur de test depuis `Front` : `npx playwright install chromium`.

## CI/CD

Le [pipeline](.github/workflows/ci.yml) se lance à chaque push sur `dev` ou `main`, à chaque pull request et chaque lundi. Il s'exécute sur les serveurs de GitHub et ne demande aucun secret à configurer.

| Étape | Échoue si |
|---|---|
| Tests du back | Un test échoue, ou la couverture est sous 80 % |
| Tests du front | ESLint, les types ou un test signalent une erreur |
| Dépendances et secrets (Trivy) | Une vulnérabilité haute ou critique a un correctif, ou un secret est présent |
| Qualité du code (SonarQube) | Note inférieure à A, couverture sous 80 % ou plus de 3 % de code dupliqué |
| Images Docker | Un test dans un navigateur échoue, ou une image est vulnérable |
| Publication (push uniquement) | Une des étapes précédentes a échoué |
| Déploiement de vérification (push uniquement) | Les images publiées ne fonctionnent pas dans un cluster Minikube neuf |

Les images publiées sont `ghcr.io/aureliedev/bloc-3-indiv-front`, `-back-annonces` et `-back-notifications`, pour processeur ARM. Chacune porte l'identifiant du commit et le nom de la branche.

**SonarQube sur le poste :** `npm run sonar`, depuis `Back`, puis http://localhost:9020 (utilisateur `admin`, mot de passe `SONARQUBE_ADMIN_PASSWORD` dans `Back/.env`). Il utilise environ 2,4 Go de mémoire.

**Accepter une vulnérabilité :** ajoutez-la dans [`.trivyignore.yaml`](.trivyignore.yaml), avec une raison et une date de fin.

## Kubernetes (Minikube)

```bash
outils/minikube.sh deployer            # dernier commit poussé sur dev (faites « git fetch » avant)
outils/minikube.sh deployer <commit>   # un commit précis, par exemple pour revenir en arrière
outils/minikube.sh arreter             # conserve les données
outils/minikube.sh supprimer           # supprime le cluster et ses données
```

Le script crée un cluster séparé, nommé `bloc-3-indiv`, et y installe les images publiées par le pipeline. Le site est sur **https://epouvante.localhost**, avec les mêmes comptes que Docker Compose mais une base différente. Le cluster réserve 5 Go de mémoire. Avec 8 Go pour Docker, arrêtez-le (`outils/minikube.sh arreter`) avant `npm run test:e2e` ou `npm run sonar` : sinon, les tests échouent faute de mémoire.

**Certificat :** le navigateur affiche un avertissement, car le certificat vient d'une autorité locale. Vous pouvez l'accepter, ou faire confiance à cette autorité sur macOS :

```bash
outils/minikube.sh certificat
security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db autorite-locale.crt
```

**Suivre le cluster :**

```bash
kubectl --context bloc-3-indiv -n epouvante get pods,hpa
```

**Console Keycloak :** elle n'est pas exposée. Lancez la commande suivante, puis ouvrez http://localhost:8091/admin/.

```bash
kubectl --context bloc-3-indiv -n epouvante port-forward svc/keycloak 8091:8080
```

## Supervision

| Outil | Rôle | Historique |
|---|---|---|
| Prometheus | Relève les mesures toutes les 15 s et évalue les alertes | 90 jours (4 Go au plus) |
| Grafana | Tableaux de bord et alertes | 90 jours |
| Loki | Journaux consultables dans Grafana | 90 jours |
| rsyslog | Archive des journaux, un fichier par service et par jour | 90 jours |
| Fluent Bit | Recueille les journaux des conteneurs et les envoie à Loki et à rsyslog | |

**Sur Minikube** (tout est installé par `outils/minikube.sh deployer`) : Grafana sur https://grafana.epouvante.localhost, utilisateur `admin`, mot de passe `GRAFANA_ADMIN_PASSWORD` dans `Back/.env`. Prometheus, Loki et rsyslog ne sont pas exposés.

**Avec Docker Compose** : `npm run observabilite:up`, depuis `Back`, puis Grafana sur http://localhost:3300 et Prometheus sur http://localhost:9095. Seuls les mesures et les tableaux *Vue d'ensemble* et *Services* y sont disponibles.

**Tableaux de bord** (dossier *Épouvante*) :
- *Vue d'ensemble* : les 4 indicateurs clés (disponibilité, taux d'erreurs, temps de réponse, délai de notification) et l'activité ;
- *Services* : détail par microservice, Kafka et connexions Keycloak ;
- *Kubernetes* : processeur, mémoire, réplicas, certificats ;
- *Journaux* : recherche dans les journaux de tous les conteneurs.

**Alertes** : 8 règles, testées dans le pipeline. Que faire pour chacune : [docs/alertes.md](docs/alertes.md).

**Lire l'archive syslog :**

```bash
kubectl --context bloc-3-indiv -n observabilite exec syslog-0 -c rsyslog -- ls -R /var/log/epouvante
kubectl --context bloc-3-indiv -n observabilite exec syslog-0 -c rsyslog -- tail /var/log/epouvante/annonces/2026-12-09.log
```

## Tests de charge

Sur Minikube déployé, depuis la racine du projet : `outils/charge.sh` (30 visiteurs et 10 membres pendant 5 minutes ; à modifier par exemple avec `-Jvisiteurs=150`). Le script échoue si plus de 1 % des requêtes échouent ou si le 95e centile dépasse 1 s. Rapport HTML : `outils/resultats/rapport/index.html`.

Résultats, audit de sécurité et plan de remédiation : [docs/audit-securite.md](docs/audit-securite.md).

## Base de données

Un seul serveur PostgreSQL héberge une base par service. Chaque base a son propre utilisateur, du même nom, qui ne peut pas se connecter aux autres.

| Base | Contenu |
|---|---|
| `annonces` | Tables `annonces` et `evenements` (événements en attente d'envoi à Kafka) |
| `notifications` | Tables `interets` et `notifications` |
| `keycloak` | Comptes, rôles et réglages de Keycloak |
| `sonarqube` | Résultats et historique des analyses de code |

**Migrations :** chaque service applique au démarrage les fichiers SQL de son dossier `migrations/` qui ne l'ont pas encore été. Pour modifier une table, ajoutez un fichier (`002_….sql`) ; ne modifiez jamais un fichier déjà appliqué.

**Repartir de zéro :** `docker compose down -v`, depuis `Back`, supprime définitivement toutes les données. Les bases sont recréées au démarrage suivant.

Si le port 5440 est déjà utilisé, changez `PGPORT` dans `Back/.env`, puis relancez `npm run docker:up`.
