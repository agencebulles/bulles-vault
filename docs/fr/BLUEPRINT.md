# Blueprint technique — Bulles Vault

> [English](../BLUEPRINT.md) | Français

## 1. Stack

| Couche | Choix | Raison |
| --- | --- | --- |
| Langage | TypeScript strict (`ES2022`) | Typage fort, portabilité Node 20+ |
| Bundler | `tsup` (ESM + DTS) | Binaire CLI léger (`dist/cli.js`), zéro compilation native |
| Validation | `zod` | Validation stricte de `vault.config.json` |
| Stockage | `@aws-sdk/client-s3` | Standard S3 universel (R2, S3, B2, Scaleway, MinIO) |
| SQLite / Turso | `@libsql/client` | Support local (`file:`) et distant (`libsql://`) sans module natif C++ |
| Postgres / MySQL | `pg_dump` / `pg_restore`, `mysqldump` / `mysql` | Outils natifs éprouvés |
| Tests | `vitest` | Rapide, natif ESM/TS |

## 2. Architecture en 3 couches

1. **`src/core/`** — fonctions pures et utilitaires sans dépendance réseau :
   - `crypto.ts` : chiffrement/déchiffrement AES-256-GCM (`ABK1`).
   - `rotation.ts` : calcul des clés GFS (`daily`/`weekly`/`monthly`) et planification des purges.
   - `config.ts` : lecture/écriture et validation Zod de `vault.config.json`.
   - `archive.ts` : `gzip` niveau 9 et `tar.gz` (`createTarGz`, `verifyTarGz`, `extractTarGz`).
2. **`src/adapters/`** — interfaces `StorageAdapter` et `DatabaseAdapter` :
   - `storage/s3.ts` : `putObject`, `getObject`, `listObjects`, `deleteObject`.
   - `db/{turso,sqlite,postgres,mysql}.ts` : `exportDump`, `verifyDump`, `restoreDump`.
3. **`src/cli/`** — interface utilisateur et automatisation :
   - Menu interactif navigable aux flèches `↑`/`↓` + `Entrée`.
   - Sous-commandes CI (`init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`).
