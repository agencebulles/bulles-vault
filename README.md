# Bulles Vault

> English | [Français](README.fr.md)

> Standalone open-source CLI to **back up, encrypt (AES-256-GCM), verify and restore in one click** databases and files to any S3-compatible storage (Cloudflare R2, AWS S3, Backblaze B2, MinIO) — even when the main site is offline.

- **Version**: `0.3.0`
- **License**: MIT
- **Supported databases**: Turso (libSQL), SQLite, PostgreSQL, MySQL/MariaDB
- **Storage**: any S3-compatible bucket (Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO)
- **Interface language**: English (default) or French (`--lang fr` / `VAULT_LANG=fr`)

## Quick start

```bash
# Initialize a project (generates vault.config.json + AES-256 key + CI workflow)
npx bulles-vault init

# Launch the interactive menu (↑/↓ arrows + Enter)
npx bulles-vault

# CI / automation mode
npx bulles-vault backup --ci
npx bulles-vault backup --dry-run          # plan without writing or uploading
npx bulles-vault list
npx bulles-vault verify --tier daily       # exit 3 on failure
npx bulles-vault restore --tier daily
npx bulles-vault prune --dry-run

# Diagnostics (config, key, S3, DB, backup freshness)
npx bulles-vault doctor
npx bulles-vault doctor --json

# Guided restore (tier, date, summary, confirmation)
npx bulles-vault restore --interactive

# Help and version
npx bulles-vault --version
npx bulles-vault backup --help             # per-command help (executes nothing)

# French interface
npx bulles-vault --lang fr
VAULT_LANG=fr npx bulles-vault doctor
```

Exit codes: `0` ok · `1` error · `2` usage · `3` verification failure.

## Environment variables

```bash
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_BUCKET=my-backups
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
VAULT_ENCRYPTION_KEY=<64-hex-chars> # openssl rand -hex 32
# VAULT_GZIP_LEVEL=6                 # 1-9 (default 6)
# S3_FORCE_PATH_STYLE=true           # automatic for localhost / MinIO
# VAULT_LANG=en                      # en (default) | fr

# Depending on the driver configured in vault.config.json:
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
# or DATABASE_URL=postgres://... | mysql://... | file:local.db
```

## Security

- **Zero-Knowledge Cloud**: `gzip`/`tar.gz` compression + client-side **AES-256-GCM** encryption (`ABK1`) before upload.
- **Safe restore by default**: `vault restore` extracts and verifies into `.restore/<timestamp>/` without touching production. `--apply` requires `--confirm-host <host>` for any remote database.
- **GFS rotation**: 7 daily, 4 weekly (Sunday), 3 monthly (first Sunday of the month), configurable in `vault.config.json`.

## Development

```bash
npm install
npm run check        # biome lint + typecheck + vitest + tsup build
npm run lint         # Biome (lint + format check)
npm run test:minio   # real S3 integration (local MinIO required)
```

Local MinIO integration test:
```bash
docker compose -f docker-compose.dev.yml up -d
VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio
docker compose -f docker-compose.dev.yml down
```

## Documentation

- [USER GUIDE.md](<USER GUIDE.md>) — complete, exhaustive user guide
- [docs/ROADMAP.md](docs/ROADMAP.md) — roadmap & milestones
- [docs/specs/README.md](docs/specs/README.md) — technical specifications (`SPEC-001` to `SPEC-003`)
- [docs/SECURITY.md](docs/SECURITY.md) & [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) — security & STRIDE
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture & flows
- [CONTRIBUTING.md](CONTRIBUTING.md) — open-source contribution guide

French documentation: [README.fr.md](README.fr.md) · [docs/fr/](docs/fr/).
