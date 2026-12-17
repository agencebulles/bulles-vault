# Direction & Prochaines étapes — Bulles Vault

- **Statut** : **CLI Open Source universel** en **TypeScript (`tsup` / `npm`)**, exécutable via `npx bulles-vault`.

## 1. Architecture actuelle (`v0.3.0`)

- **Autonome** : fonctionne même si l'application et son API sont totalement hors ligne.
- **Zero-Knowledge Cloud** : compression `gzip`/`tar.gz` + chiffrement **AES-256-GCM côté client** (`ABK1`) avant envoi.
- **Multi-bases (`DatabaseAdapter`)** : `turso` (libSQL), `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql`/`mariadb` (`mysqldump`/`mysql`), `none`.
- **Multi-stockage S3 (`StorageAdapter`)** : Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO.
- **Double usage** : menu interactif au clavier (`↑`/`↓` + `Entrée`) pour l'humain, et commandes CI non-interactives pour GitHub Actions / cron.

## 2. Prochaines étapes (Publication & v0.3+)

1. Ouvrir la Pull Request `testing` → `main` et tagger `v0.2.0`.
2. Publier le dépôt public `guysilvere/bulles-vault` et le package `npm` (workflow `release.yml`).
3. Extensions v0.3+ : adaptateur `mongodb` (`mongodump` / `mongorestore`) et notifications webhooks (Discord / Slack / e-mail).
