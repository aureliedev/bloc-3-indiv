# Journal du projet

Choix, difficultés et limites, notés étape par étape.

## Étape 1 : back

### Choix

| Choix | Raison |
|---|---|
| Deux microservices, `annonces` et `notifications` | La publication reste possible même si les notifications sont en panne. Chacun pourra monter en charge séparément. |
| Paquet partagé `commun` | Sécurité HTTP, erreurs, logs et métriques sont écrits une seule fois, ce qui évite la duplication. Contrepartie : le modifier oblige à reconstruire les deux services. |
| Règles métier séparées du stockage (interface `Depot…`) | Le passage à PostgreSQL ne changera ni les règles ni les routes. |
| Contrat d'événement `annonce.publiee` validé par un schéma | Les deux services s'appuient sur la même définition du message. |
| Notification unique par couple utilisateur et annonce | Kafka peut livrer un message plusieurs fois : le rejouer ne doit pas créer de doublon. |
| TypeScript exécuté directement par Node 24 | Pas d'étape de compilation. Les types sont vérifiés à part par `npm run typecheck`. |
| Test runner intégré à Node | Aucune dépendance de test à maintenir. La mesure de couverture est encore signalée comme expérimentale par Node. |

### Sécurité déjà en place

- Validation de toutes les entrées ; l'auteur et le statut ne peuvent pas être imposés par le client.
- Corps de requête limité à 20 ko, en-têtes de sécurité (Helmet), erreurs internes masquées au client.
- Conteneurs exécutés sans droits root, ports ouverts uniquement sur la machine locale.

### Résultats

- 25 tests réussis, 94,7 % de lignes couvertes. Les fichiers de démarrage `index.ts` des services ne sont pas chargés par les tests, donc pas comptés.
- Routes vérifiées par des appels HTTP sur les conteneurs.

### Limites

- L'identité est simulée par des en-têtes falsifiables, jusqu'à Keycloak (étape 4).
- Les données sont en mémoire : elles disparaissent au redémarrage, et plusieurs réplicas ne les partageraient pas (étape 2).
- Publier une annonce ne crée pas encore de notification : l'événement est seulement journalisé (étape 5).
- `GET /annonces` renvoie toutes les annonces. Une pagination sera nécessaire avant les tests de charge.
- `/metrics` est accessible sans authentification : il ne devra pas être exposé par l'Ingress (étape 7).

## Étape 2 : base de données

### Choix

| Choix | Raison |
|---|---|
| Une base et un utilisateur par service, sur un seul serveur | Les données restent isolées sans lancer un serveur par service. En production, on séparerait les serveurs. |
| `REVOKE CONNECT ... FROM PUBLIC` sur chaque base | Par défaut, PostgreSQL laisse tout utilisateur se connecter à toutes les bases. |
| Migrations SQL appliquées au démarrage, dans une transaction | Le schéma est versionné avec le code. En cas d'erreur, la base reste dans son état initial. |
| Verrou PostgreSQL pendant les migrations | Plusieurs réplicas peuvent démarrer en même temps sur Kubernetes : un seul migre, les autres attendent. |
| Requêtes SQL paramétrées, sans ORM | Peu de requêtes, toutes simples. Les paramètres protègent des injections SQL. |
| Contraintes `CHECK` et `UNIQUE` en base | Les règles essentielles tiennent même si le code a un défaut. L'absence de doublon résiste aux ajouts simultanés. |
| `/health` et `/ready` séparés | Si la base tombe, Kubernetes doit cesser d'envoyer du trafic au service, pas le redémarrer. |

### Tests

- Les mêmes tests de stockage s'exécutent sur la version en mémoire et sur PostgreSQL : la doublure utilisée par les tests rapides se comporte donc comme la vraie base.
- Testcontainers démarre un PostgreSQL jetable, initialisé par le vrai script `db/init`.

### Résultats

- 44 tests réussis, dont 11 sur PostgreSQL ; 95,2 % de lignes couvertes.
- Les données survivent à la suppression et à la recréation des conteneurs.
- Base arrêtée : `/health` répond 200, `/ready` répond 503, et le service repart seul au retour de la base.
- L'utilisateur `annonces` est refusé sur la base `notifications`.

### Difficultés

- Les scripts d'initialisation de l'image PostgreSQL ne s'exécutent qu'à la création du volume. Il a fallu le recréer (il était vide) ; la base `keycloak` est donc créée dès maintenant.
- `npm audit` signale 6 vulnérabilités modérées dans les dépendances de Testcontainers. Elles ne concernent que les tests : `npm audit --omit=dev` n'en trouve aucune. La correction proposée par npm imposerait une ancienne version de Testcontainers, elle n'a pas été appliquée.

### Limites

- Les limites « données en mémoire » de l'étape 1 sont levées ; les autres restent valables.
- L'annonce est enregistrée, puis l'événement est émis : une panne entre les deux perdrait la notification. À traiter avec Kafka (étape 5), par exemple avec une table d'envoi (*transactional outbox*).
- Les échanges avec PostgreSQL ne sont pas chiffrés, et l'utilisateur d'un service est propriétaire de ses tables. À reprendre dans le plan de remédiation.
- Aucune sauvegarde n'est en place.
