# Direction & Next steps — Bulles Vault

> English | [Français](fr/NEXT_STEPS.md)

- **Status**: **universal Open Source CLI** in **TypeScript (`tsup` / `npm`)**, runnable via `npx bulles-vault`.

## 1. Current architecture (`v0.3.0`)

- **Standalone**: works even if the application and its API are completely offline.
- **Zero-Knowledge Cloud**: `gzip`/`tar.gz` compression + client-side **AES-256-GCM** encryption (`ABK1`) before upload.
- **Multi-database (`DatabaseAdapter`)**: `turso` (libSQL), `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql`/`mariadb` (`mysqldump`/`mysql`), `none`.
- **Multi-storage S3 (`StorageAdapter`)**: Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO.
- **Dual usage**: keyboard-driven interactive menu (`↑`/`↓` + `Enter`) for humans, and non-interactive CI commands for GitHub Actions / cron.
- **Streaming**: client-side gzip/`ABK1` encryption and S3 multipart upload without full in-memory buffers; JSONL audit log.
- **Bilingual**: English primary, French available via `--lang fr` / `VAULT_LANG=fr`.

## 2. Next steps (Publication & v0.4+)

1. ✅ v0.3.0 tagged and GitHub Release published; repository public at https://github.com/guysilvere/bulles-vault. Remaining: add `NPM_TOKEN` secret to enable `npm publish` on next tag, add README badges.
2. v0.4+ extensions: `mongodb` adapter (`mongodump` / `mongorestore`), webhook notifications (Discord / Slack / e-mail), `verify --all`, `vault clean` (Issues #9–#12).
