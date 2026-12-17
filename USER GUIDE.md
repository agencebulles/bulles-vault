# Bulles Vault — User Guide

> English | [Français](<USER GUIDE.fr.md>)

Complete, exhaustive reference for installing, configuring, operating and troubleshooting **Bulles Vault** — a standalone open-source CLI to back up, encrypt (AES-256-GCM), verify and restore databases and files to any S3-compatible storage.

---

## Table of contents

1. [Overview & features](#1-overview--features)
2. [Supported providers & compatibility](#2-supported-providers--compatibility)
3. [Requirements](#3-requirements)
4. [Installation](#4-installation)
5. [Quick start (5 minutes)](#5-quick-start-5-minutes)
6. [Connecting a project (onboarding)](#6-connecting-a-project-onboarding)
7. [Usage scenarios](#7-usage-scenarios)
8. [Configuration reference (`vault.config.json`)](#8-configuration-reference-vaultconfigjson)
9. [Environment variables](#9-environment-variables)
10. [CLI reference — global behavior](#10-cli-reference--global-behavior)
11. [CLI reference — commands](#11-cli-reference--commands)
12. [Interactive menu](#12-interactive-menu)
13. [Storage layout & GFS rotation](#13-storage-layout--gfs-rotation)
14. [Encryption & security model](#14-encryption--security-model)
15. [Database adapters](#15-database-adapters)
16. [S3-compatible storage setup](#16-s3-compatible-storage-setup)
17. [Automation & CI](#17-automation--ci)
18. [Restore drills & disaster recovery](#18-restore-drills--disaster-recovery)
19. [Exit codes & JSON outputs](#19-exit-codes--json-outputs)
20. [Project local directories](#20-project-local-directories)
21. [Troubleshooting](#21-troubleshooting)
22. [FAQ](#22-faq)
23. [Tests & development](#23-tests--development)
24. [Documentation index](#24-documentation-index)

---

## 1. Overview & features

**Bulles Vault** is a single CLI binary (`bulles-vault`, alias `vault`) that works without any application server or API — backups and restores go directly between your project and an S3-compatible bucket.

Key capabilities:

- **Multi-database export**: Turso/libSQL, SQLite, PostgreSQL, MySQL/MariaDB (`mongodb` adapter planned for v0.4).
- **File archiving**: `tar.gz` with standardized exclusions (`.git`, `node_modules`, `.env*`, `*.db`, `dist`, `build`, etc.).
- **Zero-knowledge client-side encryption**: AES-256-GCM (`ABK1` format) before any upload; streaming compression and encryption.
- **S3-compatible storage**: Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO — one PUT per backup, server-side `CopyObject` for higher tiers.
- **GFS rotation**: 7 daily / 4 weekly / 3 monthly by default, configurable.
- **Safe restore by default**: download, decrypt, verify integrity, extract into `.restore/<timestamp>/`; production write only with `--apply` and `--confirm-host`.
- **Guided diagnostics**: `vault doctor` checks config, key, S3, database prerequisites and backup freshness.
- **Automation-friendly**: strict argument parser, standardized exit codes, `--dry-run`, `--ci`, `--json`, non-interactive commands.
- **Bilingual interface**: English (default) and French (`--lang fr` or `VAULT_LANG=fr`).

---

## 2. Supported providers & compatibility

### Databases

| Driver | Status | Requirement | Export / restore mechanism |
| --- | --- | --- | --- |
| `turso` | Supported | `@libsql/client` (bundled); remote `libsql://` URL + auth token, or local `file:` path | Read-only logical export into a local SQLite file (schema + 500-row batches + row-count verification); `PRAGMA integrity_check` |
| `sqlite` | Supported | Local/attached `file:` path or plain path | Hot export with `VACUUM INTO`; `PRAGMA integrity_check`; pre-restore snapshot |
| `postgres` | Supported | `pg_dump` and `pg_restore` in `PATH` | `pg_dump --format=custom`; `pg_restore --list` verification; `pg_restore --clean --if-exists` restore |
| `mysql` / `mariadb` | Supported | `mysqldump` and `mysql` in `PATH` | `mysqldump --single-transaction --routines --triggers`; SQL sanity verification; `mysql` client restore |
| `mongodb` | Planned (v0.4, not usable yet) | `mongodump` / `mongorestore` (not implemented) | Not available: `init` does not offer it; `backup`/`doctor` report it as planned |
| `none` | Supported | None | Files-only mode |

### Storage providers

`storage.driver` is currently `"s3"` only. Accepted providers are any S3-compatible object storage:

| Provider | Status | Notes |
| --- | --- | --- |
| Cloudflare R2 | Supported | `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`, `region: "auto"`, zero egress on R2 |
| AWS S3 | Supported | Set `S3_ENDPOINT` to the regional S3 endpoint and `storage.region` to the bucket region |
| Backblaze B2 | Supported (S3-compatible API) | Use the B2 S3 endpoint, region, key ID and application key |
| Scaleway Object Storage | Supported (S3-compatible API) | Use the Scaleway S3 endpoint/region and API keys |
| MinIO (local/self-hosted) | Supported | Path-style enabled automatically for local endpoints; `docker-compose.dev.yml` provided |
| Any other S3-compatible service | Supported | Set `S3_FORCE_PATH_STYLE=true` if the provider requires path-style addressing |

Not supported as a storage driver today: SFTP/FTP, Google Drive, Azure Blob native, local disk as remote storage (the CLI only writes temporary local archives). Legacy `R2_BACKUP_*` environment variables remain accepted as fallbacks.

### Other compatibility notes

- **Runtime**: Node.js 20+ on Linux and macOS; `tar` (with gzip) is required for file archives; Windows is not supported for file archiving (database-only usage may work where the external DB tools exist).
- **Automation**: GitHub Actions (workflow generator included), cron, systemd timers or any CI runner with Node 20+.
- **Encryption**: built-in AES-256-GCM (`ABK1`); no external KMS integration yet.
- **Notifications**: not included yet (webhooks planned for v0.4).

---

## 3. Requirements

- **Node.js 20+** (CLI bundled as ESM; `npx bulles-vault` or local install).
- **S3-compatible bucket** with read/write/delete/list permissions (and copy permission for server-side copies).
- **Per database driver**, one of:
  - `turso` / `sqlite`: none (pure JS via `@libsql/client`).
  - `postgres`: `pg_dump` and `pg_restore` available in `PATH`.
  - `mysql` / `mariadb`: `mysqldump` and `mysql` available in `PATH`.
  - `mongodb`: not yet implemented (planned v0.4).
- **Per file backup**: system `tar` with gzip support (Linux/macOS; Windows is not supported for file archiving).
- **Optional local testing**: Docker/OrbStack for the MinIO integration container.

---

## 4. Installation

### Run without installing

```bash
npx bulles-vault --version
npx bulles-vault --help
```

Binary aliases exposed by the package: `bulles-vault` and `vault`.

### Global or project install

```bash
npm install -g bulles-vault     # global
npm install bulles-vault        # project dependency
```

### From source (contributors)

```bash
git clone https://github.com/guysilvere/bulles-vault.git
cd bulles-vault
npm ci
npm run build
node dist/cli.js --help
npm run dev -- --help           # run from TypeScript sources (tsx)
```

### Language selection

```bash
vault --lang fr --help          # French for this invocation
VAULT_LANG=fr vault doctor      # French via environment variable
vault --lang en doctor          # force English (default)
```

---

## 5. Quick start (5 minutes)

1. **Initialise the project** at the repository root:
   ```bash
   npx bulles-vault init
   ```
   The wizard asks for the project name (kebab-case), the database driver, whether to include files, and whether to generate a GitHub Actions workflow. It writes `vault.config.json` and prints a newly generated 64-hex-character AES-256 key — store it immediately in your secret manager.

2. **Export the required environment variables**:
   ```bash
   export S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
   export S3_BUCKET="my-backups"
   export S3_ACCESS_KEY_ID="..."
   export S3_SECRET_ACCESS_KEY="..."
   export VAULT_ENCRYPTION_KEY="$(openssl rand -hex 32)"   # or the key printed by init
   export TURSO_DATABASE_URL="libsql://..."                # depending on driver
   export TURSO_AUTH_TOKEN="..."
   ```
   Locally, put them in `.env` or `.env.prod` (both are loaded automatically; existing environment variables take precedence).

3. **Check everything is wired**:
   ```bash
   npx bulles-vault doctor
   ```

4. **Preview a backup** (no write, no upload):
   ```bash
   npx bulles-vault backup --dry-run
   ```

5. **Run a real backup**:
   ```bash
   npx bulles-vault backup --ci
   ```

6. **List and verify**:
   ```bash
   npx bulles-vault list
   npx bulles-vault verify --tier daily
   ```

7. **Restore in safe mode** (extraction only, no production write):
   ```bash
   npx bulles-vault restore --tier daily
   ```
   Files are written under `.restore/<timestamp>/`; each restore is recorded in `.restore/audit.jsonl`.

---

## 6. Connecting a project (onboarding)

Follow these steps for any existing project (repository root). The same procedure works for a new project.

### 6.1 Prerequisites check

```bash
node --version          # must be >= 20
tar --version           # required for files backup/restore
pg_dump --version       # only for postgres
mysqldump --version     # only for mysql/mariadb
```

### 6.2 Step 1 — create `vault.config.json`

Interactive wizard:

```bash
npx bulles-vault init
```

Non-interactive (CI/bootstrap):

```bash
npx bulles-vault init --yes --project my-project --driver postgres --github-actions
```

Or write `vault.config.json` manually at the repository root (see section 8 for every field). The file contains **no secret** — only names of environment variables — and should be committed to Git.

### 6.3 Step 2 — configure database environment

Pick the matching driver and export variables (or put them in `.env` / `.env.prod`, both loaded automatically):

| Driver | Variables |
| --- | --- |
| `turso` (remote) | `TURSO_DATABASE_URL=libsql://<db>.turso.io`, `TURSO_AUTH_TOKEN=<token>` (`database.tokenEnv` defaults to `TURSO_AUTH_TOKEN`) |
| `turso` (local file) | `TURSO_DATABASE_URL=file:/absolute/path/app.db` (no token needed) |
| `sqlite` | `DATABASE_URL=file:/absolute/path/app.db` (or plain path in `urlEnv`) |
| `postgres` | `DATABASE_URL=postgres://user:password@host:5432/database` |
| `mysql` / `mariadb` | `DATABASE_URL=mysql://user:password@host:3306/database` |
| `none` | No variable; set `"database": { "driver": "none" }` and `"files": { "enabled": true }` |

Effective URLs can be checked with `vault doctor` (Turso runs `SELECT 1`; Postgres/MySQL verify the client binary and URL format).

### 6.4 Step 3 — configure storage credentials

1. Create a private bucket dedicated to backups.
2. Create an access key/token with permission on that bucket only: put/get/list/delete/copy objects.
3. Export the four variables:

```bash
export S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"   # or AWS/B2/Scaleway/MinIO URI
export S3_BUCKET="my-project-backups"
export S3_ACCESS_KEY_ID="..."
export S3_SECRET_ACCESS_KEY="..."
```

Optional: `S3_FORCE_PATH_STYLE=true` for path-style-only providers; local hosts (`localhost`, `127.0.0.1`, `host.docker.internal`, `*.localhost`) enable it automatically. If you prefer different env variable names, change `storage.*Env` in `vault.config.json`.

### 6.5 Step 4 — create and store the encryption key

```bash
export VAULT_ENCRYPTION_KEY="$(openssl rand -hex 32)"
```

- Or use the key printed by `vault init`.
- Store it in your password manager and in CI secrets (`VAULT_ENCRYPTION_KEY`).
- Never commit it; `vault.config.json` only names the variable (`encryption.keyEnv`).
- Without this key, backups cannot be created (except `--skip-upload` simulation) and archives cannot be decrypted.

### 6.6 Step 5 — protect the repository

Make sure `.gitignore` contains local artefacts and secrets (the project `vault.config.json` stays tracked):

```gitignore
.backups/
.restore/
.env
.env.*
!.env.example
```

### 6.7 Step 6 — validate before automating

```bash
vault doctor                      # checks config, key, S3 access, DB, backup freshness
vault backup --dry-run            # shows targets, GFS keys, expected rotation
vault backup --skip-upload        # optional: local encrypted archive only, no cloud call
vault backup --ci                 # real first backup
vault list                        # inventory
vault verify --tier daily         # download + decrypt + integrity check
vault restore --tier daily --out-dir /tmp/vault-drill   # restore drill (safe mode)
```

Expected result: `doctor` has no `[FAIL]`, `backup` prints uploaded keys, `verify` exits 0, and `/tmp/vault-drill/<timestamp>/` contains the extracted DB and/or `site/` directory. Delete the drill folder when done.

### 6.8 Step 7 — automate backups

- **GitHub Actions**: `vault init --github-actions` creates `.github/workflows/vault-backup.yml` (daily 03:00 UTC + manual). Add repository secrets: `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VAULT_ENCRYPTION_KEY`, `DATABASE_URL` (plus `TURSO_AUTH_TOKEN` for Turso).
- **Cron** on a server:
  ```cron
  0 3 * * * cd /srv/my-app && vault backup --ci >> /var/log/vault-backup.log 2>&1
  ```
- **Separate verification schedule** (recommended weekly): `vault verify --tier daily`; exit code `3` should trigger an alert.
- **Freshness monitoring**: `vault doctor --json` exposes `ok` and per-check `status`/`details` for dashboards.

### 6.9 Step 8 — complete the integration checklist

- [ ] `vault.config.json` committed at repository root.
- [ ] Database env variables defined locally and in CI.
- [ ] S3/R2 bucket + least-privilege credentials configured.
- [ ] `VAULT_ENCRYPTION_KEY` stored in secret manager and CI secrets.
- [ ] `.gitignore` covers `.backups/`, `.restore/`, `.env*`.
- [ ] `vault doctor` returns no failure.
- [ ] First backup uploaded and listed (`vault list`).
- [ ] `vault verify --tier daily` passes.
- [ ] Safe restore drill performed and inspected.
- [ ] Automation (cron/GitHub Actions) active, with failure alerting on `verify`/`backup` exit codes.
- [ ] Team knows the emergency restore procedure (`docs/RUNBOOK.md`).

### 6.10 Multiple projects and environments

- Every project needs a **unique `project`** value; object keys are namespaced `<prefix><project>/...` so several projects can share one bucket safely.
- For staging vs production, prefer separate configs and/or separate project names (e.g. `my-saas-staging`, `my-saas-prod`), selected with `--config vault.prod.config.json`; `vault` loads `.env.prod` before `.env` from the current directory.
- `vault list`, `verify`, `restore`, `prune`, `delete` and `doctor` only operate on the configured `project` namespace.
- Changing `project` later leaves existing archives under the old namespace; migrate them intentionally or use `list`/`restore` with the old config.

### 6.11 Adding or changing a database later

- Edit `vault.config.json` (`database.driver`, `urlEnv`/`tokenEnv`) then run `vault doctor` and `vault backup --dry-run`.
- When switching database drivers, archive extensions change (`sqlite`, `dump`, `sql`); GFS rotation ignores keys whose kind/extension do not match, so old archives remain listable and restorable with the old config if needed.

---

## 7. Usage scenarios

End-to-end examples for common setups. Adapt project names, bucket names and credentials.

### Scenario A — Solo SaaS on Turso + Cloudflare R2 (daily cloud backup)

**Goal**: daily encrypted backup of a Turso database and project files, verified weekly.

```bash
# One-time setup at repository root
npx bulles-vault init --project my-saas --driver turso --github-actions
export S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
export S3_BUCKET="my-saas-backups"
export S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..."
export TURSO_DATABASE_URL="libsql://my-saas-xxx.turso.io"
export TURSO_AUTH_TOKEN="..."
export VAULT_ENCRYPTION_KEY="<64-hex>"

# Validate
npx bulles-vault doctor
npx bulles-vault backup --dry-run

# First backup + verification
npx bulles-vault backup --ci
npx bulles-vault list --json
npx bulles-vault verify --tier daily
```

- **Daily**: GitHub Actions workflow from `init --github-actions` (cron 03:00 UTC) runs `npx -y bulles-vault backup --ci` with the repository secrets.
- **Weekly check**: run `vault verify --tier daily`; exit `3` alerts.
- **Restore drill**: `vault restore --tier weekly --out-dir /tmp/drill` → inspect `.restore`-style output under `/tmp/drill/<timestamp>/`, verify DB integrity line in log.
- **Real recovery**: `vault restore --tier daily --apply --confirm-host <your-turso-host>` requires `TURSO_AUTH_TOKEN` and the exact host in `--confirm-host`; safe extraction plus DB restore are logged in `.restore/audit.jsonl`.

### Scenario B — Self-hosted PostgreSQL + AWS S3 (nightly + pre-deploy snapshot)

**Goal**: nightly encrypted PostgreSQL dumps with scalable retention and a pre-deployment checkpoint.

```bash
npx bulles-vault init --yes --project shop-api --driver postgres
# vault.config.json: database.urlEnv = DATABASE_URL, files.enabled = true

export DATABASE_URL="postgres://shop:secret@db.internal:5432/shop"
export S3_ENDPOINT="https://s3.eu-west-3.amazonaws.com"
export S3_BUCKET="shop-api-backups"
export S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..."
export VAULT_ENCRYPTION_KEY="<64-hex>"
```

- **Nightly cron**: `0 3 * * * cd /srv/shop-api && vault backup --ci --db-only >> /var/log/vault.log 2>&1` — only the database, fast dumps via `pg_dump --format=custom`.
- **Before each deployment**: `vault backup --ci --db-only` (daily slot timestamps are minute-based; avoid two runs in the same minute if you rely on distinct stamps) or run full backup manually through the interactive menu.
- **Restore to staging**: `vault restore --tier daily --apply --confirm-host staging-db.example.com:5432` (safe extraction happens first; `pg_restore --clean --if-exists` overwrites staging).
- **Production emergency**: run safe restore without `--apply`, inspect file under `.restore/<timestamp>/db-<stamp>.dump`, validate with `pg_restore --list`, then apply with `--confirm-host prod-db.example.com:5432` after approval.

### Scenario C — MySQL/MariaDB + files (full site backup & recovery)

**Goal**: back up both a MySQL database (e.g. CMS, WordPress, Laravel) and site files, then recover on a new server.

```bash
npx bulles-vault init --project site-web --driver mysql
export DATABASE_URL="mysql://siteuser:pass@127.0.0.1:3306/site"
export S3_ENDPOINT="https://s3.fr-par.scw.cloud"   # Scaleway example
export S3_BUCKET="site-web-backups"
export S3_ACCESS_KEY_ID="..." S3_SECRET_ACCESS_KEY="..."
export VAULT_ENCRYPTION_KEY="<64-hex>"

npx bulles-vault doctor
npx bulles-vault backup --ci
npx bulles-vault verify --tier daily
```

- **Disaster recovery**: `vault restore --tier daily --out-dir /restore` → `.restore/<stamp>/db-<stamp>.sql` (verified SQL) and `.restore/<stamp>/site/` (extracted files). Inspect, then move `site/` into the web root and either import the SQL manually or run `vault restore --tier daily --apply --confirm-host 127.0.0.1:3306` to load it with the configured `mysql` client.
- **Excluding cache/upload folders**: add patterns to `files.exclude` (e.g. `var/cache`, `wp-content/cache`) while keeping the config committed.

### Scenario D — Local end-to-end rehearsal with MinIO (no cloud account)

**Goal**: test the full pipeline offline (upload, GFS, verify, restore, delete) before touching a real bucket.

```bash
docker compose -f docker-compose.dev.yml up -d
export S3_ENDPOINT="http://127.0.0.1:9000"
export S3_BUCKET="vault-test"
export S3_ACCESS_KEY_ID="minioadmin"
export S3_SECRET_ACCESS_KEY="minioadmin"
export VAULT_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export DATABASE_URL="file:$PWD/local.sqlite"   # or none/files-only

npx bulles-vault init --yes --project local-demo --driver sqlite
npx bulles-vault doctor
npx bulles-vault backup --ci
npx bulles-vault verify --tier daily
npx bulles-vault restore --tier daily
npx bulles-vault list
npx bulles-vault delete          # interactive: pick archive, type DELETE
docker compose -f docker-compose.dev.yml down
```

- MinIO console: http://127.0.0.1:9001 (`minioadmin` / `minioadmin`).
- Path-style addressing is enabled automatically for localhost endpoints.
- For unit/integration tests: `VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio`.

### Scenario E — Static website (files only, no database)

```bash
npx bulles-vault init --yes --project my-site --driver none
# ensure "files": { "enabled": true, "include": ["."], "exclude": [...DEFAULT_EXCLUDES] }
npx bulles-vault backup --ci --files-only
```

- Only `site` archives are created under `<prefix><project>/site/...`.
- Restore extracts the site into `.restore/<timestamp>/site/`; copy to Nginx/Caddy web root after inspection.
- `vault verify --tier daily` validates `tar -tzf` structure and rejects unsafe paths.

### Scenario F — Incident response when production data is corrupted

**Goal**: recover the latest usable database state with minimal risk.

```bash
# 1. Inventory and verify latest archives (read-only operations)
npx bulles-vault list --kind database
npx bulles-vault verify --tier daily

# 2. Safe restore and inspection (no production write)
npx bulles-vault restore --tier daily --out-dir /var/restores/incident-2026-12-17
ls -la /var/restores/incident-2026-12-17/<timestamp>/
cat /var/restores/incident-2026-12-17/audit.jsonl

# 3. If the latest daily is bad, choose an older date/tier
npx bulles-vault restore --tier weekly --date 20261213 --out-dir /var/restores/incident-2026-12-17

# 4. Apply to production only after validation and approval
npx bulles-vault restore --tier daily --apply --confirm-host prod-db.example.com:5432
```

- Every successful restore appends a JSONL record (`restoreDir`, `entries`, `apply`), keeping evidence for the post-mortem.
- If `verify` fails with exit `3`, try another tier/date, check the encryption key, and inspect S3 object metadata/size.
- After recovery, run a fresh `vault backup --ci` and confirm `vault doctor` shows a fresh backup.

### Scenario G — CI verification gate

**Goal**: detect broken configuration or corrupted archives in a pipeline.

```yaml
# excerpt of a custom CI job (after secrets are configured)
- run: npx bulles-vault doctor --json > doctor.json
- run: npx bulles-vault backup --dry-run
- run: npx bulles-vault verify --tier daily   # fails pipeline with exit 3
```

- `backup --dry-run` validates config, targets and (if S3 env is set) shows expected rotation without side effects.
- `verify` exit codes: `0` valid, `3` integrity/decryption/archive failure, `1` runtime error, `2` bad invocation.
- Parse `doctor --json` (`checks[].status`) for dashboards or alerts.

### Scenario H — Several projects sharing one bucket

```text
backups/
├── my-saas/        (project: my-saas)
├── shop-api/       (project: shop-api)
└── my-site/        (project: my-site)
```

- Run each project with its own `vault.config.json` (root of each repository) and its own `project` value; keys never collide.
- `list`, `verify`, `restore`, `prune`, `delete`, `doctor` only read keys under `<prefix><project>/`.
- Use a dedicated prefix per environment if you prefer physical separation (`"prefix": "prod/"`, `"prefix": "staging/"`) in separate configs selected with `--config`.
- Bucket policy: scope tokens to the bucket (and optionally the prefix) and grant only object read/write/list/delete permissions.

---

## 8. Configuration reference (`vault.config.json`)

`vault init` generates this file at the project root; it is read from the current working directory (or the path passed with `--config <path>`).

### Full example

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

### Fields

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `project` | string | required | kebab-case identifier (`^[a-z0-9]+(?:-[a-z0-9]+)*$`); used as the S3 object namespace. |
| `database.driver` | enum | `none` | `turso`, `sqlite`, `postgres`, `mysql`, `mongodb` (planned), `none`. |
| `database.urlEnv` | string | `DATABASE_URL` | Name of the env var holding the database URL/file path. |
| `database.tokenEnv` | string | — | Optional env var name holding the auth token (Turso). Falls back to `TURSO_AUTH_TOKEN`. |
| `files.enabled` | boolean | `true` | Include project files (`tar.gz`) in backup and restore. |
| `files.include` | string[] | `["."]` | Targets passed to `tar` (relative to current working directory). |
| `files.exclude` | string[] | `DEFAULT_EXCLUDES` | Exclusion patterns (`--exclude=<pattern>`). Defaults: `.git`, `node_modules`, `.svelte-kit`, `dist`, `build`, `.backups`, `.restore`, `graft`, `.env`, `.env.*`, `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite`, `.DS_Store`. |
| `storage.driver` | literal | `s3` | Only `s3` (any S3-compatible service). |
| `storage.endpointEnv` | string | `S3_ENDPOINT` | Env var name for the S3 endpoint URL. |
| `storage.bucketEnv` | string | `S3_BUCKET` | Env var name for the bucket. |
| `storage.accessKeyEnv` | string | `S3_ACCESS_KEY_ID` | Env var name for the access key ID. |
| `storage.secretKeyEnv` | string | `S3_SECRET_ACCESS_KEY` | Env var name for the secret access key. |
| `storage.region` | string | `auto` | S3 region passed to the AWS SDK (`auto` works for R2; use the bucket region for AWS S3). |
| `storage.prefix` | string | `backups/` | Root prefix for all object keys (slashes normalised). |
| `retention.daily` | integer ≥ 1 | `7` | Number of daily archives kept per kind. |
| `retention.weekly` | integer ≥ 0 | `4` | Number of weekly archives kept (written on Sundays UTC). |
| `retention.monthly` | integer ≥ 0 | `3` | Number of monthly archives kept (written on first Sunday of the month UTC). |
| `encryption.keyEnv` | string | `VAULT_ENCRYPTION_KEY` | Env var name for the 64-hex AES-256 key. |

Validation is strict (Zod): unknown project name formats or invalid values fail with an explicit `Configuration invalide` / `Invalid configuration` message and exit code 1.

---

## 9. Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `S3_ENDPOINT` | yes | S3-compatible endpoint URL (e.g. `https://<id>.r2.cloudflarestorage.com`, `http://127.0.0.1:9000`). |
| `S3_BUCKET` | yes | Bucket name. |
| `S3_ACCESS_KEY_ID` | yes | Access key ID. |
| `S3_SECRET_ACCESS_KEY` | yes | Secret access key. |
| `S3_FORCE_PATH_STYLE` | no | `true`/`1` forces path-style addressing; enabled automatically for `localhost`, `127.0.0.1`, `host.docker.internal`, `*.localhost`. |
| `VAULT_ENCRYPTION_KEY` (or `encryption.keyEnv`) | yes for real backup/restore/verify | 64 hexadecimal characters (32 bytes), e.g. `openssl rand -hex 32`. Fallback: `BACKUP_ENCRYPTION_KEY`. |
| `VAULT_GZIP_LEVEL` | no | Integer 1-9, default `6` (database gzip stream level). Invalid values fail explicitly. |
| `VAULT_LANG` | no | `en` (default) or `fr`; overridden by `--lang`. |
| `NO_COLOR` | no | Any value disables ANSI colors (also disabled outside TTY, with `--ci` or `--no-color`). |
| `TURSO_DATABASE_URL` / `DATABASE_URL` | per driver | Database URL (`file:...`, `libsql://...`, `postgres://...`, `mysql://...`). |
| `TURSO_AUTH_TOKEN` (or `database.tokenEnv`) | remote Turso | Turso auth token. |
| `R2_BACKUP_ENDPOINT`, `R2_BACKUP_BUCKET`, `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY` | legacy fallback | Used if the primary `S3_*` variables are absent. |

`.env.prod` then `.env` are loaded from the current working directory at startup; existing environment variables are not overridden.

---

## 10. CLI reference — global behavior

### Syntax

```text
vault [global option] [command] [command options]
vault <command> --help
vault help <command>
```

- `--flag value` and `--flag=value` are both supported.
- Unknown options, unknown values, missing values or positional arguments are rejected with exit code `2` and a hint to `vault <command> --help`.
- `-h`/`--help` on any command prints help and **never executes** the command.
- `-v`/`--version` prints the version; `vault version` is equivalent.
- `--lang <en|fr>` may appear anywhere in the argument list.
- Colors are disabled automatically when stdout is not a TTY, when `NO_COLOR` is set, or with `--ci`/`--no-color`.

### Global options

| Option | Description |
| --- | --- |
| `-h`, `--help` | Show global help. |
| `-v`, `--version` | Print version. |
| `--lang <en\|fr>` | Interface language for this run (English default). |
| `--ci` | Plain logs without color, non-interactive mode. |
| `--no-color` | Disable colors only. |

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success (including warnings in `doctor`). |
| `1` | Runtime error (config, I/O, credentials, S3, verification failure during restore, `doctor` failures). |
| `2` | Usage error (unknown command/option/value, missing value, unexpected positional argument, invalid `--lang`). |
| `3` | Verification failure (`vault verify`: integrity failure, decryption/archive error, no archive found). |

---

## 11. CLI reference — commands

### `vault` (no command)

Launches the interactive menu (see section 12).

### `vault init`

Initialise `vault.config.json`, generate an AES-256 key and optionally a GitHub Actions workflow.

| Option | Description |
| --- | --- |
| `--yes`, `--ci` | Non-interactive mode (defaults: project = current folder name sanitized to kebab-case, driver `turso`, files enabled, no workflow). |
| `--project <kebab-case>` | Project name. |
| `--driver <driver>` | `turso`, `sqlite`, `postgres`, `mysql`, `none`. |
| `--github-actions` | Generate `.github/workflows/vault-backup.yml` (daily 03:00 UTC cron + manual dispatch, uses `npx -y bulles-vault backup --ci`). |

Behavior:
- Writes `vault.config.json` in the current directory.
- Generates and prints a new `VAULT_ENCRYPTION_KEY` (never stored on disk by the CLI).
- Interactive mode prompts for project name, driver, files inclusion and workflow generation; cancelling returns without writing.
- `init` prints the key only once — store it safely before continuing.

Example:
```bash
vault init --yes --project my-saas --driver postgres --github-actions
```

### `vault backup`

Export database and/or files, compress, encrypt and upload to S3, then apply GFS rotation.

| Option | Description |
| --- | --- |
| `--config <path>` | Alternative path to `vault.config.json`. |
| `--db-only` | Backup the database only (incompatible with `--files-only`). |
| `--files-only` | Backup files only. |
| `--skip-upload` | Write an encrypted local archive into `--out-dir` and skip upload/rotation. Uses an all-zero simulation key if the encryption key is absent (with a warning). |
| `--skip-rotation` | Upload without deleting old archives. |
| `--dry-run` | Print the plan (targets, GFS keys, expected rotation) without writing or uploading. Incompatible with `--skip-upload`. |
| `--out-dir <dir>` | Local temporary folder (default `.backups`). |
| `--ci` | Plain logs without color. |

Behavior:
- Requires encryption key (`encryption.keyEnv` or `BACKUP_ENCRYPTION_KEY`) unless `--skip-upload`.
- Database: streams dump → gzip (level from `VAULT_GZIP_LEVEL`, default 6) → `ABK1` encryption to `<out-dir>/db-<stamp>.<ext>.gz.enc`, uploads once to `daily`, then server-side copies to `weekly`/`monthly` when applicable.
- Files: `tar -czf` respecting `files.include`/`files.exclude` → `ABK1` encryption to `<out-dir>/site-<stamp>.tar.gz.enc` → upload/copy.
- Rotation: one `LIST` of the project prefix after uploads; keeps the newest N per tier and deletes older archives for the uploaded kinds (unless `--skip-rotation`).
- Without `--skip-upload`, local encrypted temp files are removed after upload; the dump tar/temp is always removed.
- No active target (`database.driver=none` and `files.enabled=false`) prints a warning and exits 0.
- Stamp format: UTC `YYYYMMDD-HHMM`.

Examples:
```bash
vault backup --ci
vault backup --files-only --dry-run
vault backup --db-only --skip-upload --out-dir ./tmp-backups
```

### `vault list`

List remote backups under `<prefix><project>/`.

| Option | Description |
| --- | --- |
| `--config <path>` | Config path. |
| `--kind <database\|site>` | Filter by kind. |
| `--json` | Machine-readable JSON output. |

JSON output is an array of objects:
```json
[
  {
    "key": "backups/my-saas/database/daily/db-20261217-0300.sqlite.gz.enc",
    "kind": "database",
    "tier": "daily",
    "stamp": "20261217-0300",
    "size": 123456,
    "lastModified": "2026-12-17T03:00:05.000Z"
  }
]
```
Entries are sorted newest first by `stamp`.

### `vault verify`

Download, decrypt and verify remote backup integrity (temporary files are always cleaned up).

| Option | Description |
| --- | --- |
| `--config <path>` | Config path. |
| `--tier <daily\|weekly\|monthly>` | Tier to verify (default `daily`). |

Behavior:
- Checks the latest archive of the selected tier for each configured kind (database if driver ≠ `none`, files if enabled).
- Database: downloads via streaming, decrypts + gunzips, runs `verifyDump` (`PRAGMA integrity_check` for SQLite/Turso, `pg_restore --list` for Postgres, SQL sanity checks for MySQL).
- Files: decrypts and validates `tar.gz` structure and path security (`verifyTarGz`).
- Exit `3` on decryption/integrity failure or when no archive is found for the requested tier.
- Exit `1` on missing key or config errors.

Examples:
```bash
vault verify --tier daily
vault verify --tier monthly --config ./configs/prod.json
```

### `vault restore`

Download, decrypt, verify and extract a backup (safe mode by default), optionally apply to the target database.

| Option | Description |
| --- | --- |
| `--config <path>` | Config path. |
| `--tier <daily\|weekly\|monthly>` | Tier to restore (default `daily`). |
| `--date <YYYYMMDD>` | Restrict to a specific backup date. |
| `--skip-db` | Do not restore the database. |
| `--skip-files` | Do not restore files. |
| `--apply` | Apply the restore to the configured database target (writes). |
| `--confirm-host <host>` | Required for `--apply` to remote targets (Postgres, MySQL, remote Turso). Must equal the target URL `host` (hostname, plus port if specified). |
| `--out-dir <dir>` | Extraction directory (default `.restore`). Each run creates `<out-dir>/<timestamp>/`. |
| `--audit-log <path>` | JSONL audit log path (default `<out-dir>/audit.jsonl`). |
| `--interactive` | Guided selection: tier → date → summary → confirmation (and apply confirmation if `--apply`). |

Safe mode (default):
- Database archive is decrypted + decompressed to `<restoreDir>/db-<stamp>.<ext>` and verified with `verifyDump`; failure aborts.
- Files archive is decrypted to a temp tar, validated (`verifyTarGz`) and extracted into `<restoreDir>/site/`.
- No production database is touched.

Apply mode (`--apply`):
- SQLite/Turso local file target: copies the verified dump over the target and creates a pre-restore snapshot `<target>.pre-restore-<timestamp>` when the target exists; removes stale `-wal`/`-shm` files.
- Turso remote target: requires `--confirm-host <host>` (compares `new URL(targetUrl).host`) and a token (`tokenEnv` or `TURSO_AUTH_TOKEN`); drops/recreates tables from the archive in batches.
- PostgreSQL: `pg_restore --clean --if-exists --no-owner --no-acl --dbname=<url>`, requires `--confirm-host`.
- MySQL: `mysql` client with the SQL dump, requires `--confirm-host`.

Audit log: after every successful restore, one JSON line is appended:
```json
{"timestamp":"2026-12-17T10:00:00.000Z","project":"my-saas","tier":"daily","date":"20261217","apply":false,"restoreDir":"/path/.restore/2026-12-17T10-00-00","entries":["db=20261217-0300 (integrity_check=ok (2 tables, 10 rows))","site=20261217-0300 (12 files)"]}
```

Examples:
```bash
vault restore --tier daily
vault restore --interactive
vault restore --tier daily --date 20261217 --out-dir ./restore-test
vault restore --tier daily --apply --confirm-host my-db.turso.io
```

### `vault prune`

Apply GFS rotation to remote storage manually.

| Option | Description |
| --- | --- |
| `--config <path>` | Config path. |
| `--dry-run` | Show archives that would be deleted without deleting. |

Behavior: one `LIST` of `<prefix><project>/`, computes `planRotation` for `database` and `site`, keeps newest `retention.{daily,weekly,monthly}` per tier and deletes the rest.

### `vault delete`

Delete a remote archive (interactive selection + double confirmation).

| Option | Description |
| --- | --- |
| `--config <path>` | Config path. |
| `--dry-run` | Print the selected archive that would be deleted, without deleting. |

Behavior: lists remote backups, prompts to choose one, then requires typing the exact confirmation word — `DELETE` in English, `SUPPRIMER` in French — before deleting. Works in non-TTY using the numeric prompt fallback.

### `vault doctor`

Diagnose configuration, key, storage, database prerequisites and backup freshness.

| Option | Description |
| --- | --- |
| `--config <path>` | Config path. |
| `--json` | Output `{ "ok": boolean, "checks": [{ "id", "status", "details" }] }`. |

Checks:
- `config`: loads and validates `vault.config.json`.
- `encryption`: key present and valid 64-hex format.
- `database`: `driver=none` OK; SQLite file exists; Turso token + `SELECT 1`; Postgres/MySQL binary (`pg_dump`/`mysqldump`) available with `--version` + URL parseable; `mongodb` fails as not yet implemented.
- `storage`: required S3 env vars present + `listObjects` succeeds.
- `backup:database` / `backup:site`: latest archive age — OK ≤ 48 h, WARN 48–168 h, FAIL > 168 h or missing.

Statuses: `[OK]`, `[WARN]`, `[FAIL]`. Exit code `0` when no check fails (warnings allowed), `1` otherwise.

---

## 12. Interactive menu

Run `vault` without arguments. Controls: `↑`/`↓` (or `k`/`j`), `Enter` to select, `q` or `Esc` or `Ctrl-C` to go back/quit. On non-TTY stdin, a numbered prompt is used (`q` to quit).

Menu entries:

| Entry | Effect |
| --- | --- |
| Full backup (DB + Files) | `backup` with default targets. |
| Database backup only | `backup --db-only`. |
| Files backup only | `backup --files-only`. |
| Local simulation without upload | `backup --skip-upload`. |
| List remote backups | `list`. |
| Verify remote integrity | `verify` (daily). |
| Restore a backup | `restore --interactive` (guided). |
| Purge according to GFS rotation | `prune`. |
| Delete a backup | `delete` (double confirmation). |
| Initialize a project | `init`. |
| Diagnostics | `doctor`. |
| Quit | Exit. |

After an action completes or errors, the menu redraws; errors are displayed with their hint.

---

## 13. Storage layout & GFS rotation

Object keys:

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

- `<ext>`: `sqlite` (Turso/SQLite), `dump` (PostgreSQL), `sql` (MySQL).
- Timestamps are UTC (`YYYYMMDD-HHMM`).
- Tier placement: `daily` always; `weekly` when the backup date is Sunday UTC; `monthly` when it is the first Sunday of the month UTC.
- Transport: one upload (`daily`) then server-side `CopyObject` for `weekly`/`monthly`; one `LIST` per backup run for rotation.
- Retention defaults: daily 7, weekly 4, monthly 3. Rotation deletes oldest archives per tier beyond retention, for kinds uploaded in the run (or both kinds for `vault prune`).
- `--skip-rotation` disables deletion for that backup run; `--skip-upload` never touches remote storage.

Bucket lifecycle example: `infra/r2-lifecycle.json`.

---

## 14. Encryption & security model

- **Algorithm**: AES-256-GCM with a random 12-byte IV per archive and a 16-byte authentication tag.
- **Format (`ABK1`)**: `MAGIC "ABK1" (4 bytes) | IV (12) | AuthTag (16) | Ciphertext`.
- **Streaming**: encryption/decryption processes files chunk by chunk; the AuthTag is written at offset 16 after the stream ends. Existing buffer-era `ABK1` archives remain readable, and vice versa.
- **Integrity**: any modification of ciphertext/header fails GCM authentication immediately; partial output files are removed on failure.
- **Compression**: database dumps use streaming gzip (`VAULT_GZIP_LEVEL`, 1-9, default 6) before encryption; file archives are compressed by `tar -czf` before encryption.
- **Zero-knowledge**: S3 only receives encrypted bytes. Secrets never appear in `vault.config.json` — only environment variable names.
- **Excluded files by default**: `.git`, `node_modules`, `.svelte-kit`, `dist`, `build`, `.backups`, `.restore`, `graft`, `.env`, `.env.*`, `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite`, `.DS_Store`.
- **Restore safety**: safe extraction into `.restore/` by default; `--apply` to remote databases requires `--confirm-host`; `delete` requires exact confirmation word; `tar.gz` archives are refused if they contain absolute paths, `..` segments, Windows separators, or absolute/upward symlinks or hardlinks.
- **Audit trail**: restore events are appended as JSONL to `<out-dir>/audit.jsonl` (or `--audit-log`), never mutating repository files.

### Encryption key management

- Key format: exactly 64 hexadecimal characters (32 bytes). Generate with `openssl rand -hex 32`.
- Store it in a secret manager and in GitHub Actions secrets (`VAULT_ENCRYPTION_KEY`). Losing it means archives cannot be decrypted.
- Key rotation: generate a new key, run `vault backup` with the new key, then delete old archives encrypted with the old key (e.g. via `vault delete`, or wait for GFS rotation). Keep the old key until old archives are purged.

---

## 15. Database adapters

| Driver | `exportDump` | `verifyDump` | `restoreDump` | Extension |
| --- | --- | --- | --- | --- |
| `turso` | Read-only logical export via `@libsql/client`: schema objects + 500-row `LIMIT/OFFSET` batches into a local SQLite file, row-count verification per table. Remote requires auth token; `file:` works locally. | `PRAGMA integrity_check` + table/row counts. | Local `file:` copy with pre-restore snapshot; remote requires `--confirm-host <host>`, token, drops/recreates tables and inserts in 200-row batches. | `sqlite` |
| `sqlite` | Hot export with `VACUUM INTO` to the dump path, then integrity check. | `PRAGMA integrity_check` + table/row counts. | Integrity check, pre-restore snapshot if target exists, copy file, removes stale `-wal`/`-shm`. | `sqlite` |
| `postgres` | `pg_dump --format=custom --no-owner --no-acl --file=<out> <url>`, then verify. | `pg_restore --list` must contain at least one entry. | `pg_restore --clean --if-exists --no-owner --no-acl --dbname=<url> <file>`; requires `--confirm-host`. | `dump` |
| `mysql` | `mysqldump --single-transaction --routines --triggers` with `MYSQL_PWD`; output written to file, then basic SQL validation. | Non-empty file containing `CREATE TABLE`, `INSERT INTO` or `SET @` statements. | `mysql` client feeds the SQL file; requires `--confirm-host`. | `sql` |
| `mongodb` | Not implemented yet (v0.4 roadmap); `init` does not offer it yet and backup/doctor report the planned adapter. | — | — | — |
| `none` | Skipped. | — | — | — |

Notes:
- `database.urlEnv` defaults to `DATABASE_URL`; `init` sets `TURSO_DATABASE_URL` for `turso` and `DATABASE_URL` otherwise.
- Remote `--confirm-host` compares against `new URL(targetUrl).host` — include the port if present in the URL (e.g. `db.example.com:27017` or `db.example.com:5432`).
- PostgreSQL/MySQL dumps are not uploaded with credentials; credentials come from the connection URL / environment.

---

## 16. S3-compatible storage setup

Minimum bucket permissions: `PutObject`, `GetObject`, `ListBucket`/`ListObjectsV2`, `DeleteObject`, `CopyObject` (same bucket).

### Cloudflare R2

```bash
S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
S3_BUCKET="my-backups"
S3_ACCESS_KEY_ID="<r2-access-key-id>"
S3_SECRET_ACCESS_KEY="<r2-secret-access-key>"
# storage.region stays "auto"
```
Create an R2 API token scoped to the backup bucket with Object Read & Write.

### AWS S3

Set `S3_ENDPOINT="https://s3.<region>.amazonaws.com"`, `S3_BUCKET`, keys, and `storage.region` to the bucket region (e.g. `eu-west-3`).

### Backblaze B2 / Scaleway

Use their S3-compatible endpoint URL, region, bucket and application/API keys.

### MinIO (local or self-hosted)

```bash
docker compose -f docker-compose.dev.yml up -d
# API: http://127.0.0.1:9000 — Console: http://127.0.0.1:9001 (minioadmin/minioadmin)
S3_ENDPOINT="http://127.0.0.1:9000"
S3_BUCKET="vault-test"
S3_ACCESS_KEY_ID="minioadmin"
S3_SECRET_ACCESS_KEY="minioadmin"
```
Local endpoints automatically enable path-style addressing. Use `S3_FORCE_PATH_STYLE=true` for other path-style-only providers.

---

## 17. Automation & CI

### Generated GitHub Actions workflow (`vault init --github-actions`)

Creates `.github/workflows/vault-backup.yml`:
- Schedule: daily at 03:00 UTC (`cron: '0 3 * * *'`) and `workflow_dispatch`.
- Runs `npx -y bulles-vault backup --ci` on Node 22.
- Expects secrets: `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VAULT_ENCRYPTION_KEY`, plus `DATABASE_URL` (and `TURSO_AUTH_TOKEN` for Turso).

### Cron example

```cron
0 3 * * * cd /srv/my-app && vault backup --ci >> /var/log/vault-backup.log 2>&1
```

### CI verification

```bash
vault verify --tier daily   # exit 3 alerts the pipeline on integrity failure
vault doctor --json         # machine-readable diagnostics
vault list --json           # inventory parsing
```

Typical pipeline guards:
- `backup --dry-run` before applying config changes.
- `verify --tier daily` scheduled separately to detect silent corruption.
- Treat exit code `3` as a paging condition; `2` as a broken pipeline invocation.

### Restore drill automation

```bash
vault restore --tier daily --out-dir /tmp/vault-drill
# inspect /tmp/vault-drill/<timestamp>/, then clean up
```

---

## 18. Restore drills & disaster recovery

Recommended routine:

1. **Daily**: automated backup + `vault doctor` alert if no fresh backup (> 48 h warn, > 7 days fail).
2. **Weekly**: `vault verify --tier daily` and check `vault list` sizes.
3. **Monthly**: restore drill into a temporary directory with `vault restore --tier monthly --out-dir /tmp/drill`; inspect extracted files and DB integrity log.
4. **Disaster**: follow `docs/RUNBOOK.md`:
   - Safe restore first (`vault restore --tier <tier>`), inspect `.restore/<timestamp>/`.
   - Apply to target only after inspection: `vault restore --tier <tier> --apply --confirm-host <host>`.
   - Keep the audit log (`<out-dir>/audit.jsonl`) as evidence.

Offline recovery: the CLI only needs network access to the S3 bucket and database (for `--apply` remote); the application server can be completely down.

---

## 19. Exit codes & JSON outputs

- Exit codes: see section 10.
- `vault list --json`: array of `{ key, kind, tier, stamp, size, lastModified }`.
- `vault doctor --json`: `{ ok, checks: [{ id, status: "ok"|"warn"|"fail", details }] }`.
- Audit log: JSON Lines, one object per restore with `timestamp`, `project`, `tier`, `date`, `apply`, `restoreDir`, `entries`.

---

## 20. Project local directories

| Path | Purpose |
| --- | --- |
| `vault.config.json` | Project configuration (no secrets). |
| `.env.prod`, `.env` | Optional env files loaded at startup (existing env wins). |
| `.backups/` | Local temp archives during `backup`; retained with `--skip-upload`. |
| `.restore/` | Safe restore output (`<timestamp>/`) and default `audit.jsonl`. |

Both `.backups` and `.restore` are excluded from file backups by default.

---

## 21. Troubleshooting

### Quick diagnostic commands

```bash
vault --version
vault doctor                    # health checks + freshness
vault doctor --json             # machine-readable diagnostics
vault backup --dry-run          # validate config/targets without side effects
vault list --json               # remote inventory
vault <command> --help          # exact flags and defaults
```

### Configuration & CLI errors

| Symptom / message | Cause | Fix |
| --- | --- | --- |
| `Configuration not found: /path/vault.config.json. Run "vault init" to initialize it.` | No config in current directory (or wrong `--config` path). | Run `vault init` at project root or pass `--config <path>`. |
| `Invalid configuration (/path):` followed by field list | Zod validation failed (project not kebab-case, invalid driver/retention value). | Fix the listed fields; project must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. |
| `Unknown command: xyz` (exit 2) | Unknown subcommand. | Use `vault --help`; commands: `init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`, `doctor`. |
| `Unknown option for "backup": --tierr` (exit 2) | Typo or option not supported by that command. | Run `vault backup --help`. |
| `Missing value for --tier` / `Invalid value for --tier: "hourly"` (exit 2) | Flag requires a value (`daily\|weekly\|monthly`). | `--tier daily` or `--tier=weekly`. |
| `Unexpected argument: foo` (exit 2) | Positional arguments are not accepted. | Use documented flags; see command help. |
| `Options incompatibles` / `Incompatible options: --db-only and --files-only` | Conflicting `backup` flags. | Pick one target selector (`--db-only` or `--files-only`); likewise `--dry-run` + `--skip-upload` are exclusive. |
| `Invalid language "de"` (exit 2) | `--lang` accepts only `en` or `fr`. | Use `--lang fr` / `--lang en` or `VAULT_LANG`. |
| `doctor` prints `[FAIL] config` | Config missing/invalid. | Same as configuration errors above. |

### Credentials & encryption errors

| Symptom / message | Cause | Fix |
| --- | --- | --- |
| `Encryption key missing: set VAULT_ENCRYPTION_KEY` (or missing `encryption.keyEnv` name) | Key env var not exported. | Export the 64-hex key, or rename `encryption.keyEnv`. Fallback `BACKUP_ENCRYPTION_KEY` also accepted. |
| `Invalid encryption key: 64 hexadecimal characters required (32 bytes, e.g. openssl rand -hex 32)` | Wrong length/characters (quotes, newline, non-hex). | Generate with `openssl rand -hex 32`; store without surrounding spaces. |
| `Archive refused — ...` during restore/verify or `Unrecognized or corrupted archive (missing ABK1 header)` | Wrong key, truncated/corrupted download, or non-Bulles-Vault object at that key. | Confirm the right key; retry download; check `vault list` size; test another tier/date. |
| `doctor` shows `[FAIL] encryption` | Missing/invalid key format. | Export a valid key; check `.env` loading from the current directory. |
| Backup succeeds but restore fails to decrypt | Key rotated or archives from another environment. | Use the original key for old archives; keep old keys until old archives are purged. |
| `VAULT_GZIP_LEVEL invalide` / `Invalid VAULT_GZIP_LEVEL: "0"` | Value outside 1-9 or not an integer. | Set 1-9 or unset (default 6). |

### Storage (S3 / R2 / MinIO) errors

| Symptom / message | Cause | Fix |
| --- | --- | --- |
| `Missing S3/R2 variables: S3_ENDPOINT, S3_BUCKET, ...` | One or more S3 env vars absent (or renamed in `storage.*Env`). | Export all four vars (or set matching names in config). Legacy `R2_BACKUP_*` accepted as fallback. |
| `S3 storage unreachable: ...` (doctor) | Wrong endpoint, invalid credentials, network/proxy, bucket missing. | Verify endpoint URL (`https://` for R2), bucket name, token scopes (`PutObject`, `GetObject`, `ListObjects`, `DeleteObject`, `CopyObject`). |
| MinIO fails with host/connect errors | Virtual-host addressing used instead of path-style. | Use `http://127.0.0.1:9000` (auto path-style for localhost) or set `S3_FORCE_PATH_STYLE=true`. |
| R2/AWS asks for region error | `storage.region` mismatch (`auto` only for R2). | Set the bucket region for AWS/B2/Scaleway; keep `auto` for R2. |
| `LIST`/upload works but `CopyObject` (weekly/monthly) fails | Credentials lack copy permission or cross-bucket copy not allowed. | Grant `CopyObject` on the bucket; keep same bucket/source and destination. |
| Backup uploaded but `list` shows nothing | Wrong project name, prefix, or bucket; entries only match exact key pattern `<prefix><project>/<kind>/<tier>/...`. | Check `project`, `storage.prefix`, `S3_BUCKET`; avoid modifying object keys manually. |
| Expired/invalid token errors mid-backup | Temporary cloud credentials expired. | Refresh credentials/token; retry. |

### Database export & restore errors

| Symptom / message | Cause | Fix |
| --- | --- | --- |
| `Environment variable DATABASE_URL is missing for driver "postgres"` | Driver configured but URL env missing. | Export the env var named by `database.urlEnv` (or set `driver: "none"`). |
| `Binary pg_dump not found or not executable` / `mysqldump` | Client tools not installed or not in `PATH`. | Install PostgreSQL/MySQL client tools; verify with `pg_dump --version`. |
| `Jeton Turso absent pour ...` / `Turso token missing (...)`) | Remote Turso requires auth token. | Export `TURSO_AUTH_TOKEN` or the env named by `database.tokenEnv`. |
| `SQLite source database not found: /path` | Wrong `file:` path or relative path resolved from wrong cwd. | Use absolute path (`file:/abs/path/app.db`) or run from correct directory. |
| `Divergence de volume sur ...` / `Row count mismatch` | Source changed during Turso export or local write failed. | Retry during low activity; check disk space; ensure source is healthy. |
| `PRAGMA integrity_check failed` | Dump file corrupted or source DB corrupted. | Re-run backup; check source DB; test another archive/tier. |
| `No DB backup found (tier=daily, date=...)` | No archive for selected tier/date/kind. | Run `vault list --kind database`; choose existing `--tier` / `--date`. |
| `No files backup found (tier=...)` | Files disabled or no archive for tier/date. | Check `files.enabled`; run `vault list --kind site`. |
| `DB integrity check failed: ...` on restore | Downloaded/decrypted DB failed verification. | Do not apply; investigate archive/key; try older date/tier. |
| `Host confirmation required to restore to host (--confirm-host host)` | `--apply` to remote target without/invalid confirmation. | Pass `--confirm-host` exactly as `new URL(targetUrl).host`, including port if present. |
| `--confirm-host` rejected although host looks right | Port omitted or extra credentials in comparison. | Use hostname + port from the URL (`db.example.com:5432`), not username/password. |
| `Environment variable DATABASE_URL is missing for --apply` | Target URL env absent for restore apply. | Export target URL env before applying. |
| Restore apply fails on PostgreSQL | Existing dependencies/objects, permissions, or connection issue. | Check `pg_restore` stderr by testing manually; ensure role can drop/create; keep `--confirm-host` correct. |
| SQLite apply leaves app errors | Stale `-wal`/`-shm` handled by CLI; app may hold file open. | Stop application before applying; CLI removes stale WAL/SHM after copy and creates `.pre-restore-<timestamp>` snapshot. |
| `doctor` says `{binary} available, URL is valid` but real connection fails | Doctor checks binary and URL format, not live Postgres/MySQL connectivity. | Verify credentials/network with `psql`/`mysql`; test `vault backup --skip-upload`. |
| `mongodb` driver message | Adapter planned for v0.4, not implemented yet. | Use `none`/files or wait for v0.4; see roadmap. |

### Archive & files errors

| Symptom / message | Cause | Fix |
| --- | --- | --- |
| `Archive refused — path traversal not allowed (..)` / `absolute path not allowed` / `Windows separator not allowed` | `tar.gz` contains unsafe entries. | Do not extract; inspect source archive; re-create from trusted source. |
| `Archive refused — link pointing outside the archive not allowed` / `absolute or outgoing link not allowed` | Symlink/hardlink escaping extraction directory. | Remove such links from the source tree; re-run backup. |
| `tar` command fails during backup | Missing `tar`, unsupported pattern, Windows environment, permission errors. | Ensure Unix `tar` with gzip; run on Linux/macOS; check `files.include` paths and permissions. |
| Extracted `site/` missing files | Files excluded by `files.exclude` defaults (`.git`, `node_modules`, `.env*`, `*.db`, `dist`, `build`, `.backups`, `.restore`, etc.). | Adjust `files.exclude` in config (keep real secrets excluded). |
| Backup or restore hangs/slows on huge trees | `tar` walks all included paths; temp disk space needed in `--out-dir`/`.restore`. | Narrow `files.include` or exclusions; ensure free space; use `--db-only` if files aren't needed. |
| `.restore`/`.backups` growing locally | Local temp archives/outputs accumulate. | Remove old `.restore/<timestamp>` folders and `.backups` archives; they are gitignored. |

### Verification (`vault verify`) errors

| Symptom / exit code | Cause | Fix |
| --- | --- | --- |
| Exit `3` — `No archive found for tier "daily"` | No archive for that tier yet (e.g. only weekly/monthly exists or wrong tier). | Check `vault list`; use an existing `--tier`. |
| Exit `3` — `DB verification failed (...)` | Decryption failed (wrong key/tampered) or DB integrity check failed. | Verify key; test another archive/tier; inspect bucket object integrity. |
| Exit `3` — `Files verification failed (...)` | Decryption/tar validation/path safety failure. | Check key; verify archive was created by this tool; try another date. |
| Exit `1` — missing key/config | Precondition error before verification. | Fix env/config then rerun. |
| `verify` always checks only the latest archive of a tier | By design in v0.3.0 (no `--all` yet). | Use `--tier` variants; `verify --all` planned in v0.4. |

### Automation / CI / language / display

| Symptom | Cause | Fix |
| --- | --- | --- |
| GitHub Actions job fails on missing secrets | Secrets not set in repository settings. | Add `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `VAULT_ENCRYPTION_KEY`, `DATABASE_URL` (+ `TURSO_AUTH_TOKEN` for Turso). |
| Cron job can't find config/env | Cron cwd is home, `.env` not loaded. | `cd /project && ...` in crontab and export env vars explicitly. |
| `backup` warns `No active target` | `database.driver=none` and `files.enabled=false`. | Enable files or set a DB driver. |
| Pipeline gets exit `2` | CLI invocation error (unknown flag/command/value). | Validate command with `--help`; treat `2` as config error in pipeline. |
| Output still English with `VAULT_LANG=fr` | `--lang en` provided or env not exported to process. | Precedence: `--lang` > `VAULT_LANG` > `en`. |
| No ANSI colors in terminal | Output not a TTY, `NO_COLOR` set, or `--ci`/`--no-color`. | Expected for piping/logs; unset `NO_COLOR` for interactive display. |
| `--ci` still prints progress text | `--ci` disables color/prompts, not log verbosity. | Redirect output or parse stdout; no `--quiet` flag in v0.3.0. |
| MinIO integration test skipped | `VAULT_IT_S3_ENDPOINT` not set. | Export `VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000` and start MinIO container. |
| Local MinIO container exits right after start | Volume permission issue with non-root image user. | Use provided `docker-compose.dev.yml` (sets `user: "0:0"`); check `docker logs bulles-vault-minio`. |

## 22. FAQ

**Does Bulles Vault need the application server to be online?**
No. It talks directly to the S3-compatible bucket and (for `--apply`) to the database.

**Where are backups stored?**
Under `<storage.prefix><project>/{database,site}/{daily,weekly,monthly}/` in your bucket.

**Can I back up only files or only the database?**
Yes: `--files-only` / `--db-only`, or set `database.driver: "none"` / `files.enabled: false`.

**What does `--skip-upload` do?**
Compresses, encrypts and writes local archives to `.backups` (default) without S3 access or rotation; if no key is set, a simulation key is used and a warning is printed.

**Is `--dry-run` the same as `--skip-upload`?**
No. `--dry-run` writes nothing and uploads nothing; it only prints the plan and expected rotation (if S3 credentials are available).

**Can I restore without touching production?**
Yes, that is the default: extraction into `.restore/<timestamp>/` with integrity verification.

**How do I rotate the encryption key?**
Run a backup with the new key, wait for old archives to be purged or delete them with `vault delete`, then discard the old key.

**Where is the restore history?**
In `<out-dir>/audit.jsonl` (default `.restore/audit.jsonl`), overridable with `--audit-log`; `docs/RUNBOOK.md` is never modified.

**Does the CLI contain secrets in `vault.config.json`?**
No — only environment variable names. Keep keys/tokens in your environment or secret manager.

**Which languages are supported?**
English (default) and French (`--lang fr` or `VAULT_LANG=fr`), for CLI messages, help, interactive menu and errors.

---

## 23. Tests & development

```bash
npm ci
npm run check         # Biome lint + typecheck + Vitest + tsup build
npm run lint          # Biome lint/format check
npm run format        # Biome format --write
npm run test          # unit tests (MinIO test skipped without endpoint)
npm run test:minio    # real S3 integration test
```

Local MinIO integration:
```bash
docker compose -f docker-compose.dev.yml up -d
VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio
docker compose -f docker-compose.dev.yml down
```
Optional env vars: `VAULT_IT_S3_BUCKET` (default `vault-test`), `VAULT_IT_S3_ACCESS_KEY_ID` / `VAULT_IT_S3_SECRET_ACCESS_KEY` (default `minioadmin`).

CI: `.github/workflows/ci.yml` runs lint/typecheck/tests/build on Ubuntu Node 20/22 + macOS Node 22 and a MinIO integration job; `.github/workflows/release.yml` publishes on `v*` tags (npm publish when `NPM_TOKEN` is set, plus GitHub Release).

---

## 24. Documentation index

- [README.md](README.md) — quick overview
- [docs/CADRAGE.md](docs/CADRAGE.md) — scoping & problem statement
- [docs/BLUEPRINT.md](docs/BLUEPRINT.md) — technical stack & architecture
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — backup/restore flows & modules
- [docs/R2_STORAGE.md](docs/R2_STORAGE.md) — object layout & GFS rotation
- [docs/STANDARD_SAUVEGARDE.md](docs/STANDARD_SAUVEGARDE.md) — project integration checklist
- [docs/SECURITY.md](docs/SECURITY.md) & [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) — security & STRIDE
- [docs/RUNBOOK.md](docs/RUNBOOK.md) — operations & incident procedures
- [docs/ROADMAP.md](docs/ROADMAP.md) — roadmap
- [docs/specs/README.md](docs/specs/README.md) — `SPEC-001` to `SPEC-003`
- [CHANGELOG.md](CHANGELOG.md) — release history
- [CONTRIBUTING.md](CONTRIBUTING.md) — contributing guide

French documentation: [USER GUIDE.fr.md](<USER GUIDE.fr.md>) · [README.fr.md](README.fr.md) · [docs/fr/](docs/fr/).
