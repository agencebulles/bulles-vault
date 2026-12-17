# Bulles Vault

> Outil CLI open source et autonome pour **sauvegarder, chiffrer (AES-256-GCM), vérifier et restaurer en un clic** bases de données et fichiers vers tout stockage compatible S3 (Cloudflare R2, AWS S3, Backblaze B2, MinIO) — même si le site principal est hors ligne.

- **Version** : `0.3.0`
- **Licence** : MIT
- **Bases supportées** : Turso (libSQL), SQLite, PostgreSQL, MySQL/MariaDB
- **Stockage** : tout bucket S3-compatible (Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO)

## Démarrage rapide

```bash
# Initialiser un projet (génère vault.config.json + clé AES-256 + workflow CI)
npx bulles-vault init

# Lancer le menu interactif (flèches ↑/↓ + Entrée)
npx bulles-vault

# Mode CI / automatisation
npx bulles-vault backup --ci
npx bulles-vault backup --dry-run          # plan sans écriture ni upload
npx bulles-vault list
npx bulles-vault verify --tier daily       # exit 3 si échec
npx bulles-vault restore --tier daily
npx bulles-vault prune --dry-run

# Diagnostic (config, clé, S3, DB, ancienneté des sauvegardes)
npx bulles-vault doctor
npx bulles-vault doctor --json

# Restauration guidée (palier, date, récapitulatif, confirmation)
npx bulles-vault restore --interactive

# Aide et version
npx bulles-vault --version
npx bulles-vault backup --help             # aide par commande (n'exécute rien)
```

Codes de sortie : `0` ok · `1` erreur · `2` usage · `3` échec de vérification.

## Variables d'environnement

```bash
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_BUCKET=my-backups
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
VAULT_ENCRYPTION_KEY=<64-hex-chars> # openssl rand -hex 32
# VAULT_GZIP_LEVEL=6                 # 1-9 (défaut 6)
# S3_FORCE_PATH_STYLE=true           # auto pour localhost / MinIO

# Selon le driver choisi dans vault.config.json :
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
# ou DATABASE_URL=postgres://... | mysql://... | file:local.db
```

## Sécurité

- **Zero-Knowledge Cloud** : compression `gzip`/`tar.gz` + chiffrement **AES-256-GCM** côté client (`ABK1`) avant envoi.
- **Restauration sûre par défaut** : `vault restore` extrait et vérifie dans `.restore/<timestamp>/` sans toucher à la production. L'option `--apply` requiert `--confirm-host <hôte>` pour toute base distante.
- **Rotation GFS** : 7 quotidiennes, 4 hebdomadaires (dimanche), 3 mensuelles (1er dimanche du mois), configurable dans `vault.config.json`.

## Développement

```bash
npm install
npm run check        # biome lint + typecheck + vitest + tsup build
npm run lint         # Biome (lint + format check)
npm run test:minio   # intégration S3 réelle (MinIO local requis)
```

Test d'intégration MinIO local :
```bash
docker compose -f docker-compose.dev.yml up -d
VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio
docker compose -f docker-compose.dev.yml down
```

## Documentation

- [docs/ROADMAP.md](docs/ROADMAP.md) — feuille de route & jalons
- [docs/specs/README.md](docs/specs/README.md) — spécifications techniques (`SPEC-001` à `SPEC-003`)
- [docs/SECURITY.md](docs/SECURITY.md) & [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) — sécurité & STRIDE
- [CONTRIBUTING.md](CONTRIBUTING.md) — guide de contribution open source
