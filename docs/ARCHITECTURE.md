# Architecture — Bulles Vault

## 1. Flux de sauvegarde (`vault backup`)

```text
DatabaseAdapter.exportDump() ──▶ gzip stream ──▶ ABK1 stream ──▶ S3 upload multipart (daily) ──▶ CopyObject (weekly/monthly)
                                                                                        │
Files (tar.gz hors exclusions) ────────────────▶ ABK1 stream ───────────────────────────┼──▶ Rotation GFS (1 LIST, planRotation)
```

## 2. Flux de restauration (`vault restore`)

```text
S3 listObjects ──▶ sélection (tier/date) ──▶ S3 downloadToFile ──▶ ABK1 decrypt stream (+ gunzip)
                                                                     │
      ┌──────────────────────────────────────────────────────────────┘
      ▼
  verifyDump / verifyTarGz (bloquant si échec)
      │
      ├── par défaut : extraction sûre dans .restore/<timestamp>/
      └── --apply --confirm-host <host> : snapshot préalable + restauration cible
```

## 3. Modules

- `src/index.ts` : exports programmatiques (`core/*`, `adapters/*`).
- `src/cli/index.ts` : routeur CLI et menu interactif.
- `src/cli/commands/*` : implémentation de chaque sous-commande (dont `doctor`, `restore --interactive`).
- `src/cli/args.ts` : parser strict + aide par commande ; `src/cli/audit.ts` : journal JSONL de restauration.
- Streaming : `encryptStreamToFile` / `decryptFileToFile` (`core/crypto.ts`), `uploadFile` / `downloadToFile` (`adapters/storage/s3.ts`).
