# ROADMAP — Bulles Vault (Open Source)

> [English](../ROADMAP.md) | Français

> Mise à jour à chaque livraison. Ultra-léger : listes à puces.

## Phase 0–2 — Cadrage, choix de stack & specs Open Source
- [x] Cadrage initial & modèle de menace (`docs/fr/CADRAGE.md`, `docs/fr/THREAT_MODEL.md`)
- [x] Socle validé sur `agencebulles-website` (`backup-r2.ts`, `backup-site-r2.ts`, `restore-oneclick.ts`, `backup-cli.ts`)
- [x] Specs CLI universel, chiffrement/GFS et restauration (`docs/specs/SPEC-001..003`)
- [x] **Arbitrage stack finale** : **TypeScript (`tsup` / `npm`)** — binaire CLI `npx bulles-vault` (décision du 16/12/2026)

## Phase 3 — Noyau & Adaptateurs (MVP v0.2.0)
- [x] Extraire le cœur générique depuis `agencebulles-website` : `core/crypto`, `core/rotation`, `core/archive`, `core/config` (`vault.config.json`)
- [x] Implémenter `adapters/storage/s3` (Cloudflare R2, AWS S3, Backblaze B2, MinIO)
- [x] Implémenter `adapters/db/` : `turso`, `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql` (`mysqldump`)
- [x] Commande `vault init` (génération `vault.config.json` + clé 256 bits + workflow GitHub Actions)

## Phase 4 — CLI interactif & Restauration 1-clic
- [x] Menu terminal interactif (`↑`/`↓` + `Entrée`) : backup complet/DB/fichiers, lister, restaurer, supprimer, simuler (`--skip-upload`)
- [x] Mode CI non-interactif (`vault backup --ci`, `vault restore`, `vault list`, `vault verify`, `vault prune`)
- [x] Vérification d'intégrité systématique + journal d'audit JSONL (`<out-dir>/audit.jsonl`)

## Phase 5 — Qualité, Open Source & Publication GitHub
- [x] Tests unitaires & intégration (crypto stream/buffer, rotation GFS, config, mocks S3, adaptateur SQLite, archive/tar, doctor, CLI)
- [x] Test d'intégration S3 réel MinIO exécutable en local et en CI (`docker-compose.dev.yml`, `npm run test:minio`)
- [x] Lint/format Biome intégré à `npm run check` et à la CI
- [x] CI GitHub Actions (lint, typecheck, tests, build — Ubuntu Node 20/22 + macOS 22, job MinIO, release automatisée sur tag `v*`)
- [x] Publication du dépôt public `guysilvere/bulles-vault` (https://github.com/guysilvere/bulles-vault)
- [ ] Publication du paquet npm (secret `NPM_TOKEN`) et badges / binaires GitHub Releases

## Phase 6 — Extensions futures (v0.4+)
- [ ] Adaptateur `mongodb` (`mongodump` / `mongorestore`)
- [ ] Notifications webhooks (Discord / Slack / e-mail) sur échec ou succès
- [ ] `vault verify --all` et `vault clean`
- [x] CLI & documentation bilingues (anglais principal, français secondaire)
