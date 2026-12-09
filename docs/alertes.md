# Que faire quand une alerte se déclenche

Les alertes sont visibles dans Grafana, menu *Alerting > Alert rules*, et dans la case « Alertes en cours » du tableau *Vue d'ensemble*. Elles sont définies dans [Monitoring/prometheus/alertes.yml](../Monitoring/prometheus/alertes.yml).

Commandes à lancer depuis la racine du projet. `k` signifie `kubectl --context bloc-3-indiv`.

## ServiceInjoignable / AucunReplicaDisponible (critique)
Un microservice ou Keycloak ne répond plus.
1. `k get pods -n epouvante` : le pod redémarre-t-il en boucle (`CrashLoopBackOff`) ?
2. `k logs -n epouvante deploy/<service> --previous` : cause de l'arrêt.
3. Causes fréquentes : base de données arrêtée, mémoire dépassée (`OOMKilled`), mauvaise version déployée.
4. Revenir à la version précédente : `outils/minikube.sh deployer <commit précédent>`.

## TauxErreursEleve (critique)
Plus de 5 % des réponses sont des erreurs serveur.
1. Tableau *Services* : quelle route échoue ?
2. Tableau *Journaux* : filtrer sur le service, chercher `"level":50`. Le `requeteId` permet de suivre une requête.
3. Si l'erreur suit une mise en production : revenir à la version précédente.

## TempsReponseEleve (avertissement)
5 % des réponses prennent plus d'une seconde depuis 10 minutes.
1. Tableau *Kubernetes* : un pod est-il à 100 % de processeur ? Le nombre de réplicas est-il au maximum ?
2. Tableau *Services* : quelle route est lente ? Si c'est `GET /annonces`, la base grossit : voir la pagination (étape 9).

## EvenementsBloques (critique)
Des annonces attendent depuis plus de 5 minutes d'être envoyées à Kafka. Les notifications ne partent plus, mais aucune n'est perdue.
1. `k get pods -n epouvante kafka-0` : Kafka tourne-t-il ?
2. `k logs -n epouvante kafka-0 --tail=50`
3. Au retour de Kafka, les événements partent seuls ; l'alerte disparaît en moins d'une minute.

## CertificatBientotExpire (critique)
Le renouvellement automatique a échoué : il aurait dû avoir lieu 10 jours avant l'expiration.
1. `k describe certificate -n epouvante certificat-site` : message d'erreur.
2. `k logs -n cert-manager deploy/cert-manager --tail=50`

## RedemarragesRepetes (avertissement)
Un conteneur a redémarré plus de 3 fois en 15 minutes. Même démarche que *ServiceInjoignable*.

## CapaciteMaximale (avertissement)
Un service est au nombre maximal de réplicas depuis 15 minutes : la charge dépasse ce qui était prévu.
1. Vérifier que ce n'est pas une attaque : tableau *Kubernetes*, requêtes par code à l'entrée.
2. Sinon, augmenter `maxReplicas` dans `k8s/<service>.yaml`, ou ajouter un nœud.
