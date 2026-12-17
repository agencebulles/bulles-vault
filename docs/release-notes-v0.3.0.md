# Release notes — v0.3.0

> English | [Français](fr/release-notes-v0.3.0.md)

> Standalone CLI for encrypted backups (AES-256-GCM), multi-database and multi-S3. No breaking changes.

## New features
- `vault doctor`: full diagnostics (config, key, S3 storage, database, backup freshness) with human-readable or `--json` output and a CI-friendly exit code.
- `vault restore --interactive`: guided tier/date selection, summary and confirmations before restoring (used by the menu).
- Strict CLI parser: per-command help without execution, `-v/--version`, `--flag=value` support, explicit rejection of unknown options, standardized exit codes (`0` ok, `1` error, `2` usage, `3` verification failure).
- Real `--dry-run` on `backup`, `prune` and `delete` (plan without writing or uploading); `--ci` and `--no-color` for plain logs.
- Storage: server-side copy (`CopyObject`) for `weekly`/`monthly` GFS tiers and S3 multipart upload; MinIO compatibility via automatic path-style for local endpoints.
- Files: removal of full in-memory buffers (gzip, `ABK1` encryption and S3 transfers are streamed); configurable gzip level via `VAULT_GZIP_LEVEL` (1-9, default 6).
- JSONL restore audit log (`<out-dir>/audit.jsonl` or `--audit-log`), outside the repository.

## Improvements
- GFS rotation with a single S3 listing per backup and per `prune`; shared S3 client/config.
- Clearer errors and confirmations; `formatBytes` handles GB/TB; guided restore no longer silent.
- Synchronized documentation: README, SPEC-001/002/003, ARCHITECTURE, SECURITY, THREAT_MODEL, ROADMAP, CHANGELOG.
- Quality: Biome (lint + format), 46 unit tests, local/CI MinIO integration test, Ubuntu Node 20/22 + macOS 22 CI matrix.

## Fixes & security
- Path traversal validation of `tar.gz` archives before extraction: absolute paths, `..` segments, Windows separators and outgoing symlinks/hardlinks are refused.
- Restore no longer modifies `docs/RUNBOOK.md`.
- Backward compatibility preserved for existing `ABK1` archives.

---
*Repository: https://github.com/guysilvere/bulles-vault*
