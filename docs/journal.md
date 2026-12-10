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

## Étape 3 : front

### Choix

| Choix | Raison |
|---|---|
| Les microservices sont appelés par le serveur Next.js, jamais par le navigateur | L'identité n'est pas manipulée dans le navigateur, et il n'y a pas de CORS à ouvrir. |
| Saisie contrôlée par le front et par le microservice | Le front affiche des messages clairs ; le microservice fait autorité, car on peut l'appeler sans passer par le front. |
| Pas de cache des annonces côté front | Plusieurs réplicas afficheront toujours la même liste. À réévaluer selon les tests de charge. |
| Image Docker « standalone » | Elle ne contient que les fichiers nécessaires à l'exécution, sans droits root. |
| Police Atkinson Hyperlegible pour le texte | Conçue pour la basse vision. La police décorative est réservée au nom du site et au titre de page. |
| Jaune et noir | Référence aux couvertures des *gialli*, et contraste élevé. |

### Accessibilité (RGAA)

- Langue déclarée, lien d'évitement, titre propre à chaque page, focus visible, navigation au clavier.
- Erreurs de formulaire reliées à leur champ, focus placé sur le premier champ en erreur, saisie conservée.
- Messages de confirmation annoncés aux lecteurs d'écran.
- Aucune information donnée par la couleur seule ; pages utilisables sur 320 pixels de large.
- Contrôle automatique par axe dans les tests. **Ce n'est pas un audit RGAA** : axe ne détecte qu'une partie des défauts. Il reste à faire un contrôle manuel, notamment avec un lecteur d'écran.

### Tests

