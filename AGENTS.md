# Bulles Vault — Configuration

PORT=5180
DEV_CMD=docker compose -f docker-compose.dev.yml up
PREVIEW_CMD=docker compose -f docker-compose.preview.yml up --build
HEALTH_CHECK=curl -sk -o /dev/null -w "%{http_code}" https://vault.test/api/health
KILL_CMD=lsof -ti :5180 | xargs kill -9 2>/dev/null; echo "Port 5180 freed"

## Démarrage rapide

```bash
# Domaine local : https://vault.test (+ vault.local, vault.localhost)
docker compose -f docker-compose.dev.yml up
pgrep -f caddy >/dev/null || caddy run --config ~/.config/caddy/Caddyfile &
curl -sk https://vault.test/api/health
```

Base locale : `file:bulles-vault.local.db` (direct, gitignoré). Aucun démon Turso en local.
Accès de test : `docs/credentials.md` (local uniquement, jamais commité).

## Documentation — charger à la demande

| Sujet | Fichier |
| --- | --- |
| Cadrage, périmètre | `docs/CADRAGE.md` |
| Stack, architecture, décisions | `docs/BLUEPRINT.md` |
| Flux, API, composants | `docs/ARCHITECTURE.md` |
| Arborescence R2, manifestes, rétention | `docs/R2_STORAGE.md` |
| Schéma de données | `docs/DATABASE.md` |
| Contrat d'intégration des projets | `docs/STANDARD_SAUVEGARDE.md` |
| Sécurité, secrets, jetons | `docs/SECURITY.md` · `docs/THREAT_MODEL.md` |
| Procédures et incidents | `docs/RUNBOOK.md` |
| Registre des applications | `docs/PROJECTS.md` |
| Feuille de route | `docs/ROADMAP.md` |

## Agents autorisés

- `lead-dev` : cadrage, code, tests, documentation
- `ops-quality` : validation, Git, déploiement, RUNBOOK
- `integrations` : Turso, R2, Coolify, GitHub, emails, webhooks

## Skills à charger selon la tâche

| Tâche | Skill |
| --- | --- |
| Cadrage / refonte | `pwa-cadrage` |
| Développement | `pwa-developpement` |
| Design UI | `design-pwa-system` |
| Validation / tests | `pwa-validation` |
| Déploiement, R2, restore | `pwa-deploiement` |
| API REST | `api-best-practices` |
| Git / release | `shared-git-conventions` |
| Indexation code | `shared-graft` |

## Jalons humains

- fin de cadrage (phase 0) et de stack (phase 2) ;
- schéma de données (phase 4) ;
- toute restauration, rotation de clé, suppression d'artefact ;
- déploiement staging/prod, merge `main`, tag, release.

Format : `⛔ STOP — validation humaine requise : <action> / <raison>`.

## Scripts (cible)

| Script | Rôle |
| --- | --- |
| `scripts/backup.ts` | sauvegarde d'un environnement (DB + config + source + inventaire médias) |
| `scripts/restore.ts` | restauration bleu/vert + rollback |
| `scripts/verify.ts` | vérification checksum + restauration éphémère |
| `scripts/restore-kit.sh` | génère le kit hors ligne (binaire + runbook + manifestes) |

## Structure (cible)

```
docs/        cadrage, blueprint, runbook, specs
infra/       templates R2, Cloudflare, docker-compose
scripts/     CLI sauvegarde / restauration / vérification
src/         SvelteKit (adapter-node) — console Vault
tests/       unitaires + intégration (adaptateurs)
```
