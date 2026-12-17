# Changelog — Bulles Vault

Format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versionnage [SemVer](https://semver.org/lang/fr/).
Version anglaise (principale) : [CHANGELOG.md](CHANGELOG.md).

## [Unreleased]

### Ajouté
- Guide utilisateur complet et exhaustif : `USER GUIDE.md` (anglais) et `USER GUIDE.fr.md` (français), référencés depuis le README.
- CLI et documentation bilingues : l'anglais devient la langue principale, le français reste disponible via `--lang fr` ou `VAULT_LANG=fr` ; tous les messages, aides, menus et erreurs utilisateur proviennent du catalogue `src/i18n.ts`.
- Documentation principale en anglais dans `docs/` et `docs/specs/`, miroirs français dans `docs/fr/` ; `README.md` (EN) + `README.fr.md` (FR), `CONTRIBUTING.md` (EN) + `CONTRIBUTING.fr.md` (FR), `CHANGELOG.md` (EN) + `CHANGELOG.fr.md` (FR).
- Spécifications renommées avec des noms de fichiers anglais : `SPEC-001-cli-and-adapters.md`, `SPEC-002-encryption-and-gfs-rotation.md`, `SPEC-003-verified-restore.md`.

## [0.3.0] - 2026-12-17

### Ajouté
- Validation anti-traversée des archives `tar.gz` (chemins absolus, `..`, liens symboliques/durs sortants refusés avant extraction) et journal d'audit JSONL hors dépôt (`<out-dir>/audit.jsonl` ou `--audit-log`).
- Upload unique par sauvegarde (`daily`) + copie serveur-side `CopyObject` vers `weekly`/`monthly` ; client S3 et listing mutualisés (1 `LIST` par sauvegarde et par `prune`).
- Commande `vault doctor` (rapport lisible ou `--json`, exit 1 si échec) : config, clé, stockage S3, base de données et ancienneté des sauvegardes.
- Restauration guidée `vault restore --interactive` : choix du palier, de la date, récapitulatif et confirmations (mode sûr puis application cible).
- Parser d'arguments strict (`--flag=valeur`, options inconnues rejetées, arguments positionnels refusés), aide par sous-commande (`vault <cmd> --help` n'exécute rien), `-v/--version`.
- Codes de sortie standardisés (0 ok, 1 erreur, 2 usage, 3 échec vérification) et `--dry-run` réel sur `backup`/`delete` (aucune écriture).
- `--ci` / `--no-color` : couleurs désactivées hors TTY ou sur demande.
- Qualité : Biome (lint + format) intégré à `npm run check` et à la CI, matrice CI Ubuntu Node 20/22 + macOS Node 22, test d'intégration S3 réel MinIO (`npm run test:minio`, `docker-compose.dev.yml`, job CI dédié).
- `forcePathStyle` automatique pour les endpoints locaux (`localhost`/`127.0.0.1`) ou via `S3_FORCE_PATH_STYLE=true` (MinIO).

### Modifié
- `--dry-run` n'est plus un alias de `--skip-upload` ; `backup --dry-run` affiche cibles, clés GFS et rotation prévisionnelle.
- La restauration ne modifie plus `docs/RUNBOOK.md` (journal JSONL dédié à la place).
- Streaming : compression gzip, chiffrement/déchiffrement `ABK1` et transferts S3 passent en streaming ; plus de buffer complet en mémoire, empreinte indépendante de la taille des archives.
- Gzip niveau configurable via `VAULT_GZIP_LEVEL` (1-9, défaut 6 au lieu de 9 fixe).
- Upload S3 multipart (`@aws-sdk/lib-storage`, partSize 5 Mo) et téléchargement direct vers fichier pour `backup`, `restore` et `verify`.
- Compatibilité ascendante conservée pour les archives `ABK1` existantes.

## [0.2.0] - 2026-12-17

### Ajouté
- CLI TypeScript autonome (`npx bulles-vault` / `vault`) compilé avec `tsup`.
- Noyau `src/core/` : chiffrement AES-256-GCM (`ABK1`), rotation GFS configurable (`7/4/3`), configuration `vault.config.json` validée par Zod, compression `gzip`/`tar.gz`.
- Adaptateurs DB (`turso`, `sqlite`, `postgres`, `mysql`) et stockage S3 universel (`Cloudflare R2`, `AWS S3`, `Backblaze B2`, `Scaleway`, `MinIO`).
- Menu terminal interactif (`↑`/`↓` + `Entrée`) et sous-commandes CI (`init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`).
- Suite de tests Vitest et workflows GitHub Actions (`ci.yml`, `release.yml`).
