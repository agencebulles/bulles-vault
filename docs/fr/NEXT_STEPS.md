# Direction & Prochaines étapes — Bulles Vault

> [English](../NEXT_STEPS.md) | Français

- **Statut** : **CLI Open Source universel** en **TypeScript (`tsup` / `npm`)**, exécutable via `npx bulles-vault`.

## 1. Architecture actuelle (`v0.3.0`)

- **Autonome** : fonctionne même si l'application et son API sont totalement hors ligne.
- **Zero-Knowledge Cloud** : compression `gzip`/`tar.gz` + chiffrement **AES-256-GCM côté client** (`ABK1`) avant envoi.
- **Multi-bases (`DatabaseAdapter`)** : `turso` (libSQL), `sqlite`, `postgres` (`pg_dump`/`pg_restore`), `mysql`/`mariadb` (`mysqldump`/`mysql`), `none`.
- **Multi-stockage S3 (`StorageAdapter`)** : Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO.
- **Double usage** : menu interactif au clavier (`↑`/`↓` + `Entrée`) pour l'humain, et commandes CI non-interactives pour GitHub Actions / cron.
- **Streaming** : gzip/chiffrement `ABK1` côté client et upload multipart S3 sans buffer complet en mémoire ; journal d'audit JSONL.
- **Bilingue** : anglais principal, français disponible via `--lang fr` / `VAULT_LANG=fr`.

## 2. Prochaines étapes (Publication & v0.4+)

1. ✅ v0.3.0 taguée et GitHub Release publiée ; dépôt public sur https://github.com/guysilvere/bulles-vault. Reste : ajouter le secret `NPM_TOKEN` pour activer `npm publish` au prochain tag, ajouter les badges README.
2. Extensions v0.4+ : adaptateur `mongodb` (`mongodump` / `mongorestore`), notifications webhooks (Discord / Slack / e-mail), `verify --all`, `vault clean` (Issues #9–#12).
