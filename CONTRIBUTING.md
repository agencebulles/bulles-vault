# Contribuer à Bulles Vault

Merci pour votre intérêt !

## Prérequis
- Cloner le dépôt et travailler sur une branche dédiée (`feat/...`, `fix/...`) — jamais directement sur `main`.
- Respecter les commits conventionnels (`type(scope): résumé`).

## Ajouter un adaptateur de base de données
1. Implémenter l'interface `DatabaseAdapter` (`exportDump`, `verifyDump`, `restoreDump`) dans `src/adapters/db/`.
2. Ajouter les tests unitaires associés dans `tests/`.
3. Documenter la variable d'environnement attendue dans `README.md`.
