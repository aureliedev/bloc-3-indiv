# Audit de sécurité, tests de charge et plan de remédiation

Audit de l'application de troc de La Petite Maison de l'Épouvante, dans son déploiement Kubernetes (Minikube) : front Next.js, microservices `annonces` et `notifications`, Keycloak, PostgreSQL, Kafka et pile de supervision.

## Méthode

| Moyen | Ce qui est vérifié |
|---|---|
| Revue du code et de la configuration | Authentification, contrôle d'accès, validation des entrées, gestion des erreurs, secrets, manifestes Kubernetes. Grille : OWASP Top 10 (2025). |
| SonarQube (dans le pipeline) | Défauts et failles du code, porte qualité bloquante. |
| Trivy (dans le pipeline) | Dépendances, images, secrets oubliés et erreurs de configuration (Dockerfile, Kubernetes). |
| `npm audit` | Failles connues des dépendances npm. |
| Tests de charge JMeter | Résistance à un afflux de requêtes (disponibilité). Voir plus bas. |
| Essais manuels (`curl`) | En-têtes HTTP, cookies, refus des requêtes non authentifiées. |

Gravité : **haute** (exploitable facilement, impact fort), **moyenne**, **faible**, **info** (bonne pratique).

## Points forts constatés

- **Authentification déléguée à Keycloak**, avec code d'autorisation et PKCE. Le secret du client et les jetons restent côté serveur : le navigateur ne voit jamais un jeton.
- **Session dans un cookie chiffré** (A256GCM), `HttpOnly`, `Secure`, `SameSite=Lax`, d'une durée de 30 minutes. La déconnexion ferme aussi la session Keycloak.
- **Jetons vérifiés par chaque microservice** : signature RS256 uniquement, émetteur, audience `api-troc` (un jeton d'identité est refusé), expiration.
- **Contrôle d'accès côté serveur** : les rôles `membre` et `admin` sont vérifiés par les microservices, pas seulement par l'interface.
- **Entrées validées** par des schémas (zod), corps limité à 20 ko, requêtes SQL paramétrées (testé avec un titre contenant `'); DROP TABLE`).
- **Erreurs sans détail technique** pour le client, détail dans les journaux avec l'identifiant de requête.
- **Keycloak** : protection contre la force brute, mots de passe de 12 caractères minimum, console d'administration non exposée.
- **Kubernetes** : réseau fermé par défaut (NetworkPolicies), seuls le front, les pages de connexion et Grafana sont exposés, conteneurs non root en lecture seule sans privilèges (*Pod Security Standards* niveau *restricted*), HTTPS de bout en bout à l'entrée.
- **Chaîne de livraison** : actions GitHub épinglées par empreinte, images analysées par Trivy, porte qualité SonarQube, images publiées seulement si tout est vert.
- **Traçabilité** : journaux de tous les services (dont les échecs de connexion Keycloak) conservés 90 jours dans Loki et sur le serveur syslog.

## Constats

| N° | Gravité | Constat | Risque | État |
|---|---|---|---|---|
| S1 | Moyenne | Pas d'en-tête HSTS. | À la première visite en HTTP, un attaquant sur le réseau peut intercepter la redirection vers HTTPS (*SSL stripping*). | **Corrigé** |
| S2 | Moyenne | Aucune limite de débit à l'entrée du site. | Un seul client peut saturer le site (déni de service), ou aspirer les données. | **Corrigé** (par adresse IP) |
| S3 | Moyenne | La liste des annonces n'a pas de limite. | Le test de stress a montré que la page grossissait à chaque annonce (325 ko pour 436 annonces) et saturait le front : déni de service possible simplement en publiant beaucoup. | **Corrigé** |
| S4 | Moyenne | Sous forte charge, les sondes de santé redémarraient les pods surchargés. | Panne en cascade : chaque redémarrage enlève de la capacité. | **Corrigé** |
| S5 | Moyenne | Pas de limite de publications par membre. | Un compte (ou un compte volé) peut inonder le site d'annonces et de notifications. | Planifié |
| S6 | Moyenne | Grafana a un seul compte administrateur local, sans authentification forte. | Mot de passe partagé, pas de traçabilité par personne. | Planifié |
| S7 | Moyenne | Les secrets Kubernetes sont seulement encodés (base64) dans etcd, et sans rotation. | Une sauvegarde ou un accès à etcd révèle tous les secrets. | Planifié |
| S8 | Faible | La politique de contenu (CSP) autorise les scripts *inline* (`'unsafe-inline'`). | Une faille XSS ne serait pas bloquée par la CSP. Atténué : React échappe tout ce qu'il affiche. | Planifié |
| S9 | Faible | Pas de double authentification pour les administrateurs. | Un mot de passe administrateur volé suffit pour masquer des annonces. | Planifié |
| S10 | Faible | Trafic interne non chiffré (PostgreSQL, Kafka, appels entre services). | Lisible par un pod compromis du même nœud. Atténué par les NetworkPolicies. | Planifié |
| S11 | Faible | Images tierces épinglées par version mais pas par empreinte (`postgres:17`, `apache/kafka:4.3.2`…). | Une image remplacée sur le registre serait déployée sans contrôle. | Planifié |
| S12 | Faible | Fluent Bit tourne en root (lecture des journaux du nœud). | Un Fluent Bit compromis aurait plus de droits. Atténué : aucune capacité, système de fichiers en lecture seule. | Accepté |
| S13 | Info | Failles de `tar`, dépendance de construction de `@confluentinc/kafka-javascript`. | Exploitable seulement en installant une archive piégée ; `tar` ne sert pas à l'exécution. | Accepté jusqu'au 01/03/2027 (`.trivyignore.yaml`) |
| S14 | Info | Comptes de démonstration avec un mot de passe commun (`DEMO_PASSWORD`). | Acceptable en démonstration seulement. | À supprimer en production |

## Corrections réalisées

**S1 — HSTS.** Un *middleware* Traefik ajoute `Strict-Transport-Security: max-age=31536000; includeSubDomains` à toutes les réponses du site, de Keycloak et de Grafana ([k8s/entree.yaml](../k8s/entree.yaml)). Vérification : `curl -skI https://epouvante.localhost/ | grep -i strict`.

**S2 — Limite de débit.** Un second *middleware* Traefik limite chaque adresse IP à 100 requêtes par seconde en moyenne (pointes à 200), et 20 par seconde pour Grafana. Limite : en local, Minikube fait passer tous les clients par la même adresse, la limite est donc globale ; en production, derrière un répartiteur de charge, il faudrait lire l'adresse réelle du client (`X-Forwarded-For` des seuls proxys de confiance).

**S3 — Liste bornée.** Le microservice `annonces` renvoie au plus les 50 annonces les plus récentes (`LIMIT`, servi par l'index existant). La page d'accueil passe de 325 ko à 51 ko. Un test du contrat des dépôts vérifie la limite en mémoire et sur PostgreSQL.

**S4 — Sondes de santé.** La sonde de vie (*liveness*) du front, des microservices et de Keycloak tolère maintenant une minute sans réponse avant de redémarrer le pod. Celle de Keycloak gardait le délai par défaut d'une seconde : sous forte charge, Keycloak était tué alors qu'il fonctionnait, et son redémarrage ralentissait tout le site. La sonde de disponibilité (*readiness*) reste rapide : un pod surchargé est retiré de la répartition, mais pas tué.

Résultat mesuré : voir les tests de charge ci-dessous.

## Tests de charge

Plan JMeter [outils/charge.jmx](../outils/charge.jmx), lancé par `outils/charge.sh` sur Minikube, par l'entrée HTTPS comme un navigateur :
- des **visiteurs** consultent la liste des annonces, avec ou sans filtre ;
- des **membres** se connectent par Keycloak, puis lisent leurs notifications et la liste.

Chaque réponse est vérifiée par son contenu (une page d'erreur renvoyée avec le code 200 compte comme une erreur). Objectifs : 1 % d'erreurs et 1 s au 95e centile au plus.

| Test | Avant corrections | Après corrections |
|---|---|---|
| Nominal : 30 visiteurs et 10 membres, 5 min | 0 % d'erreur, 95e centile 468 ms, connexion jusqu'à 6 s | **0 % d'erreur, 95e centile 163 ms**, connexion 1,1 s au plus |
| Stress : 150 visiteurs et 30 membres, 5 min | Panne en cascade : pods redémarrés par leurs sondes, 95e centile 21 s | Plus de redémarrage en cascade, mais la machine sature toujours |

- Ces mesures ont été faites quand le scénario des membres comprenait aussi la publication d'une annonce (retirée ensuite pour simplifier le plan).
- **Capacité observée : environ 14 pages par seconde**, soit une quarantaine d'utilisateurs actifs. Le front est le goulet d'étranglement (il construit chaque page sur le serveur) ; les microservices restent peu chargés.
- **Limite de la mesure :** le cluster, JMeter et d'autres programmes partageaient le même portable (Mac M1). Au-delà du palier nominal, les résultats variaient fortement d'un essai à l'autre : ce sont des ordres de grandeur.
- **Pistes :** mettre en cache quelques secondes la liste publique (identique pour tous les visiteurs) ; régler la limite de débit sur la capacité mesurée, pour répondre 429 tout de suite plutôt que de faire attendre tout le monde ; plusieurs nœuds ; lancer JMeter depuis une autre machine.

## Plan de remédiation

Priorités : **P1** avant une mise en production, **P2** dans les trois mois, **P3** amélioration continue.

| N° | Priorité | Action | Effort |
|---|---|---|---|
| S5 | P1 | Limiter les publications par membre (par exemple 10 par heure) dans le microservice `annonces`, avec un compteur partagé (table PostgreSQL ou Redis) pour que la limite tienne avec plusieurs réplicas. Réponse 429 et message clair dans le formulaire. | 1 jour |
| S7 | P1 | Chiffrer les secrets dans etcd (`EncryptionConfiguration`) ou les gérer hors du cluster (Sealed Secrets, Vault, ou le coffre du fournisseur cloud). Rotation régulière des mots de passe des bases et du secret de session. | 2 jours |
| S6 | P1 | Connexion à Grafana par Keycloak (OIDC), avec un rôle « lecteur » par défaut ; désactiver la connexion par mot de passe local. | 0,5 jour |
| S14 | P1 | Supprimer les comptes de démonstration du realm de production. | 0,5 jour |
| S9 | P2 | Imposer la double authentification (OTP) au rôle `admin` dans Keycloak. | 0,5 jour |
| S8 | P2 | CSP avec *nonce* généré à chaque requête (pris en charge par Next.js). Contrepartie : les pages ne peuvent plus être pré-rendues, à mesurer avec les tests de charge. | 1 jour |
| S11 | P2 | Épingler toutes les images par empreinte (`@sha256:…`) et confier les mises à jour à Renovate ou Dependabot. | 0,5 jour |
| S10 | P3 | Chiffrer le trafic interne : TLS pour PostgreSQL et Kafka (avec authentification SASL), ou un *service mesh* avec mTLS. | 3 jours |
| S12 | P3 | Lire les journaux par l'API de Kubernetes plutôt que par les fichiers du nœud, pour que Fluent Bit tourne sans root. | 1 jour |
| — | P2 | Alerte Prometheus sur un pic d'échecs de connexion (attaque par force brute ou par liste de mots de passe), en plus du blocage de Keycloak. | 0,5 jour |
| — | P3 | Test d'intrusion dynamique régulier (OWASP ZAP) dans le pipeline, sur l'application déployée dans Minikube. | 1 jour |
