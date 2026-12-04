# Synthèse d'expérimentation : Kafka et cert-manager sur Kubernetes

**Question :** Kafka et cert-manager apportent-ils, sur Kubernetes, la continuité de service et la sécurité attendues pour l'espace de troc ?

**Réponse :** oui pour le prototype. Aucune notification n'a été perdue pendant une panne de Kafka, et les certificats se renouvellent sans coupure. Pour la production, Kafka doit passer à trois nœuds.

## Conditions

Essais du 4 décembre 2026, sur un Mac ARM : Minikube 1.39 (un nœud, 4 processeurs, 4 Go), Kubernetes 1.37, Kafka 4.3.2, cert-manager 1.21.3, Traefik 3.8. Chaque essai a été fait une fois. L'outil de mesure tournait sur la même machine que le cluster.

## Résultats

| Essai | Résultat |
|---|---|
| Arrêt de Kafka, publication d'une annonce, suppression des pods `annonces`, puis retour de Kafka | Publication acceptée. Kafka prêt en 7,9 s, notification visible 9,6 s après l'ordre de redémarrage |
| Renouvellement du certificat pendant 585 requêtes | Nouveau certificat servi, aucune requête en échec |
| Mise à jour des trois services pendant 1 475 requêtes | Terminée en 16 s, aucune requête en échec |
| Charge de 40 connexions simultanées pendant 2 minutes | Le front passe de 2 à 5 réplicas en 30 s environ. 80 requêtes/s, aucun échec, 95 % des réponses en moins de 1,2 s |
| Accès interdits (front vers la base ou Kafka, Traefik vers les microservices) | Tous bloqués |
| 14 parcours dans un navigateur, en HTTPS | Tous réussis |

## Ce que nous en retenons

**Kafka**
- Pour : la publication ne dépend plus des notifications. L'événement est gardé en base jusqu'à sa remise à Kafka.
- Contre : environ 360 Mo de mémoire, et un composant de plus à surveiller.
- Pour ce seul usage, une file dans PostgreSQL suffirait. Kafka se justifie si d'autres services doivent lire les mêmes événements.

**cert-manager**
- Pour : plus de renouvellement à la main, donc plus de panne due à un certificat expiré.
- Contre : avec une autorité locale, le navigateur affiche un avertissement.

**Montée en charge**
- Le front est le premier à saturer : il utilisait encore 5 fois le processeur réservé avec 5 réplicas, le maximum fixé.
- Sur un seul nœud, ajouter des réplicas ne crée pas de puissance. Les vraies limites seront mesurées avec JMeter (étape 9).

## Avant une mise en production

1. Trois nœuds Kafka avec réplication, chiffrement et authentification.
2. Un cluster de plusieurs nœuds, et une base PostgreSQL répliquée et sauvegardée.
3. Un nom de domaine et des certificats Let's Encrypt, puis HSTS.
4. Une alerte quand un certificat approche de sa fin ou quand les messages Kafka s'accumulent (étape 8).
