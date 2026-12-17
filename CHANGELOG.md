# Changelog — Bulles Vault

Format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versionnage [SemVer](https://semver.org/lang/fr/).

## [0.2.0] - 2026-12-17

### Ajouté
- CLI TypeScript autonome (`npx bulles-vault` / `vault`) compilé avec `tsup`.
- Noyau `src/core/` : chiffrement AES-256-GCM (`ABK1`), rotation GFS configurable (`7/4/3`), configuration `vault.config.json` validée par Zod, compression `gzip`/`tar.gz`.
- Adaptateurs DB (`turso`, `sqlite`, `postgres`, `mysql`) et stockage S3 universel (`Cloudflare R2`, `AWS S3`, `Backblaze B2`, `Scaleway`, `MinIO`).
- Menu terminal interactif (`↑`/`↓` + `Entrée`) et sous-commandes CI (`init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`).
- Suite de tests Vitest et workflows GitHub Actions (`ci.yml`, `release.yml`).
