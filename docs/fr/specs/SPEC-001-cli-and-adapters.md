# SPEC-001 — CLI universel, configuration & adaptateurs

> [English](../../specs/SPEC-001-cli-and-adapters.md) | Français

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
  - Restaurer une sauvegarde : sélection guidée du palier et de la date, récapitulatif et confirmation (`vault restore --interactive`)
  - Diagnostic complet (`vault doctor`) : config, clé AES, variables et accès S3, connexion DB/binaire requis, ancienneté des dernières sauvegardes (alerte > 48 h, échec > 7 j ou absence)
  - Supprimer une sauvegarde (double confirmation `SUPPRIMER` / `DELETE`)
  - Tester en simulation locale (`--dry-run` / `--skip-upload`)
- **Mode CI / script** : `vault backup`, `vault restore`, `vault list`, `vault verify`, `vault prune`, `vault delete`, `vault doctor`.
- **Parser strict** : `--flag valeur` et `--flag=valeur`, `-h/--help` global et par commande, `-v/--version`, options inconnues rejetées (pas d'ignorance silencieuse), arguments positionnels refusés.
- **`--dry-run`** : plan seul (cibles, clés GFS, rotation prévisionnelle) sans écriture locale ni upload ; distinct de `--skip-upload` (archive locale) et `--skip-rotation`.
- **`--ci`** : logs plats sans couleur, aucun prompt ; `--no-color` équivalent couleur.
- **Langue de l'interface** : anglais par défaut, français via `--lang fr` ou `VAULT_LANG=fr`.
- **Codes de sortie** : `0` succès, `1` erreur d'exécution, `2` usage (option/commande/valeur invalide), `3` échec de vérification (`verify` : intégrité, archive absente).

## 3. Adaptateurs de base de données (`DatabaseAdapter`)

- Contrat unique : `exportDump(outPath)`, `verifyDump(filePath)`, `restoreDump(filePath, opts)`.
- Implémentations prévues :
  - `turso` (`@libsql/client` ou API HTTP Turso)
  - `sqlite` (`VACUUM INTO` à chaud + `PRAGMA integrity_check`)
  - `postgres` (`pg_dump --format=custom` + `pg_restore --list`)
  - `mysql` / `mariadb` (`mysqldump --single-transaction`)
  - `mongodb` (`mongodump --archive`)
