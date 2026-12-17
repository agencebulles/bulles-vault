# Bulles Vault — Configuration agent

BUILD_CMD=npm run build
TEST_CMD=npm test
CHECK_CMD=npm run check
CLI_CMD=node dist/cli.js

## Démarrage rapide

```bash
npm install
npm run check
node dist/cli.js --help
```

## Documentation — charger à la demande

| Sujet | Fichier |
| --- | --- |
| Guide utilisateur complet | `USER GUIDE.md` (EN) · `USER GUIDE.fr.md` (FR) |
| Cadrage, périmètre | `docs/CADRAGE.md` |
| Stack, architecture, décisions | `docs/BLUEPRINT.md` |
| Flux, modules, adaptateurs | `docs/ARCHITECTURE.md` |
| Arborescence S3/R2, rétention GFS | `docs/R2_STORAGE.md` |
| Contrat de sauvegarde | `docs/STANDARD_SAUVEGARDE.md` |
| Sécurité, chiffrement, menace | `docs/SECURITY.md` · `docs/THREAT_MODEL.md` |
| Procédures et journal de restauration | `docs/RUNBOOK.md` |
| Spécifications CLI | `docs/specs/README.md` |
| Feuille de route | `docs/ROADMAP.md` |

## Agents autorisés

- `lead-dev` : cadrage, code, tests, documentation
- `ops-quality` : validation, Git, CI/CD, release npm/GitHub
- `integrations` : Turso, S3/R2, PostgreSQL, MySQL

## Skills à charger selon la tâche

| Tâche | Skill |
| --- | --- |
| Développement | `pwa-developpement` |
| Validation / tests | `pwa-validation` |
| Git / release | `shared-git-conventions` |
| Indexation code | `shared-graft` |

## Jalons humains

- toute restauration appliquée sur une base distante (`--apply --confirm-host`) ;
- toute rotation de clé `VAULT_ENCRYPTION_KEY` ou suppression d'archive ;
- merge `main`, tag `v*`, release GitHub / publication `npm`.

Format : `⛔ STOP — validation humaine requise : <action> / <raison>`.

## Structure

```text
src/core/      chiffrement AES-256-GCM, rotation GFS, config Zod, tar.gz
src/adapters/  adaptateurs DB (turso, sqlite, postgres, mysql) et stockage (s3)
src/cli/       menu interactif (↑/↓) et sous-commandes CI
tests/         tests unitaires & intégration Vitest
docs/          architecture, sécurité, specs, runbook, roadmap
```
