# Changelog — Bulles Vault

Format [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning [SemVer](https://semver.org/).
French version: [CHANGELOG.fr.md](CHANGELOG.fr.md).

## [Unreleased]

### Added
- Complete exhaustive user guide: `USER GUIDE.md` (English) and `USER GUIDE.fr.md` (French), linked from README.
- Bilingual CLI and documentation: English is now the primary language, French remains available via `--lang fr` or `VAULT_LANG=fr`; all user-facing messages, help, menu and errors come from the `src/i18n.ts` catalog.
- English primary docs in `docs/` and `docs/specs/`, French mirrors in `docs/fr/`; `README.md` (EN) + `README.fr.md` (FR), `CONTRIBUTING.md` (EN) + `CONTRIBUTING.fr.md` (FR), `CHANGELOG.md` (EN) + `CHANGELOG.fr.md` (FR).
- Renamed specifications to English filenames: `SPEC-001-cli-and-adapters.md`, `SPEC-002-encryption-and-gfs-rotation.md`, `SPEC-003-verified-restore.md`.

## [0.3.0] - 2026-12-17

### Added
- Path traversal validation for `tar.gz` archives (absolute paths, `..`, outgoing symlinks/hardlinks refused before extraction) and JSONL audit log outside the repository (`<out-dir>/audit.jsonl` or `--audit-log`).
- Single upload per backup (`daily`) + server-side `CopyObject` to `weekly`/`monthly`; shared S3 client and listings (1 `LIST` per backup and per `prune`).
- `vault doctor` command (human-readable report or `--json`, exit 1 on failure): config, key, S3 storage, database and backup freshness.
- Guided restore `vault restore --interactive`: tier/date selection, summary and confirmations (safe mode, then target apply).
- Strict CLI parser (`--flag=value`, unknown options rejected, positional arguments refused), per-command help (`vault <cmd> --help` executes nothing), `-v/--version`.
- Standardized exit codes (0 ok, 1 error, 2 usage, 3 verification failure) and real `--dry-run` on `backup`/`delete` (no write).
- `--ci` / `--no-color`: colors disabled outside TTY or on demand.
- Quality: Biome (lint + format) integrated into `npm run check` and CI, CI matrix Ubuntu Node 20/22 + macOS 22, real S3 MinIO integration test (`npm run test:minio`, `docker-compose.dev.yml`, dedicated CI job).
- Automatic `forcePathStyle` for local endpoints (`localhost`/`127.0.0.1`) or via `S3_FORCE_PATH_STYLE=true` (MinIO).

### Changed
- `--dry-run` is no longer an alias of `--skip-upload`; `backup --dry-run` displays targets, GFS keys and expected rotation.
- Restores no longer modify `docs/RUNBOOK.md` (dedicated JSONL audit log instead).
- Streaming: gzip compression, `ABK1` encryption/decryption and S3 transfers no longer load full archives into memory; memory footprint is independent of archive size.
- Gzip level configurable via `VAULT_GZIP_LEVEL` (1-9, default 6 instead of fixed 9).
- S3 multipart upload (`@aws-sdk/lib-storage`, 5 MB partSize) and direct download to file for `backup`, `restore` and `verify`.
- Backward compatibility preserved for existing `ABK1` archives.

## [0.2.0] - 2026-12-17

### Added
- Standalone TypeScript CLI (`npx bulles-vault` / `vault`) compiled with `tsup`.
- `src/core/`: AES-256-GCM encryption (`ABK1`), configurable GFS rotation (`7/4/3`), Zod-validated `vault.config.json`, `gzip`/`tar.gz` compression.
- DB adapters (`turso`, `sqlite`, `postgres`, `mysql`) and universal S3 storage (Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO).
- Interactive terminal menu (`↑`/`↓` + Enter) and CI subcommands (`init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`).
- Vitest test suite and GitHub Actions workflows (`ci.yml`, `release.yml`).
