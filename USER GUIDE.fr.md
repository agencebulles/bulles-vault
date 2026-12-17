# Bulles Vault — Guide utilisateur

> [English](<USER GUIDE.md>) | Français

Guide complet et exhaustif pour installer, configurer, exploiter et dépanner **Bulles Vault** — un CLI open source autonome pour sauvegarder, chiffrer (AES-256-GCM), vérifier et restaurer bases de données et fichiers vers tout stockage compatible S3.

---

## Sommaire

1. [Vue d'ensemble & fonctionnalités](#1-vue-densemble--fonctionnalités)
2. [Fournisseurs supportés & compatibilité](#2-fournisseurs-supportés--compatibilité)
3. [Prérequis](#3-prérequis)
4. [Installation](#4-installation)
5. [Démarrage rapide (5 minutes)](#5-démarrage-rapide-5-minutes)
6. [Brancher un projet (onboarding)](#6-brancher-un-projet-onboarding)
7. [Scénarios d'utilisation](#7-scénarios-dutilisation)
8. [Référence de configuration (`vault.config.json`)](#8-référence-de-configuration-vaultconfigjson)
9. [Variables d'environnement](#9-variables-denvironnement)
10. [Référence CLI — comportement global](#10-référence-cli--comportement-global)
11. [Référence CLI — commandes](#11-référence-cli--commandes)
12. [Menu interactif](#12-menu-interactif)
13. [Arborescence de stockage & rotation GFS](#13-arborescence-de-stockage--rotation-gfs)
14. [Chiffrement & modèle de sécurité](#14-chiffrement--modèle-de-sécurité)
15. [Adaptateurs de bases de données](#15-adaptateurs-de-bases-de-données)
16. [Configuration d'un stockage compatible S3](#16-configuration-dun-stockage-compatible-s3)
17. [Automatisation & CI](#17-automatisation--ci)
18. [Exercices de restauration & reprise après sinistre](#18-exercices-de-restauration--reprise-après-sinistre)
19. [Codes de sortie & sorties JSON](#19-codes-de-sortie--sorties-json)
20. [Répertoires locaux du projet](#20-répertoires-locaux-du-projet)
21. [Dépannage](#21-dépannage)
22. [FAQ](#22-faq)
23. [Tests & développement](#23-tests--développement)
24. [Index de la documentation](#24-index-de-la-documentation)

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

## 2. Fournisseurs supportés & compatibilité

### Bases de données

| Driver | Statut | Prérequis | Mécanisme export / restauration |
| --- | --- | --- | --- |
| `turso` | Supporté | `@libsql/client` (inclus) ; URL distante `libsql://` + jeton, ou chemin local `file:` | Export logique lecture seule vers un fichier SQLite local (schéma + lots de 500 lignes + contrôle des volumes) ; `PRAGMA integrity_check` |
| `sqlite` | Supporté | Chemin local/attaché `file:` ou chemin simple | Export à chaud via `VACUUM INTO` ; `PRAGMA integrity_check` ; snapshot préalable |
| `postgres` | Supporté | `pg_dump` et `pg_restore` dans le `PATH` | `pg_dump --format=custom` ; vérification `pg_restore --list` ; restauration `pg_restore --clean --if-exists` |
| `mysql` / `mariadb` | Supporté | `mysqldump` et `mysql` dans le `PATH` | `mysqldump --single-transaction --routines --triggers` ; validation SQL basique ; restauration via le client `mysql` |
| `mongodb` | Prévu (v0.4, pas encore utilisable) | `mongodump` / `mongorestore` (non implémenté) | Indisponible : `init` ne le propose pas ; `backup`/`doctor` le signalent comme prévu |
| `none` | Supporté | Aucun | Mode fichiers uniquement |

### Fournisseurs de stockage

`storage.driver` vaut actuellement uniquement `"s3"`. Sont acceptés tous les stockages objet compatibles S3 :

| Fournisseur | Statut | Notes |
| --- | --- | --- |
| Cloudflare R2 | Supporté | `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`, `region: "auto"`, egress nul sur R2 |
| AWS S3 | Supporté | `S3_ENDPOINT` = endpoint régional S3 et `storage.region` = région du bucket |
| Backblaze B2 | Supporté (API S3-compatible) | Endpoint S3 B2, région, key ID et application key |
| Scaleway Object Storage | Supporté (API S3-compatible) | Endpoint/région S3 Scaleway et clés API |
| MinIO (local/auto-hébergé) | Supporté | Path-style automatique pour les endpoints locaux ; `docker-compose.dev.yml` fourni |
| Tout autre service S3-compatible | Supporté | Activer `S3_FORCE_PATH_STYLE=true` si le fournisseur exige le path-style |

Non supporté comme driver de stockage aujourd'hui : SFTP/FTP, Google Drive, Azure Blob natif, disque local comme stockage distant (le CLI n'écrit que des archives locales temporaires). Les anciennes variables `R2_BACKUP_*` restent acceptées en fallback.

### Autres notes de compatibilité

- **Runtime** : Node.js 20+ sous Linux et macOS ; `tar` (avec gzip) requis pour les archives de fichiers ; Windows non supporté pour l'archivage de fichiers (l'usage base de données seule peut fonctionner si les outils externes existent).
- **Automatisation** : GitHub Actions (générateur de workflow inclus), cron, systemd timers ou tout runner CI avec Node 20+.
- **Chiffrement** : AES-256-GCM intégré (`ABK1`) ; pas d'intégration KMS externe pour l'instant.
- **Notifications** : non incluses pour l'instant (webhooks prévus en v0.4).

---

## 3. Prérequis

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

## 4. Installation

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

## 5. Démarrage rapide (5 minutes)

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

## 6. Brancher un projet (onboarding)

Ces étapes s'appliquent à tout projet existant (racine du dépôt) ; la même procédure convient à un nouveau projet.

### 6.1 Vérification des prérequis

```bash
node --version          # doit être >= 20
tar --version           # requis pour sauvegarde/restauration de fichiers
pg_dump --version       # uniquement pour postgres
mysqldump --version     # uniquement pour mysql/mariadb
```

### 6.2 Étape 1 — créer `vault.config.json`

Assistant interactif :

```bash
npx bulles-vault init
```

Non interactif (CI/bootstrap) :

```bash
npx bulles-vault init --yes --project mon-projet --driver postgres --github-actions
```

Ou écrire `vault.config.json` manuellement à la racine du dépôt (voir section 8 pour chaque champ). Le fichier ne contient **aucun secret** — uniquement des noms de variables d'environnement — et doit être commité dans Git.

### 6.3 Étape 2 — configurer l'environnement base de données

Choisir le driver et exporter les variables (ou les placer dans `.env` / `.env.prod`, les deux sont chargés automatiquement) :

| Driver | Variables |
| --- | --- |
| `turso` (distant) | `TURSO_DATABASE_URL=libsql://<db>.turso.io`, `TURSO_AUTH_TOKEN=<token>` (`database.tokenEnv` vaut `TURSO_AUTH_TOKEN` par défaut) |
| `turso` (fichier local) | `TURSO_DATABASE_URL=file:/chemin/absolu/app.db` (pas de jeton requis) |
| `sqlite` | `DATABASE_URL=file:/chemin/absolu/app.db` (ou chemin simple dans `urlEnv`) |
| `postgres` | `DATABASE_URL=postgres://user:password@host:5432/database` |
| `mysql` / `mariadb` | `DATABASE_URL=mysql://user:password@host:3306/database` |
| `none` | Aucune variable ; `"database": { "driver": "none" }` et `"files": { "enabled": true }` |

Les URLs effectives sont contrôlées par `vault doctor` (Turso exécute `SELECT 1` ; Postgres/MySQL vérifient le binaire client et le format d'URL).

### 6.4 Étape 3 — configurer les identifiants de stockage

1. Créer un bucket privé dédié aux sauvegardes.
2. Créer une clé/un jeton limité à ce bucket avec les permissions put/get/list/delete/copy.
3. Exporter les quatre variables :

```bash
export S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"   # ou URI AWS/B2/Scaleway/MinIO
export S3_BUCKET="mon-projet-backups"
export S3_ACCESS_KEY_ID="..."
export S3_SECRET_ACCESS_KEY="..."
```

Optionnel : `S3_FORCE_PATH_STYLE=true` pour les fournisseurs path-style uniquement ; les hôtes locaux (`localhost`, `127.0.0.1`, `host.docker.internal`, `*.localhost`) l'activent automatiquement. Pour utiliser d'autres noms de variables, modifier `storage.*Env` dans `vault.config.json`.

### 6.5 Étape 4 — créer et stocker la clé de chiffrement

```bash
export VAULT_ENCRYPTION_KEY="$(openssl rand -hex 32)"
```

- Ou utiliser la clé affichée par `vault init`.
- La stocker dans votre gestionnaire de mots de passe et dans les secrets CI (`VAULT_ENCRYPTION_KEY`).
- Ne jamais la commiter ; `vault.config.json` ne cite que le nom de la variable (`encryption.keyEnv`).
- Sans cette clé, aucune sauvegarde réelle n'est possible (sauf simulation `--skip-upload`) et aucune archive n'est déchiffrable.

### 6.6 Étape 5 — protéger le dépôt

S'assurer que `.gitignore` contient les artefacts locaux et secrets (`vault.config.json` reste versionné) :

```gitignore
.backups/
.restore/
.env
.env.*
!.env.example
```

### 6.7 Étape 6 — valider avant d'automatiser

```bash
vault doctor                      # contrôle config, clé, accès S3, DB, fraîcheur des sauvegardes
vault backup --dry-run            # affiche cibles, clés GFS, rotation prévisionnelle
vault backup --skip-upload        # optionnel : archive locale chiffrée seule, aucun appel cloud
vault backup --ci                 # première sauvegarde réelle
vault list                        # inventaire
vault verify --tier daily         # téléchargement + déchiffrement + contrôle d'intégrité
vault restore --tier daily --out-dir /tmp/vault-drill   # exercice de restauration (mode sûr)
```

Résultat attendu : `doctor` sans `[FAIL]`, `backup` affiche les clés téléversées, `verify` sort 0, et `/tmp/vault-drill/<horodatage>/` contient la base extraite et/ou le dossier `site/`. Supprimer le dossier d'exercice ensuite.

### 6.8 Étape 7 — automatiser les sauvegardes

- **GitHub Actions** : `vault init --github-actions` crée `.github/workflows/vault-backup.yml` (quotidien 03:00 UTC + manuel). Ajouter les secrets du dépôt : `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VAULT_ENCRYPTION_KEY`, `DATABASE_URL` (plus `TURSO_AUTH_TOKEN` pour Turso).
- **Cron** sur un serveur :
  ```cron
  0 3 * * * cd /srv/mon-app && vault backup --ci >> /var/log/vault-backup.log 2>&1
  ```
- **Vérification planifiée séparée** (recommandé chaque semaine) : `vault verify --tier daily` ; le code `3` doit déclencher une alerte.
- **Supervision de fraîcheur** : `vault doctor --json` expose `ok` et par contrôle `status`/`details` pour les tableaux de bord.

### 6.9 Étape 8 — checklist de fin d'intégration

- [ ] `vault.config.json` commité à la racine du dépôt.
- [ ] Variables d'environnement base définies en local et en CI.
- [ ] Bucket S3/R2 + identifiants à privilèges minimaux configurés.
- [ ] `VAULT_ENCRYPTION_KEY` stockée dans le gestionnaire de secrets et les secrets CI.
- [ ] `.gitignore` couvre `.backups/`, `.restore/`, `.env*`.
- [ ] `vault doctor` ne renvoie aucun échec.
- [ ] Première sauvegarde téléversée et listée (`vault list`).
- [ ] `vault verify --tier daily` réussi.
- [ ] Exercice de restauration sûre effectué et inspecté.
- [ ] Automatisation (cron/GitHub Actions) active, avec alerte sur les codes de sortie `verify`/`backup`.
- [ ] L'équipe connaît la procédure de restauration d'urgence (`docs/fr/RUNBOOK.md`).

### 6.10 Plusieurs projets et environnements

- Chaque projet nécessite un `project` **unique** ; les clés d'objets sont isolées sous `<prefix><project>/...`, plusieurs projets peuvent donc partager un même bucket sans collision.
- Pour staging vs production, préférer des configs et/ou des noms de projets distincts (ex. `mon-saas-staging`, `mon-saas-prod`), sélectionnés via `--config vault.prod.config.json` ; `vault` charge `.env.prod` avant `.env` depuis le répertoire courant.
- `vault list`, `verify`, `restore`, `prune`, `delete` et `doctor` n'agissent que sur l'espace de noms du `project` configuré.
- Changer `project` plus tard laisse les anciennes archives sous l'ancien espace de noms ; les migrer volontairement ou utiliser l'ancienne config pour `list`/`restore`.

### 6.11 Ajouter ou changer de base plus tard

- Modifier `vault.config.json` (`database.driver`, `urlEnv`/`tokenEnv`), puis lancer `vault doctor` et `vault backup --dry-run`.
- En changeant de driver, les extensions d'archive changent (`sqlite`, `dump`, `sql`) ; la rotation GFS ignore les clés dont le kind/l'extension ne correspond pas, les anciennes archives restent donc listables et restaurables avec l'ancienne config si besoin.

---

## 7. Scénarios d'utilisation

Exemples de bout en bout pour les cas courants. Adapter noms de projets, buckets et identifiants.

### Scénario A — SaaS solo sur Turso + Cloudflare R2 (sauvegarde cloud quotidienne)

**But** : sauvegarde quotidienne chiffrée d'une base Turso et des fichiers du projet, vérifiée chaque semaine.

```bash
# Configuration initiale à la racine du dépôt
npx bulles-vault init --project mon-saas --driver turso --github-actions
export S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
export S3_BUCKET="mon-saas-backups"
export S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..."
export TURSO_DATABASE_URL="libsql://mon-saas-xxx.turso.io"
export TURSO_AUTH_TOKEN="..."
export VAULT_ENCRYPTION_KEY="<64-hex>"

# Validation
npx bulles-vault doctor
npx bulles-vault backup --dry-run

# Première sauvegarde + vérification
npx bulles-vault backup --ci
npx bulles-vault list --json
npx bulles-vault verify --tier daily
```

- **Quotidien** : le workflow GitHub Actions généré par `init --github-actions` (cron 03:00 UTC) exécute `npx -y bulles-vault backup --ci` avec les secrets du dépôt.
- **Contrôle hebdomadaire** : lancer `vault verify --tier daily` ; le code `3` alerte.
- **Exercice de restauration** : `vault restore --tier weekly --out-dir /tmp/drill` → inspecter la sortie sous `/tmp/drill/<horodatage>/`, vérifier la ligne d'intégrité DB dans le journal.
- **Récupération réelle** : `vault restore --tier daily --apply --confirm-host <hôte-turso>` requiert `TURSO_AUTH_TOKEN` et l'hôte exact dans `--confirm-host` ; extraction sûre + restauration DB sont journalisées dans `.restore/audit.jsonl`.

### Scénario B — PostgreSQL auto-hébergé + AWS S3 (nuit + checkpoint pré-déploiement)

**But** : dumps PostgreSQL chiffrés chaque nuit avec rétention évolutive et point de contrôle avant déploiement.

```bash
npx bulles-vault init --yes --project shop-api --driver postgres
# vault.config.json : database.urlEnv = DATABASE_URL, files.enabled = true

export DATABASE_URL="postgres://shop:secret@db.internal:5432/shop"
export S3_ENDPOINT="https://s3.eu-west-3.amazonaws.com"
export S3_BUCKET="shop-api-backups"
export S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..."
export VAULT_ENCRYPTION_KEY="<64-hex>"
```

- **Cron nocturne** : `0 3 * * * cd /srv/shop-api && vault backup --ci --db-only >> /var/log/vault.log 2>&1` — base uniquement, dumps rapides via `pg_dump --format=custom`.
- **Avant chaque déploiement** : `vault backup --ci --db-only` (les stamps quotidiens sont à la minute ; éviter deux exécutions dans la même minute si vous comptez sur des stamps distincts) ou sauvegarde complète manuelle via le menu interactif.
- **Restauration vers staging** : `vault restore --tier daily --apply --confirm-host staging-db.example.com:5432` (extraction sûre d'abord ; `pg_restore --clean --if-exists` réécrit staging).
- **Urgence production** : restauration sûre sans `--apply`, inspection du fichier `.restore/<horodatage>/db-<stamp>.dump`, validation `pg_restore --list`, puis application avec `--confirm-host prod-db.example.com:5432` après approbation.

### Scénario C — MySQL/MariaDB + fichiers (sauvegarde et récupération complète de site)

**But** : sauvegarder une base MySQL (ex. CMS, WordPress, Laravel) et les fichiers du site, puis récupérer sur un nouveau serveur.

```bash
npx bulles-vault init --project site-web --driver mysql
export DATABASE_URL="mysql://siteuser:pass@127.0.0.1:3306/site"
export S3_ENDPOINT="https://s3.fr-par.scw.cloud"   # exemple Scaleway
export S3_BUCKET="site-web-backups"
export S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..."
export VAULT_ENCRYPTION_KEY="<64-hex>"

npx bulles-vault doctor
npx bulles-vault backup --ci
npx bulles-vault verify --tier daily
```

- **Reprise après sinistre** : `vault restore --tier daily --out-dir /restore` → `.restore/<stamp>/db-<stamp>.sql` (SQL vérifié) et `.restore/<stamp>/site/` (fichiers extraits). Inspecter, déplacer `site/` dans le web root, puis importer le SQL manuellement ou lancer `vault restore --tier daily --apply --confirm-host 127.0.0.1:3306` pour le charger avec le client `mysql` configuré.
- **Exclure caches/dossiers d'uploads** : ajouter des motifs dans `files.exclude` (ex. `var/cache`, `wp-content/cache`) tout en gardant la config versionnée.

### Scénario D — Répétition locale de bout en bout avec MinIO (sans compte cloud)

**But** : tester tout le pipeline hors ligne (upload, GFS, verify, restore, delete) avant d'utiliser un vrai bucket.

```bash
docker compose -f docker-compose.dev.yml up -d
export S3_ENDPOINT="http://127.0.0.1:9000"
export S3_BUCKET="vault-test"
export S3_ACCESS_KEY_ID="minioadmin"
export S3_SECRET_ACCESS_KEY="minioadmin"
export VAULT_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export DATABASE_URL="file:$PWD/local.sqlite"   # ou none / fichiers seuls

npx bulles-vault init --yes --project local-demo --driver sqlite
npx bulles-vault doctor
npx bulles-vault backup --ci
npx bulles-vault verify --tier daily
npx bulles-vault restore --tier daily
npx bulles-vault list
npx bulles-vault delete          # interactif : choisir l'archive, taper SUPPRIMER
docker compose -f docker-compose.dev.yml down
```

- Console MinIO : http://127.0.0.1:9001 (`minioadmin` / `minioadmin`).
- Le path-style est activé automatiquement pour les endpoints localhost.
- Pour les tests d'intégration : `VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio`.

### Scénario E — Site statique (fichiers seuls, sans base)

```bash
npx bulles-vault init --yes --project mon-site --driver none
# s'assurer que "files": { "enabled": true, "include": ["."], "exclude": [...DEFAULT_EXCLUDES] }
npx bulles-vault backup --ci --files-only
```

- Seules les archives `site` sont créées sous `<prefix><project>/site/...`.
- La restauration extrait le site dans `.restore/<horodatage>/site/` ; copier dans le web root Nginx/Caddy après inspection.
- `vault verify --tier daily` valide la structure `tar -tzf` et refuse les chemins dangereux.

### Scénario F — Réponse à incident quand les données de production sont corrompues

**But** : restaurer le dernier état exploitable de la base avec un risque minimal.

```bash
# 1. Inventaire et vérification des dernières archives (lecture seule)
npx bulles-vault list --kind database
npx bulles-vault verify --tier daily

# 2. Restauration sûre et inspection (aucune écriture prod)
npx bulles-vault restore --tier daily --out-dir /var/restores/incident-2026-12-17
ls -la /var/restores/incident-2026-12-17/<horodatage>/
cat /var/restores/incident-2026-12-17/audit.jsonl

# 3. Si la dernière quotidienne est mauvaise, choisir une date/palier plus ancien
npx bulles-vault restore --tier weekly --date 20261213 --out-dir /var/restores/incident-2026-12-17

# 4. Appliquer en production seulement après validation et accord
npx bulles-vault restore --tier daily --apply --confirm-host prod-db.example.com:5432
```

- Chaque restauration réussie ajoute une ligne JSONL (`restoreDir`, `entries`, `apply`), conservant les preuves pour le post-mortem.
- Si `verify` échoue en code `3`, essayer un autre palier/date, contrôler la clé de chiffrement et inspecter la taille/métadonnées de l'objet S3.
- Après récupération, lancer une nouvelle `vault backup --ci` et confirmer que `vault doctor` affiche une sauvegarde fraîche.

### Scénario G — Porte de vérification en CI

**But** : détecter une configuration cassée ou une archive corrompue dans un pipeline.

```yaml
# extrait de job CI personnalisé (une fois les secrets configurés)
- run: npx bulles-vault doctor --json > doctor.json
- run: npx bulles-vault backup --dry-run
- run: npx bulles-vault verify --tier daily   # fait échouer le pipeline avec exit 3
```

- `backup --dry-run` valide config, cibles et (si l'env S3 est présent) affiche la rotation prévisionnelle sans effet de bord.
- Codes de sortie de `verify` : `0` valide, `3` échec intégrité/déchiffrement/archive, `1` erreur d'exécution, `2` mauvaise invocation.
- Exploiter `doctor --json` (`checks[].status`) pour les tableaux de bord ou alertes.

### Scénario H — Plusieurs projets partageant un bucket

```text
backups/
├── mon-saas/        (project: mon-saas)
├── shop-api/        (project: shop-api)
└── mon-site/        (project: mon-site)
```

- Lancer chaque projet avec son propre `vault.config.json` (racine de chaque dépôt) et son propre `project` ; les clés ne se chevauchent jamais.
- `list`, `verify`, `restore`, `prune`, `delete`, `doctor` ne lisent que les clés sous `<prefix><project>/`.
- Utiliser un préfixe par environnement pour une séparation physique (`"prefix": "prod/"`, `"prefix": "staging/"`) dans des configs distinctes sélectionnées via `--config`.
- Politique bucket : limiter le jeton au bucket (et éventuellement au préfixe) avec uniquement les permissions objet read/write/list/delete.

---

## 8. Référence de configuration (`vault.config.json`)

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

## 9. Variables d'environnement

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

## 10. Référence CLI — comportement global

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

## 11. Référence CLI — commandes

### `vault` (sans commande)

Lance le menu interactif (voir section 12).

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

## 12. Menu interactif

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

## 13. Arborescence de stockage & rotation GFS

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

## 14. Chiffrement & modèle de sécurité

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

## 15. Adaptateurs de bases de données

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

## 16. Configuration d'un stockage compatible S3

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

## 17. Automatisation & CI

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

## 18. Exercices de restauration & reprise après sinistre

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

## 19. Codes de sortie & sorties JSON

- Codes de sortie : voir section 10.
- `vault list --json` : tableau de `{ key, kind, tier, stamp, size, lastModified }`.
- `vault doctor --json` : `{ ok, checks: [{ id, status: "ok"|"warn"|"fail", details }] }`.
- Journal d'audit : JSON Lines, un objet par restauration avec `timestamp`, `project`, `tier`, `date`, `apply`, `restoreDir`, `entries`.

---

## 20. Répertoires locaux du projet

| Chemin | Rôle |
| --- | --- |
| `vault.config.json` | Configuration du projet (aucun secret). |
| `.env.prod`, `.env` | Fichiers d'env optionnels chargés au démarrage (l'env existant gagne). |
| `.backups/` | Archives locales temporaires pendant `backup` ; conservées avec `--skip-upload`. |
| `.restore/` | Sortie de restauration sûre (`<horodatage>/`) et `audit.jsonl` par défaut. |

`.backups` et `.restore` sont exclus des sauvegardes de fichiers par défaut.

---

## 21. Dépannage

### Commandes de diagnostic rapide

```bash
vault --version
vault doctor                    # contrôles de santé + fraîcheur
vault doctor --json             # diagnostic lisible par machine
vault backup --dry-run          # valide config/cibles sans effet de bord
vault list --json               # inventaire distant
vault <commande> --help         # options et défauts exacts
```

### Erreurs de configuration & CLI

| Symptôme / message | Cause | Solution |
| --- | --- | --- |
| `Configuration introuvable : /chemin/vault.config.json. Exécutez "vault init" pour l'initialiser.` | Pas de config dans le répertoire courant (ou mauvais chemin `--config`). | Lancer `vault init` à la racine du projet ou passer `--config <chemin>`. |
| `Configuration invalide (/chemin) :` suivi de la liste | Validation Zod échouée (projet non kebab-case, driver/rétention invalide). | Corriger les champs listés ; le projet doit respecter `^[a-z0-9]+(?:-[a-z0-9]+)*$`. |
| `Commande inconnue : xyz` (exit 2) | Sous-commande inconnue. | Utiliser `vault --help` ; commandes : `init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`, `doctor`. |
| `Option inconnue pour "backup" : --tierr` (exit 2) | Faute de frappe ou option non supportée par la commande. | Lancer `vault backup --help`. |
| `Valeur manquante pour --tier` / `Valeur invalide pour --tier : "hourly"` (exit 2) | Option attendant une valeur (`daily\|weekly\|monthly`). | `--tier daily` ou `--tier=weekly`. |
| `Argument inattendu : foo` (exit 2) | Les arguments positionnels ne sont pas acceptés. | Utiliser les options documentées ; voir l'aide de la commande. |
| `Options incompatibles : --db-only et --files-only` | Options `backup` conflictuelles. | Choisir un sélecteur (`--db-only` ou `--files-only`) ; de même `--dry-run` + `--skip-upload` sont exclusifs. |
| `Langue invalide "de"` (exit 2) | `--lang` n'accepte que `en` ou `fr`. | Utiliser `--lang fr` / `--lang en` ou `VAULT_LANG`. |
| `doctor` affiche `[FAIL] config` | Config absente/invalide. | Idem erreurs de configuration ci-dessus. |

### Erreurs d'identifiants & chiffrement

| Symptôme / message | Cause | Solution |
| --- | --- | --- |
| `Clé de chiffrement absente : définissez VAULT_ENCRYPTION_KEY` (ou le nom de `encryption.keyEnv`) | Variable de clé non exportée. | Exporter la clé 64 hex ou renommer `encryption.keyEnv`. Le fallback `BACKUP_ENCRYPTION_KEY` est aussi accepté. |
| `Clé de chiffrement invalide : 64 caractères hexadécimaux requis (32 octets, ex. openssl rand -hex 32)` | Mauvaise longueur/caractères (guillemets, retour ligne, non-hex). | Générer avec `openssl rand -hex 32` ; stocker sans espaces autour. |
| `Archive refusée — ...` pendant restore/verify ou `Archive non reconnue ou corrompue (en-tête ABK1 absent)` | Mauvaise clé, téléchargement tronqué/corrompu ou objet non Bulles Vault à cette clé. | Confirmer la bonne clé ; réessayer le téléchargement ; contrôler la taille via `vault list` ; tester un autre palier/date. |
| `doctor` affiche `[FAIL] encryption` | Clé absente ou format invalide. | Exporter une clé valide ; vérifier le chargement `.env` depuis le répertoire courant. |
| Backup réussi mais restore impossible à déchiffrer | Clé tournée ou archives d'un autre environnement. | Utiliser la clé d'origine pour les anciennes archives ; garder les anciennes clés jusqu'à purge. |
| `VAULT_GZIP_LEVEL invalide` / `Invalid VAULT_GZIP_LEVEL: "0"` | Valeur hors 1-9 ou non entière. | Mettre 1-9 ou retirer la variable (défaut 6). |

### Erreurs de stockage (S3 / R2 / MinIO)

| Symptôme / message | Cause | Solution |
| --- | --- | --- |
| `Variables S3/R2 manquantes : S3_ENDPOINT, S3_BUCKET, ...` | Une ou plusieurs variables S3 absentes (ou renommées dans `storage.*Env`). | Exporter les quatre variables (ou aligner les noms dans la config). Les `R2_BACKUP_*` restent acceptées en fallback. |
| `Stockage S3 inaccessible : ...` (doctor) | Mauvais endpoint, identifiants invalides, réseau/proxy, bucket absent. | Vérifier l'URL d'endpoint (`https://` pour R2), le bucket, les scopes du jeton (`PutObject`, `GetObject`, `ListObjects`, `DeleteObject`, `CopyObject`). |
| Échec MinIO (connexion/hôte) | Adressage virtual-host au lieu de path-style. | Utiliser `http://127.0.0.1:9000` (path-style auto pour localhost) ou définir `S3_FORCE_PATH_STYLE=true`. |
| Erreur de région R2/AWS | `storage.region` incohérente (`auto` uniquement pour R2). | Définir la région du bucket pour AWS/B2/Scaleway ; garder `auto` pour R2. |
| `LIST`/upload OK mais `CopyObject` (weekly/monthly) échoue | Identifiants sans permission de copie ou copie inter-bucket interdite. | Accorder `CopyObject` sur le bucket ; garder le même bucket source/destination. |
| Backup téléversé mais `list` n'affiche rien | Mauvais nom de projet, préfixe ou bucket ; les entrées doivent correspondre exactement au motif `<prefix><project>/<kind>/<tier>/...`. | Vérifier `project`, `storage.prefix`, `S3_BUCKET` ; ne pas renommer manuellement les objets. |
| Erreur de jeton expiré/invalide en cours de backup | Identifiants cloud temporaires expirés. | Rafraîchir identifiants/jeton ; réessayer. |

### Erreurs d'export & de restauration de base

| Symptôme / message | Cause | Solution |
| --- | --- | --- |
| `Variable d'environnement DATABASE_URL absente pour le driver "postgres"` | Driver configuré mais variable d'URL absente. | Exporter la variable nommée par `database.urlEnv` (ou passer `driver: "none"`). |
| `Binaire pg_dump introuvable ou non exécutable` / `mysqldump` | Outils clients absents ou hors `PATH`. | Installer les outils PostgreSQL/MySQL ; vérifier avec `pg_dump --version`. |
| `Jeton Turso absent (...)` | Turso distant exige un jeton. | Exporter `TURSO_AUTH_TOKEN` ou la variable nommée par `database.tokenEnv`. |
| `Base SQLite source introuvable : /chemin` | Mauvais chemin `file:` ou chemin relatif résolu depuis un mauvais cwd. | Utiliser un chemin absolu (`file:/abs/path/app.db`) ou se placer dans le bon répertoire. |
| `Divergence de volume sur ...` | Source modifiée pendant l'export Turso ou écriture locale échouée. | Réessayer en période creuse ; vérifier l'espace disque ; s'assurer que la source est saine. |
| `PRAGMA integrity_check échoué` | Fichier de dump corrompu ou base source corrompue. | Relancer la sauvegarde ; contrôler la base source ; tester une autre archive/palier. |
| `Aucune sauvegarde DB trouvée (tier=daily, date=...)` | Aucune archive pour le palier/date/kind sélectionné. | Voir `vault list --kind database` ; choisir un `--tier` / `--date` existant. |
| `Aucune sauvegarde fichiers trouvée (tier=...)` | Fichiers désactivés ou pas d'archive pour ce palier/date. | Vérifier `files.enabled` ; lancer `vault list --kind site`. |
| `Vérification intégrité DB échouée : ...` au restore | Base téléchargée/déchiffrée en échec de vérification. | Ne pas appliquer ; investiguer archive/clé ; essayer une date/palier plus ancien. |
| `Confirmation hôte requise pour restaurer vers host (--confirm-host host)` | `--apply` vers cible distante sans/bonne confirmation. | Passer `--confirm-host` exactement comme `new URL(targetUrl).host`, port inclus si présent. |
| `--confirm-host` refusé alors que l'hôte semble correct | Port omis ou identifiants inclus dans la comparaison. | Utiliser hostname + port depuis l'URL (`db.example.com:5432`), pas user/password. |
| `Environment variable DATABASE_URL is missing for --apply` | Variable de l'URL cible absente pour le restore apply. | Exporter la variable de l'URL cible avant d'appliquer. |
| Échec d'application PostgreSQL | Dépendances/objets existants, permissions ou connexion. | Vérifier stderr de `pg_restore` manuellement ; s'assurer que le rôle peut drop/create ; vérifier `--confirm-host`. |
| Erreurs applicatives après apply SQLite | Le CLI supprime `-wal`/`-shm` obsolètes ; l'application peut garder le fichier ouvert. | Arrêter l'application avant d'appliquer ; le CLI crée un snapshot `.pre-restore-<horodatage>`. |
| `doctor` dit `{binary} disponible, URL {driver} valide` mais connexion réelle KO | Doctor vérifie le binaire et le format d'URL, pas la connexion Postgres/MySQL en direct. | Tester identifiants/réseau avec `psql`/`mysql` ; essayer `vault backup --skip-upload`. |
| Message driver `mongodb` | Adaptateur prévu v0.4, non implémenté. | Utiliser `none`/fichiers ou attendre v0.4 ; voir la roadmap. |

### Erreurs d'archives & fichiers

| Symptôme / message | Cause | Solution |
| --- | --- | --- |
| `Archive refusée — traversée de chemin interdite (..)` / `chemin absolu interdit` / `séparateur Windows interdit` | Le `tar.gz` contient des entrées dangereuses. | Ne pas extraire ; inspecter l'archive source ; recréer depuis une source fiable. |
| `Archive refusée — lien remontant l'arborescence interdit` / `lien sortant ou absolu interdit` | Lien symbolique/dur sortant du dossier d'extraction. | Retirer ces liens de l'arborescence source ; relancer la sauvegarde. |
| La commande `tar` échoue en backup | `tar` absent, motif non supporté, environnement Windows, erreurs de permission. | S'assurer d'un `tar` Unix avec gzip ; exécuter sous Linux/macOS ; vérifier chemins `files.include` et permissions. |
| Fichiers absents dans `site/` extrait | Fichiers exclus par défaut (`files.exclude` : `.git`, `node_modules`, `.env*`, `*.db`, `dist`, `build`, `.backups`, `.restore`, etc.). | Ajuster `files.exclude` (garder les vrais secrets exclus). |
| Backup/restore lent ou bloqué sur grosse arborescence | `tar` parcourt tous les chemins inclus ; espace disque temporaire requis dans `--out-dir`/`.restore`. | Restreindre `files.include` ou exclusions ; vérifier l'espace libre ; utiliser `--db-only` si les fichiers ne sont pas nécessaires. |
| `.restore`/`.backups` grossissent localement | Archives/sorties locales temporaires accumulées. | Supprimer les anciens dossiers `.restore/<horodatage>` et archives `.backups` ; ils sont gitignorés. |

### Erreurs de vérification (`vault verify`)

| Symptôme / code | Cause | Solution |
| --- | --- | --- |
| Exit `3` — `Aucune archive trouvée pour le palier "daily"` | Pas encore d'archive pour ce palier (ou mauvais palier). | Voir `vault list` ; utiliser un `--tier` existant. |
| Exit `3` — `Échec vérification DB (...)` | Déchiffrement échoué (mauvaise clé/altération) ou intégrité DB en échec. | Vérifier la clé ; tester une autre archive/palier ; inspecter l'intégrité de l'objet bucket. |
| Exit `3` — `Échec vérification fichiers (...)` | Échec déchiffrement/validation tar/sûreté des chemins. | Vérifier la clé ; s'assurer que l'archive vient de cet outil ; essayer une autre date. |
| Exit `1` — clé/config absente | Erreur de précondition avant vérification. | Corriger env/config puis relancer. |
| `verify` ne contrôle que la dernière archive d'un palier | Comportement v0.3.0 (pas encore de `--all`). | Varier `--tier` ; `verify --all` prévu v0.4. |

### Automatisation / CI / langue / affichage

| Symptôme | Cause | Solution |
| --- | --- | --- |
| Job GitHub Actions en échec sur secrets manquants | Secrets non définis dans les réglages du dépôt. | Ajouter `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VAULT_ENCRYPTION_KEY`, `DATABASE_URL` (+ `TURSO_AUTH_TOKEN` pour Turso). |
| Cron ne trouve pas config/env | Le cwd de cron est le home, `.env` non chargé. | `cd /projet && ...` dans la crontab et exporter explicitement les variables. |
| `backup` avertit `Aucune cible active` | `database.driver=none` et `files.enabled=false`. | Activer les fichiers ou définir un driver DB. |
| Pipeline reçoit exit `2` | Erreur d'invocation CLI (option/commande/valeur inconnue). | Valider avec `--help` ; traiter `2` comme erreur de configuration pipeline. |
| Sortie toujours en anglais avec `VAULT_LANG=fr` | `--lang en` fourni ou variable non exportée au processus. | Priorité : `--lang` > `VAULT_LANG` > `en`. |
| Pas de couleurs ANSI dans le terminal | Sortie non TTY, `NO_COLOR` défini, ou `--ci`/`--no-color`. | Normal pour les pipes/logs ; retirer `NO_COLOR` en affichage interactif. |
| `--ci` affiche encore du texte de progression | `--ci` désactive couleur/prompts, pas la verbosité. | Rediriger la sortie ou parser stdout ; pas de `--quiet` en v0.3.0. |
| Test d'intégration MinIO ignoré | `VAULT_IT_S3_ENDPOINT` non défini. | Exporter `VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000` et démarrer le conteneur MinIO. |
| Conteneur MinIO local s'arrête juste après le démarrage | Problème de permissions de volume avec l'utilisateur non-root de l'image. | Utiliser `docker-compose.dev.yml` fourni (`user: "0:0"`) ; voir `docker logs bulles-vault-minio`. |

## 22. FAQ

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

## 23. Tests & développement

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

## 24. Index de la documentation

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
