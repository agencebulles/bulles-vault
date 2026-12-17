# Standard d'intégration des projets — Bulles Vault

> [English](../STANDARD_SAUVEGARDE.md) | Français

> Contrat minimal pour connecter n'importe quel projet à `bulles-vault`.

## 1. Fichier `vault.config.json`

Généré via `vault init` à la racine du projet :

```json
{
  "project": "mon-projet",
  "database": { "driver": "turso", "urlEnv": "TURSO_DATABASE_URL", "tokenEnv": "TURSO_AUTH_TOKEN" },
  "files": { "enabled": true, "include": ["."], "exclude": [".git", "node_modules", ".env*"] },
  "storage": { "driver": "s3", "endpointEnv": "S3_ENDPOINT", "bucketEnv": "S3_BUCKET", "accessKeyEnv": "S3_ACCESS_KEY_ID", "secretKeyEnv": "S3_SECRET_ACCESS_KEY", "region": "auto", "prefix": "backups/" },
  "retention": { "daily": 7, "weekly": 4, "monthly": 3 },
  "encryption": { "keyEnv": "VAULT_ENCRYPTION_KEY" }
}
```

## 2. Checklist d'enrôlement d'un projet

- [ ] Exécuter `npx bulles-vault init` à la racine du dépôt.
- [ ] Stocker `VAULT_ENCRYPTION_KEY` dans le gestionnaire de secrets et les secrets GitHub Actions.
- [ ] Configurer les variables S3/R2 (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
- [ ] Tester en local avec `npx bulles-vault backup --skip-upload`.
- [ ] Vérifier une restauration avec `npx bulles-vault restore --tier daily` (extraction dans `.restore/`).
