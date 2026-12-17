# Contribuer à Bulles Vault

> [English](CONTRIBUTING.md) | Français

Merci pour votre intérêt !

## Prérequis
- Cloner le dépôt et travailler sur une branche dédiée (`feat/...`, `fix/...`) — jamais directement sur `main`.
- Respecter les commits conventionnels (`type(scope): résumé`).

## Développement & validation
```bash
npm ci
npm run check        # biome lint + typecheck + tests + build
npm run format       # formatage Biome
```

## Test d'intégration S3 (MinIO local)
```bash
docker compose -f docker-compose.dev.yml up -d
VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio
docker compose -f docker-compose.dev.yml down
```
- Sans `VAULT_IT_S3_ENDPOINT`, le test d'intégration est ignoré (`skipped`).
- Endpoint local → `forcePathStyle` activé automatiquement (ou `S3_FORCE_PATH_STYLE=true`).

## Ajouter un adaptateur de base de données
1. Implémenter l'interface `DatabaseAdapter` (`exportDump`, `verifyDump`, `restoreDump`) dans `src/adapters/db/`.
2. Ajouter les tests unitaires associés dans `tests/`.
3. Documenter la variable d'environnement attendue dans `README.md`.

## Traductions de l'interface
- La CLI et la documentation sont bilingues (anglais principal, français secondaire).
- Les messages CLI vivent dans `src/i18n.ts` (les catalogues `en` et `fr` doivent rester synchronisés).
- La documentation anglaise est dans `docs/`, les miroirs français dans `docs/fr/` ; maintenir les deux ensemble.
