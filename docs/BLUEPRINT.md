# Technical blueprint — Bulles Vault

> English | [Français](fr/BLUEPRINT.md)

## 1. Stack

| Layer | Choice | Rationale |
| --- | --- | --- |
| Language | Strict TypeScript (`ES2022`) | Strong typing, Node 20+ portability |
| Bundler | `tsup` (ESM + DTS) | Lightweight CLI binary (`dist/cli.js`), zero native compilation |
| Validation | `zod` | Strict validation of `vault.config.json` |
| Storage | `@aws-sdk/client-s3` + `@aws-sdk/lib-storage` | Universal S3 standard (R2, S3, B2, Scaleway, MinIO) |
| SQLite / Turso | `@libsql/client` | Local (`file:`) and remote (`libsql://`) support without native C++ module |
| Postgres / MySQL | `pg_dump` / `pg_restore`, `mysqldump` / `mysql` | Proven native tools |
| Tests | `vitest` | Fast, native ESM/TS |

## 2. Three-layer architecture

1. **`src/core/`** — pure functions and utilities with no network dependency:
   - `crypto.ts`: AES-256-GCM encryption/decryption (`ABK1`, buffer + stream).
   - `rotation.ts`: GFS key computation (`daily`/`weekly`/`monthly`) and purge planning.
   - `config.ts`: read/write and Zod validation of `vault.config.json`.
   - `archive.ts`: configurable gzip and safe `tar.gz` (`createTarGz`, `verifyTarGz`, `extractTarGz`).
2. **`src/adapters/`** — `StorageAdapter` and `DatabaseAdapter` interfaces:
   - `storage/s3.ts`: `putObject`, `getObject`, `listObjects`, `deleteObject`, `copyObject`, `uploadFile`, `downloadToFile`.
   - `db/{turso,sqlite,postgres,mysql}.ts`: `exportDump`, `verifyDump`, `restoreDump`.
3. **`src/cli/`** — user interface and automation:
   - Interactive menu navigable with `↑`/`↓` arrows + `Enter`.
   - CI subcommands (`init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`, `doctor`).
   - Strict argument parser (`args.ts`) and bilingual catalog (`src/i18n.ts`, English default, French via `--lang fr` / `VAULT_LANG=fr`).
