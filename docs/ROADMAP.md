# ROADMAP — Bulles Vault (Open Source)

> Mise à jour à chaque livraison. Ultra-léger : listes à puces.

## Phase 0–2 — Cadrage, choix de stack & specs Open Source
- [x] Cadrage initial & modèle de menace (`docs/CADRAGE.md`, `docs/THREAT_MODEL.md`)
- [x] Socle validé sur `agencebulles-website` (`backup-r2.ts`, `backup-site-r2.ts`, `restore-oneclick.ts`, `backup-cli.ts`)
- [x] Specs CLI universel, chiffrement/GFS et restauration (`docs/specs/SPEC-001..003`)
- [x] **Arbitrage stack finale** : **TypeScript (`tsup` / `npm`)** — binaire CLI `npx bulles-vault` (décision du 16/12/2026)

## Phase 3 — Noyau & Adaptateurs (MVP v0.2.0)
- [ ] Extraire le cœur générique depuis `agencebulles-website` : `core/crypto`, `core/rotation`, `core/archive`, `core/config` (`vault.config.json`)
- [ ] Implémenter `adapters/storage/s3` (Cloudflare R2, AWS S3, Backblaze B2, MinIO)
- [ ] Implémenter `adapters/db/` : `turso`, `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql` (`mysqldump`)
- [ ] Commande `vault init` (génération `vault.config.json` + clé 256 bits + workflow GitHub Actions)

## Phase 4 — CLI interactif & Restauration 1-clic
- [ ] Menu terminal interactif (`↑`/`↓` + `Entrée`) : backup complet/DB/fichiers, lister, restaurer, supprimer, simuler (`--skip-upload`)
- [ ] Mode CI non-interactif (`vault backup --ci`, `vault restore --latest`, `vault prune`)
- [ ] Vérification d'intégrité systématique + journalisation `RUNBOOK.md`

## Phase 5 — Qualité, Open Source & Publication GitHub
- [ ] Tests unitaires & intégration (crypto, rotation GFS, mocks S3, adaptateurs DB)
- [ ] CI GitHub Actions (lint, tests, build multi-OS, release automatisée sur tag `v*`)
- [ ] Publication du dépôt public `guysilvere/bulles-vault` (README avec GIF/démo, badges, `npm publish` ou binaires GitHub Releases)

## Phase 6 — Extensions futures (v0.3+)
- [ ] Adaptateur `mongodb` (`mongodump` / `mongorestore`)
- [ ] Notifications webhooks (Discord / Slack / WhatsApp / e-mail) sur échec ou succès
- [ ] Console web optionnelle de supervision multi-projets (v2)