- 5 tests unitaires sur la saisie d'une annonce.
- 10 tests de bout en bout avec Playwright (7 parcours et 3 tests d'accessibilité), joués sur les vraies images Docker dans une pile séparée, supprimée à la fin avec ses données.
- Le parcours de panne arrête le service `annonces` : la saisie est conservée, les autres pages fonctionnent, et le bouton « Réessayer » rétablit la liste.

### Difficultés

- Next.js 16 avec *Cache Components* impose de charger à part, derrière `Suspense`, tout ce qui dépend de la session ou de l'URL.
- React vide un formulaire après son envoi, même en cas d'erreur : les valeurs saisies sont renvoyées par le serveur et réaffichées.
- Les tests ont révélé que le titre de la page disparaissait brièvement après une publication, à cause d'un réaffichage complet inutile. Il a été supprimé.

### Limites

- La connexion est fictive : il suffit de choisir un compte, ou de modifier le cookie (étape 4).
- Les notifications affichées dans les tests sont insérées directement en base, en attendant Kafka (étape 5).
- L'auteur d'une annonce est affiché par son identifiant. Avec Keycloak, ce sera un identifiant technique : il faudra enregistrer un pseudonyme.
- La politique de sécurité du contenu (CSP) autorise les scripts intégrés à la page, dont Next.js a besoin pour les pages prérendues. À reprendre dans le plan de remédiation.
- Une annonce masquée ne peut pas être rétablie depuis l'interface.

## Étape 4 : Keycloak

### Choix

| Choix | Raison |
|---|---|
| Deux rôles, `membre` et `admin` | Ils couvrent toutes les actions du prototype. `admin` inclut `membre`. |
| Connexion par code d'autorisation avec PKCE | Le mot de passe n'est saisi que sur Keycloak : le site ne le voit jamais. |
| Jetons dans un cookie chiffré et `HttpOnly` | Le JavaScript de la page ne peut pas les lire, même en cas de faille XSS. Aucun stockage de session à partager entre réplicas. |
| Jetons de 5 minutes, renouvelés par le serveur Next.js | Un jeton volé sert peu de temps, et la personne reste connectée. |
| Chaque microservice vérifie lui-même le jeton | Signature, émetteur, destinataire, expiration et rôle. Masquer un bouton dans le front ne protège rien. |
| Vérification locale avec les clés publiques de Keycloak | Pas d'appel à Keycloak à chaque requête : il n'est pas un goulot d'étranglement. |
| Comptes sans nom ni prénom | Seuls un pseudonyme et une adresse e-mail sont demandés (minimisation des données, RGPD). |
| Pseudonyme copié dans l'annonce | Keycloak fournit un identifiant technique illisible. |

### Réglages de sécurité

- Mots de passe de 12 caractères au minimum, différents du pseudonyme et de l'e-mail ; blocage temporaire après 10 échecs.
- Une seule adresse de retour autorisée ; obtention directe d'un jeton par mot de passe désactivée.
- Secrets dans `Back/.env`, ignoré par Git. Le fichier du realm ne contient que des variables.
- La déconnexion ferme aussi la session Keycloak.

### Tests

- Back : 58 tests, 95,6 % de lignes couvertes. Les jetons expirés, falsifiés, sans signature, d'un autre émetteur ou destinés à une autre application sont refusés.
- Front : 16 tests dans un navigateur avec un vrai Keycloak, dont 6 sur la connexion (création de compte, déconnexion, cookie modifié, session prolongée…).
- Vérifié avec de vrais jetons : 401 sans jeton valide, 403 pour un membre qui tente de masquer une annonce.

### Difficultés

- Dans Docker, le navigateur et les services joignent Keycloak par deux adresses différentes, alors que le jeton n'en contient qu'une. L'adresse publique est fixée (`KC_HOSTNAME`) et sert d'émetteur ; l'adresse interne sert aux appels entre conteneurs.
- Une page Next.js ne peut pas modifier les cookies pendant son affichage : le renouvellement des jetons se fait avant, dans `proxy.ts`.
- Next.js exécutait les routes de connexion à la construction de l'image, sans les secrets. Elles attendent désormais une vraie requête.
- Le port 8080 était occupé par un conteneur d'un autre projet, qui a été arrêté.

### Limites

- Keycloak tourne en mode développement et en HTTP. Le mode production et HTTPS viendront avec Minikube (étape 7).
- Les adresses e-mail ne sont pas vérifiées et le mot de passe oublié n'est pas géré, faute de serveur d'envoi d'e-mails.
- Un rôle retiré reste actif jusqu'à la fin du jeton, soit 5 minutes au plus.
- Si Keycloak est arrêté, on ne peut plus se connecter. Les annonces restent consultables et les sessions ouvertes fonctionnent jusqu'à la fin du jeton.
- Pas de double authentification, même pour les admins. À reprendre dans le plan de remédiation.
- La page de connexion garde l'apparence par défaut de Keycloak.
- Les annonces créées avant cette étape restent affichées, mais ne sont rattachées à aucun compte Keycloak.

## Étape 5 : Kafka

### Choix

| Choix | Raison |
|---|---|
| Un message Kafka plutôt qu'un appel direct entre services | Publier une annonce ne dépend pas du service `notifications`, qui peut être arrêté ou lent. |
| Annonce et événement enregistrés dans la même transaction (*transactional outbox*) | Sans cela, un arrêt entre l'enregistrement et l'envoi ferait perdre la notification. |
| Livraison « au moins une fois », avec une contrainte d'unicité en base | Un message reçu deux fois ne crée pas de doublon. |
| Sujet à 3 partitions | Jusqu'à 3 réplicas de `notifications` pourront se partager le travail. |
| Services démarrés sans attendre Kafka | Une panne de Kafka ne bloque pas le site : les services réessaient jusqu'à son retour. |
| Message invalide journalisé puis ignoré | Un seul message défectueux ne bloque pas les suivants. |
| Client `@confluentinc/kafka-javascript` | Il est maintenu. Le client le plus connu, `kafkajs`, n'a pas eu de nouvelle version depuis 2023. |
| Kafka sans ZooKeeper (mode KRaft) | Kafka 4 n'utilise plus ZooKeeper : un conteneur de moins. |

### Tests

- Back : 67 tests, 95,75 % de lignes couvertes, dont des tests sur un vrai Kafka jetable.
- Front : 17 tests dans un navigateur. Les notifications ne sont plus insérées à la main : elles passent par Kafka.
- Vérifié : la personne intéressée est notifiée, mais ni l'auteur ni une personne intéressée par une autre catégorie.
- Vérifié : une annonce publiée pendant un arrêt de Kafka est bien notifiée à son retour.

### Difficultés

- Kafka indique lui-même à ses clients l'adresse à utiliser. Il en faut donc deux : `kafka:9092` entre conteneurs, et `127.0.0.1:9094` pour un service lancé hors de Docker.
- L'installation du client Kafka utilise `tar`, qui a une vulnérabilité de gravité haute. La version corrigée est incompatible avec l'outil d'installation. `tar` ne sert pas à l'exécution : il est supprimé de l'image Docker.

### Limites

- `npm audit` signale toujours la vulnérabilité de `tar`, présente sur les postes de développement. À suivre dans le plan de remédiation.
- Un seul nœud Kafka, sans réplication : si son disque est perdu, les messages non lus le sont aussi.
- Échanges avec Kafka ni chiffrés ni authentifiés. À reprendre dans le plan de remédiation.
- Il faut recharger la page Notifications pour voir les nouvelles. Il n'y a pas d'envoi d'e-mail.
- Une notification reste affichée même si l'annonce est ensuite masquée.
- Les annonces publiées avant cette étape ne donnent lieu à aucune notification.

## Étape 6 : CI/CD

### Choix

| Choix | Raison |
|---|---|
| Pipeline exécuté sur les serveurs de GitHub | Le dépôt est public : avec un runner sur le poste, une pull request malveillante pourrait y exécuter du code. |
| SonarQube jetable dans le pipeline, permanent sur le poste | Le pipeline ne dépend d'aucune machine. L'historique des analyses est conservé sur le poste, dans PostgreSQL. |
| Seuil de qualité sur l'ensemble du code | Le seuil par défaut ne juge que le nouveau code. Dans un SonarQube vierge, il ne vérifierait rien. |
| Mêmes scripts sur le poste et dans le pipeline | Une erreur du pipeline peut être reproduite sans faire de push. |
| Images testées, analysées, puis publiées sans être reconstruites | Ce qui est publié est exactement ce qui a été testé. |
| Trivy bloque les vulnérabilités hautes et critiques qui ont un correctif | Bloquer sans correctif disponible arrêterait le projet sans action possible. |
| Exceptions écrites, justifiées et limitées dans le temps | Une vulnérabilité acceptée n'est pas oubliée. |
| Actions GitHub et Trivy désignés par leur empreinte | Une version peut être remplacée par une version piégée, pas une empreinte. |
| Droits minimaux | Seule la publication peut écrire dans le registre d'images. Aucun mot de passe n'est enregistré dans GitHub. |

### Résultats

- SonarQube : notes A en sécurité, fiabilité et maintenabilité, 94,7 % de couverture, aucune duplication.
- Trivy : 26 alertes hautes par image avant correction, aucune après. Les correctifs d'Alpine sont appliqués et `npm`, inutile à l'exécution, est retiré des images.
- Gitleaks : aucun secret dans l'historique Git (contrôle ponctuel, hors pipeline).
- Vérifié : Trivy bloque une image vulnérable et un faux secret ; SonarQube a bloqué la première analyse.

### Difficultés

- La première analyse SonarQube a échoué sur la fiabilité : deux tris sans règle explicite et deux boutons sans type. Le code a été corrigé.
- SonarQube signalait trois fichiers « sans test », alors qu'ils appellent des tests partagés. Cette règle est désactivée pour eux.
- Un test de panne attendait 5 secondes, comme le front avant d'afficher l'erreur : il échouait parfois. Son délai a été doublé.
- Le premier pipeline a échoué sur les deux tests de panne : ils utilisaient une option de Docker Compose absente de la version des serveurs de GitHub (2.38.2, contre 5.8.1 sur le poste). L'échec a été reproduit avec cette version, puis corrigé avec une commande commune aux deux.

### Limites

- Sur le front, la couverture ne porte que sur la validation des annonces. Les pages et la connexion sont testées dans un navigateur, sans mesure ; elles sont exclues du calcul.
- Le SonarQube du pipeline est supprimé après chaque analyse : pour consulter le détail d'une erreur, il faut relancer l'analyse sur le poste.
- Les images ne fonctionnent que sur processeur ARM, comme le Mac et son Minikube.
- Les images de PostgreSQL, Keycloak et Kafka ne sont pas analysées. À faire pendant l'audit (étape 9).
- 21 vulnérabilités de `tar` sont acceptées jusqu'au 1er mars 2027 (voir l'étape 5). Trois d'entre elles ont été découvertes par l'analyse du lundi 7 décembre 2026, sans aucune modification du code : le pipeline est passé au rouge, et elles ont été examinées puis acceptées pour la même raison.
- Le déploiement automatique n'existe pas encore : il viendra avec Minikube (étape 7).

