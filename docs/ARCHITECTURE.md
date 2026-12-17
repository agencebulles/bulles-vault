# Architecture — Bulles Vault

## 1. Flux de sauvegarde (`vault backup`)

```text
DatabaseAdapter.exportDump() ──▶ gzip ──▶ AES-256-GCM (ABK1) ──▶ S3 putObject (daily) ──▶ CopyObject (weekly/monthly)
                                                                                  │
Files (tar.gz hors exclusions) ─────────────────────▶ AES-256-GCM (ABK1) ─────────┼──▶ Rotation GFS (1 LIST, planRotation)
```

## 2. Flux de restauration (`vault restore`)

```text
S3 listObjects ──▶ sélection (tier/date) ──▶ S3 getObject ──▶ AES-256-GCM decrypt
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
- `src/cli/commands/*` : implémentation de chaque sous-commande.
