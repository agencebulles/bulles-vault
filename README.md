# Bulles Vault

> Outil CLI open source et autonome pour **sauvegarder, chiffrer (AES-256-GCM), vérifier et restaurer en un clic** bases de données et fichiers vers tout stockage compatible S3 (Cloudflare R2, AWS S3, Backblaze B2, MinIO) — même si le site principal est hors ligne.

- **Statut** : v0.2.0-draft — architecture CLI Open Source multi-DB / multi-projets
- **Licence** : MIT
- **Bases supportées (cible)** : Turso (libSQL), SQLite, PostgreSQL, MySQL/MariaDB, MongoDB
- **Stockage** : tout bucket S3-compatible (Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO)

## Pourquoi

- Un seul outil portable (`npx bulles-vault` ou binaire natif) pour tous vos projets, sans dépendre d'une API web applicative.
- Chiffrement **AES-256-GCM côté client** avant envoi : votre fournisseur cloud ne lit jamais vos données.
- Rotation **GFS** (7 quotidiennes, 4 hebdomadaires, 3 mensuelles) + vérification d'intégrité à la restauration (`PRAGMA integrity_check`, `pg_restore --list`, etc.).

## Structure du projet

```text
bulles-vault/
├── src/
│   ├── cli/                # Menu interactif (flèches ↑/↓) & sous-commandes CI
│   ├── core/               # Chiffrement AES-256-GCM, rotation GFS, compression, config
│   └── adapters/
│       ├── db/             # turso, sqlite, postgres, mysql, mongodb
│       └── storage/        # s3 (Cloudflare R2, S3, B2, MinIO)
├── docs/
│   ├── specs/              # SPEC-001..003 (CLI, chiffrement/GFS, restauration)
│   ├── ROADMAP.md          # Prochaines étapes Open Source
│   └── ...                 # Cadrage, sécurité, threat model, runbook
├── tests/                  # Suite de tests (crypto, rotation, adaptateurs)
├── CONTRIBUTING.md
└── LICENSE                 # MIT
```

## Documentation

- [docs/ROADMAP.md](docs/ROADMAP.md) — prochaines étapes & jalons
- [docs/specs/README.md](docs/specs/README.md) — spécifications techniques
- [docs/SECURITY.md](docs/SECURITY.md) & [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) — sécurité & STRIDE
- [CONTRIBUTING.md](CONTRIBUTING.md) — guide de contribution open source
