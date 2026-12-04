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
