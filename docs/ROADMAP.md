# ROADMAP — Bulles Vault (Open Source)

> English | [Français](fr/ROADMAP.md)

> Updated on every delivery. Ultra-light: bullet lists.

## Phase 0–2 — Scoping, stack choice & Open Source specs
- [x] Initial scoping & threat model (`docs/CADRAGE.md`, `docs/THREAT_MODEL.md`)
- [x] Foundation validated on `agencebulles-website` (`backup-r2.ts`, `backup-site-r2.ts`, `restore-oneclick.ts`, `backup-cli.ts`)
- [x] Specs for universal CLI, encryption/GFS and restore (`docs/specs/SPEC-001..003`)
- [x] **Final stack decision**: **TypeScript (`tsup` / `npm`)** — binary CLI `npx bulles-vault` (decided 2026-12-16)

## Phase 3 — Core & Adapters (MVP v0.2.0)
- [x] Extract generic core from `agencebulles-website`: `core/crypto`, `core/rotation`, `core/archive`, `core/config` (`vault.config.json`)
- [x] Implement `adapters/storage/s3` (Cloudflare R2, AWS S3, Backblaze B2, MinIO)
- [x] Implement `adapters/db/`: `turso`, `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql` (`mysqldump`)
- [x] `vault init` command (generates `vault.config.json` + 256-bit key + GitHub Actions workflow)

## Phase 4 — Interactive CLI & one-click restore
- [x] Interactive terminal menu (`↑`/`↓` + `Enter`): full/DB/files backup, list, restore, delete, simulate (`--skip-upload`)
- [x] Non-interactive CI mode (`vault backup --ci`, `vault restore`, `vault list`, `vault verify`, `vault prune`)
- [x] Systematic integrity verification + JSONL audit log (`<out-dir>/audit.jsonl`)

## Phase 5 — Quality, Open Source & GitHub publication
- [x] Unit & integration tests (stream/buffer crypto, GFS rotation, config, S3 mocks, SQLite adapter, archive/tar, doctor, CLI)
- [x] Real S3 integration test with MinIO runnable locally and in CI (`docker-compose.dev.yml`, `npm run test:minio`)
- [x] Biome lint/format integrated into `npm run check` and CI
- [x] GitHub Actions CI (lint, typecheck, tests, build — Ubuntu Node 20/22 + macOS 22, MinIO job, automated release on `v*` tags)
- [x] Publish public repository `guysilvere/bulles-vault` (https://github.com/guysilvere/bulles-vault)
- [ ] Publish npm package (`NPM_TOKEN` secret) and badges / GitHub Releases binaries

## Phase 6 — Future extensions (v0.4+)
- [ ] `mongodb` adapter (`mongodump` / `mongorestore`)
- [ ] Webhook notifications (Discord / Slack / e-mail) on failure or success
- [ ] `vault verify --all` and `vault clean`
- [x] Bilingual CLI & documentation (English primary, French secondary)
