# SPEC-001 — CLI universel, configuration & adaptateurs

- **Statut** : Brouillon (v0.2.0 — pivot Open Source)
- **Cible** : CLI autonome (`bulles-vault` / `vault`) utilisable sur tout projet, sans serveur web requis.

## 1. Configuration par projet (`vault.config.json`)

- Généré par `vault init` à la racine de chaque site/projet.
- Champs :
  - `project` : identifiant kebab-case du projet (ex. `agencebulles-website`, `mon-saas`).
  - `database` : `{ driver: "turso" | "postgres" | "mysql" | "sqlite" | "mongodb" | "none", urlEnv: "DATABASE_URL" }`.
  - `files` : `{ enabled: boolean, include: string[], exclude: string[] }` (exclut `.git`, `node_modules`, `.env*`, `*.db`, `dist`, `build`).
  - `storage` : `{ driver: "s3", endpointEnv: "S3_ENDPOINT", bucketEnv: "S3_BUCKET", prefix: "backups/" }` (compatible Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO).
  - `retention` : `{ daily: 7, weekly: 4, monthly: 3 }`.

## 2. Interface CLI (interactif + CI)

- **Mode interactif** (`vault`) : menu navigable aux flèches `↑`/`↓` + `Entrée` :
  - Faire un backup complet (DB + Fichiers) / DB seule / Fichiers seuls
  - Lister les sauvegardes distantes (palier, date, taille)
  - Restaurer une sauvegarde (1 clic ou sélection)
  - Supprimer une sauvegarde (double confirmation `SUPPRIMER`)
  - Tester en simulation locale (`--dry-run` / `--skip-upload`)
- **Mode CI / script** : `vault backup`, `vault restore --latest`, `vault list`, `vault verify`, `vault prune`.

## 3. Adaptateurs de base de données (`DatabaseAdapter`)

- Contrat unique : `exportDump(outPath)`, `verifyDump(filePath)`, `restoreDump(filePath, opts)`.
- Implémentations prévues :
  - `turso` (`@libsql/client` ou API HTTP Turso)
  - `sqlite` (`VACUUM INTO` à chaud + `PRAGMA integrity_check`)
  - `postgres` (`pg_dump --format=custom` + `pg_restore --list`)
  - `mysql` / `mariadb` (`mysqldump --single-transaction`)
  - `mongodb` (`mongodump --archive`)
