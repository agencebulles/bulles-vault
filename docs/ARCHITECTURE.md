# Architecture — Bulles Vault

> English | [Français](fr/ARCHITECTURE.md)

## 1. Backup flow (`vault backup`)

```text
DatabaseAdapter.exportDump() ──▶ gzip stream ──▶ ABK1 stream ──▶ S3 multipart upload (daily) ──▶ CopyObject (weekly/monthly)
                                                                                        │
Files (tar.gz excluding patterns) ──────────────▶ ABK1 stream ──────────────────────────┼──▶ GFS rotation (1 LIST, planRotation)
```

## 2. Restore flow (`vault restore`)

```text
S3 listObjects ──▶ selection (tier/date) ──▶ S3 downloadToFile ──▶ ABK1 decrypt stream (+ gunzip)
                                                                     │
      ┌──────────────────────────────────────────────────────────────┘
      ▼
  verifyDump / verifyTarGz (blocking on failure)
      │
      ├── default: safe extraction into .restore/<timestamp>/
      └── --apply --confirm-host <host>: prior snapshot + target restore
```

## 3. Modules

- `src/i18n.ts`: bilingual message catalog (English default, French via `--lang fr` / `VAULT_LANG=fr`).
- `src/index.ts`: programmatic exports (`core/*`, `adapters/*`).
- `src/cli/index.ts`: CLI router and interactive menu.
- `src/cli/commands/*`: implementation of each subcommand (including `doctor`, `restore --interactive`).
- `src/cli/args.ts`: strict parser + per-command help; `src/cli/audit.ts`: restore JSONL log.
- Streaming: `encryptStreamToFile` / `decryptFileToFile` (`core/crypto.ts`), `uploadFile` / `downloadToFile` (`adapters/storage/s3.ts`).
