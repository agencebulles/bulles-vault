# Nouvelle direction & Prochaines étapes — Bulles Vault

- **Date de pivot** : 16 décembre 2026
- **Décision** : **CLI Open Source universel** en **TypeScript (`tsup` / `npm`)**, publiable sur GitHub et exécutable via `npx bulles-vault`.

## 1. Nouvelle direction (v0.2.0 Open Source)

- **Avant (v0.1.0)** : console web SvelteKit interne dédiée uniquement à Turso + Coolify.
- **Maintenant (v0.2.0+)** : outil CLI autonome multi-projets, multi-bases et multi-stockage :
  - **Indépendant du site web** : fonctionne même si l'application et son API sont hors ligne.
  - **Zero-Knowledge Cloud** : compression `gzip`/`tar.gz` + chiffrement **AES-256-GCM côté client** avant envoi.
  - **Multi-bases (`DatabaseAdapter`)** : `turso` (libSQL), `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql`/`mariadb` (`mysqldump`), `mongodb` (`mongodump`), `none`.
  - **Multi-stockage S3 (`StorageAdapter`)** : Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO.
  - **Double usage** : menu interactif au clavier (`↑`/`↓` + `Entrée`) pour l'humain, et commandes CI non-interactives pour GitHub Actions / cron.

## 2. Prochaines étapes immédiates (Phase 3 → Phase 5)

1. **Initialiser le package TypeScript** : `package.json` (`"bin": { "bulles-vault": "./dist/cli.js" }`), `tsconfig.json`, `tsup.config.ts`, `vitest.config.ts`.
2. **Extraire le noyau (`src/core/`)** depuis le socle validé sur `agencebulles-website` :
   - `crypto.ts` (AES-256-GCM)
   - `rotation.ts` (GFS 7/4/3 configurable)
   - `config.ts` (lecteur/validateur `vault.config.json`)
   - `archive.ts` (`tar.gz` avec exclusions standardisées)
3. **Implémenter les adaptateurs (`src/adapters/`)** :
   - `storage/s3.ts` (`PutObject`, `GetObject`, `ListObjectsV2`, `DeleteObject`)
   - `db/turso.ts`, `db/sqlite.ts`, `db/postgres.ts`, `db/mysql.ts`
4. **Assembler le CLI (`src/cli/`)** :
   - `vault init` (assistant de création `vault.config.json` + clé 256 bits + workflow GitHub Actions)
   - Menu interactif (`backup`, `list`, `restore`, `delete`, `test local`) + mode CI (`--ci`)
5. **Qualité & publication Open Source** :
   - Suite de tests Vitest (crypto, rotation, parsers, mocks S3/DB)
   - CI GitHub Actions (lint, tests, build, publication `npm` sur tag `v*`)
   - Ouverture publique du dépôt `guysilvere/bulles-vault`
