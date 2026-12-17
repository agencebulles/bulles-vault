# SPEC-003 — Verified one-click restore

> English | [Français](../../fr/specs/SPEC-003-verified-restore.md)

- **Status**: Draft

## 1. Restore process (`vault restore`)

- Works **even if the site and its API are completely offline** (direct access to the S3/R2 bucket).
- Automatic steps:
  1. Resolve the backup (latest by date or `--date YYYYMMDD --tier daily|weekly|monthly`; guided selection with `--interactive`: tier → date → summary → confirmation).
  2. Download from S3/R2 + AES-256-GCM decryption.
  3. Mandatory integrity verification before any extraction (`PRAGMA integrity_check` for SQLite/Turso, `pg_restore --list` for Postgres; for files: `tar -tzf` + path traversal check).
  4. Extraction into `.restore/<date>/` (safe mode by default: **no production write**). Archives containing an absolute path, `..` or an outgoing symlink/hardlink are refused before extraction.
- `--apply` option: requires `--confirm-host <host>` and always creates a prior backup snapshot (`pre-restore`) before applying.
- Each restore is automatically logged as JSONL in `<out-dir>/audit.jsonl` (overridable via `--audit-log <path>`); the repository is never modified.
