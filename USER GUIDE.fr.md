# Bulles Vault — Guide utilisateur

> [English](<USER GUIDE.md>) | Français

Guide complet et exhaustif pour installer, configurer, exploiter et dépanner **Bulles Vault** — un CLI open source autonome pour sauvegarder, chiffrer (AES-256-GCM), vérifier et restaurer bases de données et fichiers vers tout stockage compatible S3.

---

## Sommaire

1. [Vue d'ensemble & fonctionnalités](#1-vue-densemble--fonctionnalités)
2. [Prérequis](#2-prérequis)
3. [Installation](#3-installation)
4. [Démarrage rapide (5 minutes)](#4-démarrage-rapide-5-minutes)
5. [Référence de configuration (`vault.config.json`)](#5-référence-de-configuration-vaultconfigjson)
6. [Variables d'environnement](#6-variables-denvironnement)
7. [Référence CLI — comportement global](#7-référence-cli--comportement-global)
8. [Référence CLI — commandes](#8-référence-cli--commandes)
9. [Menu interactif](#9-menu-interactif)
10. [Arborescence de stockage & rotation GFS](#10-arborescence-de-stockage--rotation-gfs)
11. [Chiffrement & modèle de sécurité](#11-chiffrement--modèle-de-sécurité)
12. [Adaptateurs de bases de données](#12-adaptateurs-de-bases-de-données)
13. [Configuration d'un stockage compatible S3](#13-configuration-dun-stockage-compatible-s3)
14. [Automatisation & CI](#14-automatisation--ci)
15. [Exercices de restauration & reprise après sinistre](#15-exercices-de-restauration--reprise-après-sinistre)
16. [Codes de sortie & sorties JSON](#16-codes-de-sortie--sorties-json)
17. [Répertoires locaux du projet](#17-répertoires-locaux-du-projet)
18. [Dépannage](#18-dépannage)
19. [FAQ](#19-faq)
20. [Tests & développement](#20-tests--développement)
21. [Index de la documentation](#21-index-de-la-documentation)

---

## 1. Vue d'ensemble & fonctionnalités

**Bulles Vault** est un binaire CLI unique (`bulles-vault`, alias `vault`) qui fonctionne sans serveur applicatif ni API — les sauvegardes et restaurations passent directement entre votre projet et un bucket S3-compatible.

Fonctionnalités clés :

- **Export multi-bases** : Turso/libSQL, SQLite, PostgreSQL, MySQL/MariaDB (adaptateur `mongodb` prévu en v0.4).
- **Archivage de fichiers** : `tar.gz` avec exclusions standardisées (`.git`, `node_modules`, `.env*`, `*.db`, `dist`, `build`, etc.).
- **Chiffrement côté client zero-knowledge** : AES-256-GCM (format `ABK1`) avant tout envoi ; compression et chiffrement en streaming.
- **Stockage S3-compatible** : Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO — un seul PUT par sauvegarde, `CopyObject` serveur-side pour les paliers supérieurs.
- **Rotation GFS** : 7 quotidiennes / 4 hebdomadaires / 3 mensuelles par défaut, configurable.
- **Restauration sûre par défaut** : téléchargement, déchiffrement, vérification d'intégrité, extraction dans `.restore/<horodatage>/` ; écriture en production uniquement avec `--apply` et `--confirm-host`.
- **Diagnostic guidé** : `vault doctor` contrôle config, clé, S3, prérequis base et fraîcheur des sauvegardes.
- **Prêt pour l'automatisation** : parser d'arguments strict, codes de sortie standardisés, `--dry-run`, `--ci`, `--json`, commandes non interactives.
- **Interface bilingue** : anglais (défaut) et français (`--lang fr` ou `VAULT_LANG=fr`).

---

## 2. Prérequis

- **Node.js 20+** (CLI packagé ESM ; `npx bulles-vault` ou installation locale).
- **Bucket S3-compatible** avec permissions lecture/écriture/suppression/listage (et copie pour les copies serveur-side).
- **Selon le driver de base**, un des choix suivants :
  - `turso` / `sqlite` : aucun (pur JS via `@libsql/client`).
  - `postgres` : `pg_dump` et `pg_restore` disponibles dans le `PATH`.
  - `mysql` / `mariadb` : `mysqldump` et `mysql` disponibles dans le `PATH`.
  - `mongodb` : pas encore implémenté (prévu v0.4).
- **Pour la sauvegarde de fichiers** : `tar` système avec gzip (Linux/macOS ; Windows non supporté pour l'archivage de fichiers).
- **Tests locaux optionnels** : Docker/OrbStack pour le conteneur MinIO d'intégration.

---

## 3. Installation

### Exécution sans installation

```bash
npx bulles-vault --version
npx bulles-vault --help
```

Alias binaires exposés : `bulles-vault` et `vault`.

### Installation globale ou projet

```bash
npm install -g bulles-vault     # global
npm install bulles-vault        # dépendance projet
```

### Depuis les sources (contributeurs)

```bash
git clone https://github.com/guysilvere/bulles-vault.git
cd bulles-vault
npm ci
npm run build
node dist/cli.js --help
npm run dev -- --help           # exécution depuis les sources TypeScript (tsx)
```

### Choix de la langue

```bash
vault --lang fr --help          # français pour cette invocation
VAULT_LANG=fr vault doctor      # français via variable d'environnement
vault --lang en doctor          # forcer l'anglais (défaut)
```

---

## 4. Démarrage rapide (5 minutes)

1. **Initialiser le projet** à la racine du dépôt :
   ```bash
   npx bulles-vault init
   ```
   L'assistant demande le nom du projet (kebab-case), le driver de base, l'inclusion des fichiers et la génération du workflow GitHub Actions. Il écrit `vault.config.json` et affiche une clé AES-256 de 64 caractères hexadécimaux — stockez-la immédiatement dans votre gestionnaire de secrets.

2. **Exporter les variables d'environnement nécessaires** :
   ```bash
   export S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
   export S3_BUCKET="my-backups"
   export S3_ACCESS_KEY_ID="..."
   export S3_SECRET_ACCESS_KEY="..."
   export VAULT_ENCRYPTION_KEY="$(openssl rand -hex 32)"   # ou la clé affichée par init
   export TURSO_DATABASE_URL="libsql://..."                # selon le driver
   export TURSO_AUTH_TOKEN="..."
   ```
   En local, placez-les dans `.env` ou `.env.prod` (chargés automatiquement ; les variables d'environnement existantes ont priorité).

3. **Vérifier le câblage** :
   ```bash
   npx bulles-vault doctor
   ```

4. **Prévisualiser une sauvegarde** (aucune écriture, aucun upload) :
   ```bash
   npx bulles-vault backup --dry-run
   ```

5. **Lancer une sauvegarde réelle** :
   ```bash
   npx bulles-vault backup --ci
   ```

6. **Lister et vérifier** :
   ```bash
   npx bulles-vault list
   npx bulles-vault verify --tier daily
   ```

7. **Restaurer en mode sûr** (extraction seule, aucune écriture en production) :
   ```bash
   npx bulles-vault restore --tier daily
   ```
   Les fichiers sont écrits sous `.restore/<horodatage>/` ; chaque restauration est journalisée dans `.restore/audit.jsonl`.

---

## 5. Référence de configuration (`vault.config.json`)

`vault init` génère ce fichier à la racine du projet ; il est lu depuis le répertoire courant (ou depuis le chemin passé via `--config <chemin>`).

### Exemple complet

```json
{
  "project": "my-saas",
  "database": {
    "driver": "turso",
    "urlEnv": "TURSO_DATABASE_URL",
    "tokenEnv": "TURSO_AUTH_TOKEN"
  },
  "files": {
    "enabled": true,
    "include": ["."],
    "exclude": [".git", "node_modules", ".env", ".env.*", "*.db", "dist", "build", ".backups", ".restore"]
  },
  "storage": {
    "driver": "s3",
    "endpointEnv": "S3_ENDPOINT",
    "bucketEnv": "S3_BUCKET",
    "accessKeyEnv": "S3_ACCESS_KEY_ID",
    "secretKeyEnv": "S3_SECRET_ACCESS_KEY",
    "region": "auto",
    "prefix": "backups/"
  },
  "retention": { "daily": 7, "weekly": 4, "monthly": 3 },
  "encryption": { "keyEnv": "VAULT_ENCRYPTION_KEY" }
}
```

### Champs

| Champ | Type | Défaut | Description |
| --- | --- | --- | --- |
| `project` | string | requis | Identifiant kebab-case (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) ; sert d'espace de noms S3. |
| `database.driver` | enum | `none` | `turso`, `sqlite`, `postgres`, `mysql`, `mongodb` (prévu), `none`. |
| `database.urlEnv` | string | `DATABASE_URL` | Nom de la variable d'env contenant l'URL/chemin de la base. |
| `database.tokenEnv` | string | — | Nom optionnel de la variable de jeton (Turso). Fallback `TURSO_AUTH_TOKEN`. |
| `files.enabled` | boolean | `true` | Inclure les fichiers du projet (`tar.gz`) en sauvegarde/restauration. |
| `files.include` | string[] | `["."]` | Cibles passées à `tar` (relatives au répertoire courant). |
| `files.exclude` | string[] | `DEFAULT_EXCLUDES` | Motifs d'exclusion (`--exclude=<motif>`). Défauts : `.git`, `node_modules`, `.svelte-kit`, `dist`, `build`, `.backups`, `.restore`, `graft`, `.env`, `.env.*`, `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite`, `.DS_Store`. |
| `storage.driver` | literal | `s3` | Uniquement `s3` (tout service S3-compatible). |
| `storage.endpointEnv` | string | `S3_ENDPOINT` | Nom de la variable pour l'URL d'endpoint S3. |
| `storage.bucketEnv` | string | `S3_BUCKET` | Nom de la variable pour le bucket. |
| `storage.accessKeyEnv` | string | `S3_ACCESS_KEY_ID` | Nom de la variable pour l'access key ID. |
| `storage.secretKeyEnv` | string | `S3_SECRET_ACCESS_KEY` | Nom de la variable pour la secret access key. |
| `storage.region` | string | `auto` | Région passée au SDK AWS (`auto` pour R2 ; région du bucket pour AWS S3). |
| `storage.prefix` | string | `backups/` | Préfixe racine des clés d'objets (slashes normalisés). |
| `retention.daily` | entier ≥ 1 | `7` | Nombre d'archives quotidiennes conservées par type. |
| `retention.weekly` | entier ≥ 0 | `4` | Nombre d'archives hebdomadaires conservées (écrites le dimanche UTC). |
| `retention.monthly` | entier ≥ 0 | `3` | Nombre d'archives mensuelles conservées (1er dimanche du mois UTC). |
| `encryption.keyEnv` | string | `VAULT_ENCRYPTION_KEY` | Nom de la variable pour la clé AES-256 (64 hex). |

Validation stricte (Zod) : un nom de projet invalide ou une valeur hors plage échoue avec un message explicite et un code de sortie 1.

---

## 6. Variables d'environnement

| Variable | Requis | Description |
| --- | --- | --- |
| `S3_ENDPOINT` | oui | URL d'endpoint S3-compatible (ex. `https://<id>.r2.cloudflarestorage.com`, `http://127.0.0.1:9000`). |
| `S3_BUCKET` | oui | Nom du bucket. |
| `S3_ACCESS_KEY_ID` | oui | Access key ID. |
| `S3_SECRET_ACCESS_KEY` | oui | Secret access key. |
| `S3_FORCE_PATH_STYLE` | non | `true`/`1` force l'adressage path-style ; activé automatiquement pour `localhost`, `127.0.0.1`, `host.docker.internal`, `*.localhost`. |
| `VAULT_ENCRYPTION_KEY` (ou `encryption.keyEnv`) | oui pour backup/restore/verify réels | 64 caractères hexadécimaux (32 octets), ex. `openssl rand -hex 32`. Fallback : `BACKUP_ENCRYPTION_KEY`. |
| `VAULT_GZIP_LEVEL` | non | Entier 1-9, défaut `6` (niveau gzip stream de la base). Une valeur invalide échoue explicitement. |
| `VAULT_LANG` | non | `en` (défaut) ou `fr` ; surchargé par `--lang`. |
| `NO_COLOR` | non | Toute valeur désactive les couleurs ANSI (aussi désactivées hors TTY, avec `--ci` ou `--no-color`). |
| `TURSO_DATABASE_URL` / `DATABASE_URL` | selon driver | URL de la base (`file:...`, `libsql://...`, `postgres://...`, `mysql://...`). |
| `TURSO_AUTH_TOKEN` (ou `database.tokenEnv`) | Turso distant | Jeton d'authentification Turso. |
| `R2_BACKUP_ENDPOINT`, `R2_BACKUP_BUCKET`, `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY` | fallback hérité | Utilisés si les variables `S3_*` principales sont absentes. |

`.env.prod` puis `.env` sont chargés depuis le répertoire courant au démarrage ; les variables d'environnement existantes ne sont pas écrasées.

---

## 7. Référence CLI — comportement global

### Syntaxe

```text
vault [option globale] [commande] [options de commande]
vault <commande> --help
vault help <commande>
```

- `--flag valeur` et `--flag=valeur` sont tous deux supportés.
- Options inconnues, valeurs invalides, valeurs manquantes ou arguments positionnels sont rejetés avec le code de sortie `2` et une indication `vault <commande> --help`.
- `-h`/`--help` sur une commande affiche l'aide et **n'exécute jamais** la commande.
- `-v`/`--version` affiche la version ; `vault version` équivaut.
- `--lang <en|fr>` peut apparaître n'importe où dans les arguments.
- Les couleurs sont désactivées automatiquement hors TTY, avec `NO_COLOR`, ou avec `--ci`/`--no-color`.

### Options globales

| Option | Description |
| --- | --- |
| `-h`, `--help` | Affiche l'aide globale. |
| `-v`, `--version` | Affiche la version. |
| `--lang <en\|fr>` | Langue de l'interface pour cette exécution (anglais par défaut). |
| `--ci` | Logs plats sans couleur, mode non interactif. |
| `--no-color` | Désactive uniquement les couleurs. |

### Codes de sortie

| Code | Signification |
| --- | --- |
| `0` | Succès (y compris avertissements de `doctor`). |
| `1` | Erreur d'exécution (config, I/O, identifiants, S3, échec d'intégrité lors d'un restore, échecs `doctor`). |
| `2` | Erreur d'usage (commande/option/valeur inconnue, valeur manquante, argument positionnel inattendu, `--lang` invalide). |
| `3` | Échec de vérification (`vault verify` : intégrité, déchiffrement/archive, absence d'archive). |

---

## 8. Référence CLI — commandes

### `vault` (sans commande)

Lance le menu interactif (voir section 9).

### `vault init`

Initialise `vault.config.json`, génère une clé AES-256 et éventuellement un workflow GitHub Actions.

| Option | Description |
| --- | --- |
| `--yes`, `--ci` | Mode non interactif (défauts : projet = nom du dossier courant passé en kebab-case, driver `turso`, fichiers activés, pas de workflow). |
| `--project <kebab-case>` | Nom du projet. |
| `--driver <driver>` | `turso`, `sqlite`, `postgres`, `mysql`, `none`. |
| `--github-actions` | Génère `.github/workflows/vault-backup.yml` (cron quotidien 03:00 UTC + déclenchement manuel, utilise `npx -y bulles-vault backup --ci`). |

Comportement :
- Écrit `vault.config.json` dans le répertoire courant.
- Génère et affiche une nouvelle `VAULT_ENCRYPTION_KEY` (jamais enregistrée sur disque par le CLI).
- Le mode interactif demande nom de projet, driver, inclusion des fichiers et génération du workflow ; annuler quitte sans rien écrire.
- `init` n'affiche la clé qu'une fois — stockez-la avant de continuer.

Exemple :
```bash
vault init --yes --project my-saas --driver postgres --github-actions
```

### `vault backup`

Exporte base et/ou fichiers, compresse, chiffre, téléverse vers S3 puis applique la rotation GFS.

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin alternatif de `vault.config.json`. |
| `--db-only` | Base de données uniquement (incompatible avec `--files-only`). |
| `--files-only` | Fichiers uniquement. |
| `--skip-upload` | Écrit une archive locale chiffrée dans `--out-dir` sans upload ni rotation. Utilise une clé de simulation (zéros) si la clé est absente (avec avertissement). |
| `--skip-rotation` | Téléverse sans supprimer les anciennes archives. |
| `--dry-run` | Affiche le plan (cibles, clés GFS, rotation prévisionnelle) sans écrire ni téléverser. Incompatible avec `--skip-upload`. |
| `--out-dir <dossier>` | Dossier temporaire local (défaut `.backups`). |
| `--ci` | Logs plats sans couleur. |

Comportement :
- Requiert la clé de chiffrement (`encryption.keyEnv` ou `BACKUP_ENCRYPTION_KEY`) sauf `--skip-upload`.
- Base : stream dump → gzip (niveau `VAULT_GZIP_LEVEL`, défaut 6) → chiffrement `ABK1` vers `<out-dir>/db-<stamp>.<ext>.gz.enc`, upload unique en `daily`, puis copies serveur-side `weekly`/`monthly` le cas échéant.
- Fichiers : `tar -czf` selon `files.include`/`files.exclude` → chiffrement `ABK1` vers `<out-dir>/site-<stamp>.tar.gz.enc` → upload/copie.
- Rotation : un `LIST` du préfixe projet après uploads ; conserve les N plus récents par palier et supprime les plus anciens pour les kinds téléversés (sauf `--skip-rotation`).
- Sans `--skip-upload`, les fichiers chiffrés temporaires locaux sont supprimés après upload ; les dumps/tar temporaires le sont toujours.
- Sans cible active (`database.driver=none` et `files.enabled=false`) : avertissement et code 0.
- Format de stamp : UTC `YYYYMMDD-HHMM`.

Exemples :
```bash
vault backup --ci
vault backup --files-only --dry-run
vault backup --db-only --skip-upload --out-dir ./tmp-backups
```

### `vault list`

Liste les sauvegardes distantes sous `<prefix><project>/`.

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin de config. |
| `--kind <database\|site>` | Filtre par type. |
| `--json` | Sortie JSON exploitable par machine. |

Sortie JSON : tableau d'objets `{ key, kind, tier, stamp, size, lastModified }`, triés du plus récent au plus ancien par `stamp`.

### `vault verify`

Télécharge, déchiffre et vérifie l'intégrité des sauvegardes distantes (les fichiers temporaires sont nettoyés).

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin de config. |
| `--tier <daily\|weekly\|monthly>` | Palier à vérifier (défaut `daily`). |

Comportement :
- Contrôle la dernière archive du palier choisi pour chaque kind configuré (base si driver ≠ `none`, fichiers si activés).
- Base : téléchargement streaming, déchiffrement + gunzip, puis `verifyDump` (`PRAGMA integrity_check` pour SQLite/Turso, `pg_restore --list` pour Postgres, contrôles SQL pour MySQL).
- Fichiers : déchiffrement et validation de la structure `tar.gz` et de la sûreté des chemins (`verifyTarGz`).
- Code `3` en cas d'échec de déchiffrement/intégrité ou d'absence d'archive pour le palier demandé.
- Code `1` si clé absente ou config invalide.

### `vault restore`

Télécharge, déchiffre, vérifie et extrait une sauvegarde (mode sûr par défaut), puis applique éventuellement à la base cible.

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin de config. |
| `--tier <daily\|weekly\|monthly>` | Palier à restaurer (défaut `daily`). |
| `--date <YYYYMMDD>` | Restreint à une date de sauvegarde précise. |
| `--skip-db` | Ne pas restaurer la base. |
| `--skip-files` | Ne pas restaurer les fichiers. |
| `--apply` | Applique la restauration à la cible configurée (écriture). |
| `--confirm-host <hôte>` | Requis pour `--apply` vers une cible distante (Postgres, MySQL, Turso distant). Doit égaler le `host` de l'URL cible (hostname, plus le port s'il est spécifié). |
| `--out-dir <dossier>` | Dossier d'extraction (défaut `.restore`). Chaque exécution crée `<out-dir>/<horodatage>/`. |
| `--audit-log <chemin>` | Chemin du journal d'audit JSONL (défaut `<out-dir>/audit.jsonl`). |
| `--interactive` | Sélection guidée : palier → date → récapitulatif → confirmation (et confirmation d'application si `--apply`). |

Mode sûr (défaut) :
- L'archive DB est déchiffrée + décompressée vers `<restoreDir>/db-<stamp>.<ext>` et vérifiée ; un échec interrompt tout.
- L'archive fichiers est déchiffrée vers un tar temporaire, validée (`verifyTarGz`) puis extraite dans `<restoreDir>/site/`.
- Aucune base de production n'est touchée.

Mode application (`--apply`) :
- SQLite/Turso cible fichier local : copie du dump vérifié vers la cible avec snapshot préalable `<cible>.pre-restore-<horodatage>` si la cible existe ; supprime les fichiers `-wal`/`-shm` obsolètes.
- Turso distant : requiert `--confirm-host <hôte>` (comparaison avec `new URL(targetUrl).host`) et un jeton (`tokenEnv` ou `TURSO_AUTH_TOKEN`) ; recrée les tables depuis l'archive par lots.
- PostgreSQL : `pg_restore --clean --if-exists --no-owner --no-acl --dbname=<url>`, requiert `--confirm-host`.
- MySQL : client `mysql` avec le dump SQL, requiert `--confirm-host`.

Journal d'audit : après chaque restauration réussie, une ligne JSON est ajoutée :
```json
{"timestamp":"2026-12-17T10:00:00.000Z","project":"my-saas","tier":"daily","date":"20261217","apply":false,"restoreDir":"/chemin/.restore/2026-12-17T10-00-00","entries":["db=20261217-0300 (integrity_check=ok (2 tables, 10 rows))","site=20261217-0300 (12 files)"]}
```

Exemples :
```bash
vault restore --tier daily
vault restore --interactive
vault restore --tier daily --date 20261217 --out-dir ./restore-test
vault restore --tier daily --apply --confirm-host my-db.turso.io
```

### `vault prune`

Applique manuellement la rotation GFS sur le stockage distant.

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin de config. |
| `--dry-run` | Affiche les archives qui seraient supprimées sans supprimer. |

Comportement : un `LIST` de `<prefix><project>/`, calcul de `planRotation` pour `database` et `site`, conservation des N plus récents par palier selon `retention.{daily,weekly,monthly}`, suppression du reste.

### `vault delete`

Supprime une archive distante (sélection interactive + double confirmation).

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin de config. |
| `--dry-run` | Affiche l'archive sélectionnée qui serait supprimée, sans supprimer. |

Comportement : liste les sauvegardes distantes, propose d'en choisir une, puis exige la saisie exacte du mot de confirmation — `DELETE` en anglais, `SUPPRIMER` en français — avant suppression. Fonctionne hors TTY via le prompt numérique.

### `vault doctor`

Diagnostique configuration, clé, stockage, prérequis base et fraîcheur des sauvegardes.

| Option | Description |
| --- | --- |
| `--config <chemin>` | Chemin de config. |
| `--json` | Sortie `{ "ok": boolean, "checks": [{ "id", "status", "details" }] }`. |

Contrôles :
- `config` : chargement et validation de `vault.config.json`.
- `encryption` : clé présente et valide (64 hex).
- `database` : `driver=none` OK ; fichier SQLite existant ; jeton Turso + `SELECT 1` ; binaire Postgres/MySQL (`pg_dump`/`mysqldump`) disponible avec `--version` + URL valide ; `mongodb` en échec (pas encore implémenté).
- `storage` : variables S3 requises présentes + `listObjects` réussi.
- `backup:database` / `backup:site` : âge de la dernière archive — OK ≤ 48 h, WARN 48–168 h, FAIL > 168 h ou absente.

Statuts : `[OK]`, `[WARN]`, `[FAIL]`. Code de sortie `0` si aucun contrôle en échec (avertissements tolérés), `1` sinon.

---

## 9. Menu interactif

Lancez `vault` sans argument. Commandes : `↑`/`↓` (ou `k`/`j`), `Entrée` pour valider, `q`, `Échap` ou `Ctrl-C` pour revenir/quitter. Sur stdin non-TTY, prompt numérique (`q` pour quitter).

| Entrée | Effet |
| --- | --- |
| Sauvegarde complète (DB + Fichiers) | `backup` avec cibles par défaut. |
| Sauvegarde Base de données seule | `backup --db-only`. |
| Sauvegarde Fichiers seuls | `backup --files-only`. |
| Simulation locale sans upload | `backup --skip-upload`. |
| Lister les sauvegardes distantes | `list`. |
| Vérifier intégrité distante | `verify` (daily). |
| Restaurer une sauvegarde | `restore --interactive` (guidé). |
| Purger selon rotation GFS | `prune`. |
| Supprimer une sauvegarde | `delete` (double confirmation). |
| Initialiser un projet | `init`. |
| Diagnostic | `doctor`. |
| Quitter | Sortie. |

Après chaque action ou erreur, le menu se redessine ; les erreurs affichent leur indication.

---

## 10. Arborescence de stockage & rotation GFS

Clés d'objets :

```text
<prefix><project>/
├── database/
│   ├── daily/db-YYYYMMDD-HHMM.<ext>.gz.enc
│   ├── weekly/db-YYYYMMDD-HHMM.<ext>.gz.enc
│   └── monthly/db-YYYYMMDD-HHMM.<ext>.gz.enc
└── site/
    ├── daily/site-YYYYMMDD-HHMM.tar.gz.enc
    ├── weekly/site-YYYYMMDD-HHMM.tar.gz.enc
    └── monthly/site-YYYYMMDD-HHMM.tar.gz.enc
```

- `<ext>` : `sqlite` (Turso/SQLite), `dump` (PostgreSQL), `sql` (MySQL).
- Horodatages en UTC (`YYYYMMDD-HHMM`).
- Paliers : `daily` systématique ; `weekly` le dimanche UTC ; `monthly` le 1er dimanche du mois UTC.
- Transport : un upload (`daily`) puis `CopyObject` serveur-side pour `weekly`/`monthly` ; un `LIST` par exécution de sauvegarde pour la rotation.
- Rétention par défaut : daily 7, weekly 4, monthly 3. La rotation supprime les archives les plus anciennes au-delà de la rétention, pour les kinds téléversés (ou les deux kinds pour `vault prune`).
- `--skip-rotation` désactive la suppression pour cette exécution ; `--skip-upload` ne touche jamais le stockage distant.

Exemple de lifecycle bucket : `infra/r2-lifecycle.json`.

---

## 11. Chiffrement & modèle de sécurité

- **Algorithme** : AES-256-GCM avec IV aléatoire de 12 octets et tag d'authentification de 16 octets par archive.
- **Format (`ABK1`)** : `MAGIC "ABK1" (4 octets) | IV (12) | AuthTag (16) | Ciphertext`.
- **Streaming** : chiffrement/déchiffrement par blocs ; l'AuthTag est écrit à l'offset 16 en fin de flux. Les archives `ABK1` historiques restent lisibles, et inversement.
- **Intégrité** : toute modification du chiffré/entête échoue immédiatement au contrôle GCM ; les sorties partielles sont supprimées en cas d'échec.
- **Compression** : gzip streaming (`VAULT_GZIP_LEVEL`, 1-9, défaut 6) avant chiffrement pour la base ; `tar -czf` avant chiffrement pour les fichiers.
- **Zero-knowledge** : S3 ne reçoit que des octets chiffrés. Aucun secret dans `vault.config.json` — uniquement des noms de variables d'environnement.
- **Exclusions par défaut** : `.git`, `node_modules`, `.svelte-kit`, `dist`, `build`, `.backups`, `.restore`, `graft`, `.env`, `.env.*`, `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite`, `.DS_Store`.
- **Sûreté de restauration** : extraction sûre dans `.restore/` par défaut ; `--apply` vers une base distante exige `--confirm-host` ; `delete` exige le mot exact ; les archives `tar.gz` contenant chemins absolus, `..`, séparateurs Windows ou liens symboliques/durs absolus ou remontants sont refusées.
- **Traçabilité** : événements de restauration ajoutés en JSONL dans `<out-dir>/audit.jsonl` (ou `--audit-log`), sans modifier le dépôt.

### Gestion de la clé de chiffrement

- Format : exactement 64 caractères hexadécimaux (32 octets). Générer avec `openssl rand -hex 32`.
- La stocker dans un gestionnaire de secrets et dans les secrets GitHub Actions (`VAULT_ENCRYPTION_KEY`). Sans elle, les archives sont indéchiffrables.
- Rotation : générer une nouvelle clé, lancer `vault backup` avec la nouvelle clé, puis supprimer les anciennes archives (via `vault delete` ou la rotation GFS). Conserver l'ancienne clé jusqu'à purge des anciennes archives.

---

## 12. Adaptateurs de bases de données

| Driver | `exportDump` | `verifyDump` | `restoreDump` | Extension |
| --- | --- | --- | --- | --- |
| `turso` | Export logique lecture seule via `@libsql/client` : schéma + lots de 500 lignes (`LIMIT/OFFSET`) vers un fichier SQLite local, contrôle des volumes par table. Distant : jeton requis ; `file:` fonctionne en local. | `PRAGMA integrity_check` + comptage tables/lignes. | Copie locale `file:` avec snapshot préalable ; distant : `--confirm-host <hôte>` requis, jeton, suppression/recréation des tables et insertions par lots de 200. | `sqlite` |
| `sqlite` | Export à chaud via `VACUUM INTO`, puis contrôle d'intégrité. | `PRAGMA integrity_check` + comptage tables/lignes. | Contrôle intégrité, snapshot préalable si cible existante, copie, suppression des `-wal`/`-shm` obsolètes. | `sqlite` |
| `postgres` | `pg_dump --format=custom --no-owner --no-acl --file=<out> <url>`, puis vérification. | `pg_restore --list` doit contenir au moins une entrée. | `pg_restore --clean --if-exists --no-owner --no-acl --dbname=<url> <file>` ; `--confirm-host` requis. | `dump` |
| `mysql` | `mysqldump --single-transaction --routines --triggers` avec `MYSQL_PWD` ; sortie écrite dans un fichier, puis validation SQL basique. | Fichier non vide contenant `CREATE TABLE`, `INSERT INTO` ou `SET @`. | Le client `mysql` injecte le fichier SQL ; `--confirm-host` requis. | `sql` |
| `mongodb` | Pas encore implémenté (roadmap v0.4) ; `init` ne le propose pas et backup/doctor signalent l'adaptateur prévu. | — | — | — |
| `none` | Ignoré. | — | — | — |

Notes :
- `database.urlEnv` vaut `DATABASE_URL` par défaut ; `init` choisit `TURSO_DATABASE_URL` pour `turso` et `DATABASE_URL` sinon.
- `--confirm-host` compare le `host` de `new URL(targetUrl)` — inclure le port s'il figure dans l'URL (ex. `db.example.com:27017` ou `db.example.com:5432`).
- Les dumps PostgreSQL/MySQL ne contiennent pas d'identifiants ; ils proviennent de l'URL/environnement.

---

## 13. Configuration d'un stockage compatible S3

Permissions minimales du bucket : `PutObject`, `GetObject`, `ListBucket`/`ListObjectsV2`, `DeleteObject`, `CopyObject` (même bucket).

### Cloudflare R2

```bash
S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
S3_BUCKET="my-backups"
S3_ACCESS_KEY_ID="<r2-access-key-id>"
S3_SECRET_ACCESS_KEY="<r2-secret-access-key>"
# storage.region reste "auto"
```
Créer un jeton API R2 limité au bucket de sauvegarde (Object Read & Write).

### AWS S3

`S3_ENDPOINT="https://s3.<region>.amazonaws.com"`, `S3_BUCKET`, clés, et `storage.region` = région du bucket (ex. `eu-west-3`).

### Backblaze B2 / Scaleway

Utiliser leur endpoint S3-compatible, région, bucket et clés applicatives/API.

### MinIO (local ou auto-hébergé)

```bash
docker compose -f docker-compose.dev.yml up -d
# API : http://127.0.0.1:9000 — Console : http://127.0.0.1:9001 (minioadmin/minioadmin)
S3_ENDPOINT="http://127.0.0.1:9000"
S3_BUCKET="vault-test"
S3_ACCESS_KEY_ID="minioadmin"
S3_SECRET_ACCESS_KEY="minioadmin"
```
Les endpoints locaux activent automatiquement le path-style. Utiliser `S3_FORCE_PATH_STYLE=true` pour les autres fournisseurs path-style uniquement.

---

## 14. Automatisation & CI

### Workflow GitHub Actions généré (`vault init --github-actions`)

Crée `.github/workflows/vault-backup.yml` :
- Planification quotidienne à 03:00 UTC (`cron: '0 3 * * *'`) et `workflow_dispatch`.
- Exécute `npx -y bulles-vault backup --ci` sur Node 22.
- Secrets attendus : `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VAULT_ENCRYPTION_KEY`, plus `DATABASE_URL` (et `TURSO_AUTH_TOKEN` pour Turso).

### Exemple cron

```cron
0 3 * * * cd /srv/my-app && vault backup --ci >> /var/log/vault-backup.log 2>&1
```

### Vérification en CI

```bash
vault verify --tier daily   # exit 3 alerte le pipeline sur échec d'intégrité
vault doctor --json         # diagnostic lisible par machine
vault list --json           # inventaire exploitable
```

Gardes typiques de pipeline :
- `backup --dry-run` avant tout changement de configuration.
- `verify --tier daily` planifié séparément pour détecter une corruption silencieuse.
- Traiter le code `3` comme une alerte ; `2` comme une invocation de pipeline cassée.

### Exercice de restauration automatisé

```bash
vault restore --tier daily --out-dir /tmp/vault-drill
# inspecter /tmp/vault-drill/<horodatage>/, puis nettoyer
```

---

## 15. Exercices de restauration & reprise après sinistre

Routine recommandée :

1. **Quotidien** : sauvegarde automatique + `vault doctor` alerte si pas de sauvegarde fraîche (> 48 h warn, > 7 jours fail).
2. **Hebdomadaire** : `vault verify --tier daily` et contrôle des tailles avec `vault list`.
3. **Mensuel** : exercice de restauration dans un dossier temporaire via `vault restore --tier monthly --out-dir /tmp/drill` ; inspecter les fichiers extraits et le journal d'intégrité DB.
4. **Sinistre** : suivre `docs/fr/RUNBOOK.md` :
   - Restauration sûre d'abord (`vault restore --tier <tier>`), inspection dans `.restore/<horodatage>/`.
   - Application à la cible seulement après inspection : `vault restore --tier <tier> --apply --confirm-host <hôte>`.
   - Conserver le journal d'audit (`<out-dir>/audit.jsonl`) comme preuve.

Récupération hors ligne : le CLI n'a besoin que d'un accès réseau au bucket S3 et à la base (pour `--apply` distant) ; le serveur applicatif peut être totalement arrêté.

---

## 16. Codes de sortie & sorties JSON

- Codes de sortie : voir section 7.
- `vault list --json` : tableau de `{ key, kind, tier, stamp, size, lastModified }`.
- `vault doctor --json` : `{ ok, checks: [{ id, status: "ok"|"warn"|"fail", details }] }`.
- Journal d'audit : JSON Lines, un objet par restauration avec `timestamp`, `project`, `tier`, `date`, `apply`, `restoreDir`, `entries`.

---

## 17. Répertoires locaux du projet

| Chemin | Rôle |
| --- | --- |
| `vault.config.json` | Configuration du projet (aucun secret). |
| `.env.prod`, `.env` | Fichiers d'env optionnels chargés au démarrage (l'env existant gagne). |
| `.backups/` | Archives locales temporaires pendant `backup` ; conservées avec `--skip-upload`. |
| `.restore/` | Sortie de restauration sûre (`<horodatage>/`) et `audit.jsonl` par défaut. |

`.backups` et `.restore` sont exclus des sauvegardes de fichiers par défaut.

---

## 18. Dépannage

| Symptôme | Cause / solution |
| --- | --- |
| `Configuration introuvable : ...` | Pas de `vault.config.json` dans le cwd ; lancer `vault init` ou passer `--config <chemin>`. |
| `Configuration invalide (...)` | Validation Zod échouée (projet non kebab-case, driver/rétention invalide) ; corriger les champs listés. |
| `Clé de chiffrement absente : définissez VAULT_ENCRYPTION_KEY` | Exporter la clé 64 hex ou définir la variable nommée par `encryption.keyEnv`. |
| `Clé de chiffrement invalide : 64 caractères hexadécimaux requis` | Régénérer avec `openssl rand -hex 32`. |
| `Variables S3/R2 manquantes : ...` | Exporter `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (ou fallback `R2_BACKUP_*`). |
| `Option inconnue pour "backup" : --tierr` (exit 2) | Faute de frappe ; lancer `vault backup --help`. |
| `verify` sort 3 | Mauvaise clé, archive corrompue, échec d'intégrité ou aucune archive pour le palier demandé. Vérifier `vault list --kind ...`. |
| `Confirmation hôte requise pour restaurer vers <hôte>` | Ajouter `--confirm-host <hôte>` correspondant au `host` de l'URL (port inclus si spécifié). |
| `Binaire pg_dump introuvable` / `mysqldump` | Installer les outils clients PostgreSQL/MySQL dans le `PATH` (aussi signalé par `vault doctor`). |
| `tar` échoue en backup/restore | Les fonctions fichiers nécessitent un `tar` de type Unix ; éviter les caractères non supportés dans les motifs. |
| `Archive refusée — traversée de chemin...` | L'archive `tar.gz` contient des chemins/liens dangereux ; ne pas extraire, analyser la source. |
| `Aucune sauvegarde DB trouvée (tier=...)` | Palier/date sans archive ; vérifier `vault list --kind database` et choisir `--tier`/`--date`. |
| Requêtes S3 en échec sur MinIO | Vérifier l'endpoint `http://` et le path-style (auto pour localhost ; sinon `S3_FORCE_PATH_STYLE=true`). |
| Sortie toujours en anglais avec `VAULT_LANG=fr` | `--lang en` passé ou variable non exportée ; priorité `--lang` > `VAULT_LANG` > `en`. |
| `doctor` signale `en retard` | Dernière sauvegarde > 48 h ; vérifier cron/CI. `FAIL` après 7 jours ou archive absente. |

---

## 19. FAQ

**Bulles Vault a-t-il besoin que le serveur applicatif soit en ligne ?**
Non. Il dialogue directement avec le bucket S3-compatible et (pour `--apply`) avec la base.

**Où sont stockées les sauvegardes ?**
Sous `<storage.prefix><project>/{database,site}/{daily,weekly,monthly}/` dans votre bucket.

**Peut-on sauvegarder seulement les fichiers ou seulement la base ?**
Oui : `--files-only` / `--db-only`, ou `database.driver: "none"` / `files.enabled: false`.

**Que fait `--skip-upload` ?**
Compresse, chiffre et écrit des archives locales dans `.backups` (défaut) sans accès S3 ni rotation ; si aucune clé n'est définie, une clé de simulation est utilisée avec avertissement.

**`--dry-run` est-il identique à `--skip-upload` ?**
Non. `--dry-run` n'écrit rien et ne téléverse rien ; il affiche seulement le plan et la rotation prévisionnelle (si les identifiants S3 sont disponibles).

**Peut-on restaurer sans toucher la production ?**
Oui, c'est le défaut : extraction dans `.restore/<horodatage>/` avec vérification d'intégrité.

**Comment faire tourner la clé de chiffrement ?**
Lancer une sauvegarde avec la nouvelle clé, attendre la purge des anciennes archives ou les supprimer avec `vault delete`, puis écarter l'ancienne clé.

**Où est l'historique des restaurations ?**
Dans `<out-dir>/audit.jsonl` (défaut `.restore/audit.jsonl`), surchargeable via `--audit-log` ; `docs/RUNBOOK.md` n'est jamais modifié.

**Le CLI contient-il des secrets dans `vault.config.json` ?**
Non — uniquement des noms de variables d'environnement. Garder clés/jetons dans l'environnement ou un gestionnaire de secrets.

**Quelles langues sont supportées ?**
Anglais (défaut) et français (`--lang fr` ou `VAULT_LANG=fr`), pour les messages CLI, l'aide, le menu interactif et les erreurs.

---

## 20. Tests & développement

```bash
npm ci
npm run check         # Biome lint + typecheck + Vitest + build tsup
npm run lint          # vérification lint/format Biome
npm run format        # formatage Biome --write
npm run test          # tests unitaires (test MinIO ignoré sans endpoint)
npm run test:minio    # test d'intégration S3 réel
```

Intégration MinIO locale :
```bash
docker compose -f docker-compose.dev.yml up -d
VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio
docker compose -f docker-compose.dev.yml down
```
Variables optionnelles : `VAULT_IT_S3_BUCKET` (défaut `vault-test`), `VAULT_IT_S3_ACCESS_KEY_ID` / `VAULT_IT_S3_SECRET_ACCESS_KEY` (défaut `minioadmin`).

CI : `.github/workflows/ci.yml` exécute lint/typecheck/tests/build sur Ubuntu Node 20/22 + macOS Node 22 et un job d'intégration MinIO ; `.github/workflows/release.yml` publie sur tag `v*` (`npm publish` si `NPM_TOKEN` existe, plus GitHub Release).

---

## 21. Index de la documentation

- [README.fr.md](README.fr.md) — aperçu rapide
- [docs/fr/CADRAGE.md](docs/fr/CADRAGE.md) — cadrage & problème
- [docs/fr/BLUEPRINT.md](docs/fr/BLUEPRINT.md) — stack technique & architecture
- [docs/fr/ARCHITECTURE.md](docs/fr/ARCHITECTURE.md) — flux backup/restore & modules
- [docs/fr/R2_STORAGE.md](docs/fr/R2_STORAGE.md) — arborescence objet & rotation GFS
- [docs/fr/STANDARD_SAUVEGARDE.md](docs/fr/STANDARD_SAUVEGARDE.md) — checklist d'intégration projet
- [docs/fr/SECURITY.md](docs/fr/SECURITY.md) & [docs/fr/THREAT_MODEL.md](docs/fr/THREAT_MODEL.md) — sécurité & STRIDE
- [docs/fr/RUNBOOK.md](docs/fr/RUNBOOK.md) — exploitation & incidents
- [docs/fr/ROADMAP.md](docs/fr/ROADMAP.md) — feuille de route
- [docs/fr/specs/README.md](docs/fr/specs/README.md) — `SPEC-001` à `SPEC-003`
- [CHANGELOG.fr.md](CHANGELOG.fr.md) — historique des versions
- [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md) — guide de contribution

Documentation anglaise (principale) : [USER GUIDE.md](<USER GUIDE.md>) · [README.md](README.md) · [docs/](docs/).
