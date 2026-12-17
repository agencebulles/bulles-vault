# SPEC-002 — Client-side encryption & GFS rotation

> English | [Français](../../fr/specs/SPEC-002-encryption-and-gfs-rotation.md)

- **Status**: Draft (based on the validated `agencebulles-website` foundation)

## 1. Client-side encryption (Zero-Knowledge Cloud)

- Algorithm: **AES-256-GCM** with a 256-bit key (`VAULT_ENCRYPTION_KEY`, 64 hex chars).
- Binary format: `ABK1 (4) | IV (12) | AuthTag (16) | Ciphertext`.
- Streaming: file encryption/decryption by stream (the AuthTag is written at offset 16 after the stream ends), compatible with the historical `ABK1` buffer format.
- Prior compression: streaming `gzip` with configurable level `VAULT_GZIP_LEVEL` (1-9, default 6) for the DB, or `tar -czf` for files.
- S3 transfer: streaming multipart upload (`@aws-sdk/lib-storage`, 5 MB partSize) and direct download to file; no full archive in memory.
- The S3/R2 provider never receives unencrypted data.

## 2. Object tree & GFS rotation

- R2/S3 keys:
  - `backups/<project>/database/{daily,weekly,monthly}/db-YYYYMMDD-HHMM.<ext>.gz.enc`
  - `backups/<project>/site/{daily,weekly,monthly}/site-YYYYMMDD-HHMM.tar.gz.enc`
- Tiers: `daily` always, `weekly` on Sunday, `monthly` on the first Sunday of the month.
- Optimized transport: a single `PUT` (`daily`) then server-side `CopyObject` for `weekly`/`monthly`; a single S3 `LIST` per `backup`/`prune` run for GFS rotation.
- Default retention: **7 daily, 4 weekly, 3 monthly** (configurable in `vault.config.json`).