## Étape 7 : Minikube

### Choix

| Choix | Raison |
|---|---|
| Un cluster Minikube propre au projet | Les autres clusters du poste ne sont pas touchés. |
| Images publiées par le pipeline, désignées par leur commit | Ce qui est déployé a été testé, et on peut revenir à une version précédente. |
| Traefik comme entrée HTTPS | `ingress-nginx`, le plus connu, n'est plus maintenu depuis mars 2026. |
| cert-manager avec une autorité locale | Les certificats sont créés et renouvelés seuls. En production, il suffirait de changer d'émetteur (Let's Encrypt). |
| Seuls le site et les pages de connexion sont exposés | Les microservices, `/metrics`, la base, Kafka et la console Keycloak restent internes. |
| Règles réseau : tout est refusé, sauf le nécessaire | Un front compromis n'atteint ni la base ni Kafka. |
| Conteneurs sans root, sans droits particuliers | Le namespace refuse les autres (niveau *restricted*). |
| Deux réplicas au minimum par service applicatif | Une mise à jour ou l'arrêt d'un pod ne coupe pas le site. |
| 3 réplicas au plus pour `notifications` | Le sujet Kafka a 3 partitions : un quatrième ne recevrait rien. |
| Déploiement de vérification dans le pipeline | Le pipeline installe les images dans un cluster neuf, puis rejoue les parcours. |

Les mesures sont dans la [synthèse d'expérimentation](experimentation-kubernetes.md).

### Difficultés

- Kubernetes ajoute à chaque conteneur des variables portant le nom des services. Avec un service nommé `kafka`, Kafka prendrait `KAFKA_PORT` pour un réglage : cet ajout est désactivé.
- Minikube changeait le cluster par défaut de `kubectl` au redémarrage : le script le rétablit.
- Plusieurs ports du poste étaient utilisés par d'autres projets. Le front est passé sur 3200, Keycloak sur 8090, PostgreSQL sur 5440 et SonarQube sur 9020.

### Limites

- Un seul nœud, et un seul réplica de PostgreSQL, Kafka et Keycloak : leur arrêt coupe une partie du service.
- Pas de sauvegarde de la base. À prévoir dans le plan de remédiation.
- HTTPS s'arrête à Traefik : les échanges internes ne sont pas chiffrés.
- Les secrets Kubernetes viennent de `Back/.env` et ne sont pas chiffrés dans le cluster.
- L'en-tête HSTS n'est pas activé : avec une autorité locale, il pourrait bloquer l'accès au site.
- Le déploiement sur le poste est lancé à la main : GitHub ne peut pas joindre le Mac.
- Au premier démarrage, les microservices redémarrent quelques fois en attendant la base.

## Étape 8 : supervision

### Choix

| Choix | Raison |
|---|---|
| Prometheus, Grafana et rsyslog, plus Loki | Les trois premiers sont imposés. Loki permet de lire les journaux dans Grafana, à côté des courbes. |
| Une collecte des journaux (Fluent Bit), deux destinations | rsyslog pour l'archive et l'audit, Loki pour la consultation. Promtail, souvent utilisé avec Loki, n'est plus maintenu. |
| 90 jours d'historique partout | Demande du projet. Prometheus est aussi limité à 4 Go pour ne jamais remplir le disque. |
| Mesures métier ajoutées au code | Annonces publiées, notifications créées, événements en attente, délai de notification : les mesures techniques ne disent pas si le service rend service. |
| Événements en attente lus en base | Tous les réplicas donnent la même valeur, et elle survit à leur redémarrage. |
| Alertes dans Prometheus, testées par `promtool` | Elles sont versionnées et vérifiées par le pipeline, comme le code. |
| Tableaux de bord décrits par fichier | Ils sont recréés à l'identique ; une modification faite dans Grafana n'est pas conservée. |
| Seul Grafana est exposé, avec mot de passe | Prometheus, Loki et rsyslog restent internes, protégés par des règles réseau. |

### Tests

- Back : 71 tests, 96,2 % de lignes couvertes, dont les nouvelles mesures.
- Règles d'alerte : 5 scénarios testés par `promtool`, dans le pipeline.
- Panne réelle d'`annonces` : alerte déclenchée en 80 secondes.
- Panne réelle de Kafka : alerte « événements bloqués » au bout de 6 min 43 s (seuil de 5 minutes, puis 1 minute de confirmation). Elle disparaît 23 s après le retour de Kafka.
- Le déploiement de vérification du pipeline contrôle que toutes les cibles répondent et que les journaux arrivent sur le serveur syslog.

### Difficultés

- L'image officielle de rsyslog n'existe que pour processeur Intel : une petite image est construite et analysée par le pipeline.
- Fluent Bit ajoute un marqueur invisible (BOM) en tête de chaque message syslog : rsyslog le retire.
- Dans Grafana 13, un réglage vide dans un panneau empêchait l'affichage de tout le tableau de bord.
- Le dossier de configuration a été renommé `Monitoring/` en cours d'étape : les chemins ont été mis à jour.
- Le Grafana d'un autre projet utilise le port 3100 : la pile de tests est passée sur 3110.
- Avec Minikube (5 Go), la pile Docker et la pile de tests en même temps, la mémoire manquait : 7 tests de connexion échouaient. Ils passent tous quand Minikube est arrêté.
- Après le push, la porte qualité SonarQube a bloqué le pipeline : deux jauges créées sans être réutilisées (règle S1848). Elles sont maintenant enregistrées explicitement dans le registre de mesures.
- Le déploiement de vérification échouait ensuite dans le pipeline : sur un cluster neuf, Kubernetes télécharge les images une par une, et Prometheus, Loki et syslog attendaient leur tour plus de 4 minutes, au-delà du délai de 5 minutes. Les téléchargements se font maintenant en parallèle et le délai passe à 10 minutes (déploiement complet en 5 min 20 sur un cluster neuf).
- Dans le pipeline, syslog redémarrait ensuite en boucle (« error writing pid file : Permission denied »), alors qu'il marchait sur Mac. Cause : l'hôte Ubuntu de GitHub protège `/usr/sbin/rsyslogd` par un profil AppArmor, qui s'appliquait aussi au rsyslog de l'image car Minikube tourne dans un conteneur privilégié. Le programme est déplacé dans `/usr/local/sbin`, que ce profil ne vise pas. Pour trouver la cause sans accès aux journaux, le script de déploiement affiche maintenant un diagnostic quand une ressource n'est pas prête.

### Limites

- Aucune alerte n'est envoyée par e-mail : elles ne sont visibles que dans Grafana.
- Fluent Bit tourne en root (sans aucun privilège), pour lire les journaux du nœud. Le namespace `observabilite` n'impose donc pas le niveau *restricted*.
- Les archives syslog ne sont ni signées ni protégées contre la modification.
- Pendant une panne de Kafka, le client Kafka écrit plusieurs lignes d'erreur par seconde : cela gonfle les journaux.
- Pas de mesures propres à PostgreSQL et à Kafka (connexions, retard de lecture) : il faudrait des exportateurs dédiés.
- Pas de traces distribuées (OpenTelemetry) : le `requeteId` permet seulement de suivre une requête dans un service.

## Étape 9 : tests de charge et audit de sécurité

### Choix

- **JMeter dans un conteneur**, construit par le script à partir de l'archive d'Apache vérifiée par son empreinte : rien à installer sur le poste. Pour une preuve de concept, deux fichiers seulement : le plan (`outils/charge.jmx`) et son script.
- **Tests par l'entrée publique en HTTPS**, comme un navigateur : la mesure couvre Traefik, le front, Keycloak, les microservices, PostgreSQL et Kafka. Tester les microservices seuls aurait caché le goulet d'étranglement (le front).
- **Connexion par le vrai parcours Keycloak**, sans ouvrir de raccourci (connexion directe par mot de passe sur l'API) qui aurait affaibli la sécurité pour les besoins du test.
- **Scénario volontairement simple** : visiteurs qui consultent la liste, membres connectés qui lisent leurs notifications. La publication, mesurée au début, a été retirée du plan : elle obligeait à recopier les champs cachés de Next.js.
- **Vérification du contenu de chaque réponse** : une page d'erreur renvoyée avec le code 200 compte comme une erreur.
- **Objectifs vérifiés par le script** : 1 % d'erreurs et 1 s au 95e centile au plus.
- **Audit** avec la grille OWASP Top 10, appuyé sur SonarQube, Trivy, `npm audit`, les essais `curl` et les tests de charge (la disponibilité fait partie de la sécurité).
- **Corrections à l'entrée du cluster** (HSTS, limite de débit) par des *middlewares* Traefik, pour couvrir d'un coup le site, Keycloak et Grafana.

### Tests

- Palier nominal (30 visiteurs et 10 membres, 5 min) : 0 % d'erreur, 95e centile 163 ms (468 ms avant les corrections), objectifs atteints.
- Test de stress (150 visiteurs et 30 membres) : a révélé la liste sans limite et les redémarrages en cascade ; au-delà d'environ 14 pages par seconde, la machine sature.
- Nouveau test du contrat des dépôts : la liste ne renvoie que les 50 annonces les plus récentes, en mémoire et sur PostgreSQL.
- HSTS vérifié avec `curl -skI https://epouvante.localhost/`.

### Difficultés

- JMeter n'a pas de fonction de tirage au sort sans greffon : remplacée par un petit script Groovy.
- La première vérification de la liste cherchait son titre, présent même quand les annonces ne se chargeaient pas : des erreurs passaient pour des succès. Elle cherche maintenant le filtre par catégorie, affiché seulement avec les annonces.
- Le mot de passe de démonstration a changé dans `Back/.env` pendant l'étape : Keycloak n'importe les comptes qu'au premier démarrage, il a fallu les mettre à jour dans le cluster (`kcadm.sh set-password`).
- Sous forte charge, Keycloak était tué par sa sonde de vie (délai par défaut de 1 s), ce qui provoquait une panne de plusieurs minutes.
- La machine exécutait à la fois le cluster, JMeter et d'autres programmes : au-delà du palier nominal, les résultats variaient fortement d'un essai à l'autre.

### Limites

- Les mesures viennent d'un portable : ce sont des ordres de grandeur, pas la capacité d'une production.
- La limite de débit est par adresse IP ; en local, tous les clients ont la même adresse.
- Les autres constats de l'audit (limite de publications par membre, secrets chiffrés, SSO pour Grafana, double authentification…) sont planifiés, pas réalisés : voir [audit-securite.md](audit-securite.md).
- Les tests de charge ne tournent pas dans le pipeline : trop longs, et les machines de GitHub n'ont pas des performances stables.
