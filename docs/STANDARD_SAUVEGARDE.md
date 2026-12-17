# Project integration standard — Bulles Vault

> English | [Français](fr/STANDARD_SAUVEGARDE.md)

> Minimal contract to connect any project to `bulles-vault`.

## 1. `vault.config.json` file

Generated via `vault init` at the project root:

```json
{
  "project": "my-project",
  "database": { "driver": "turso", "urlEnv": "TURSO_DATABASE_URL", "tokenEnv": "TURSO_AUTH_TOKEN" },
  "files": { "enabled": true, "include": ["."], "exclude": [".git", "node_modules", ".env*"] },
  "storage": { "driver": "s3", "endpointEnv": "S3_ENDPOINT", "bucketEnv": "S3_BUCKET", "accessKeyEnv": "S3_ACCESS_KEY_ID", "secretKeyEnv": "S3_SECRET_ACCESS_KEY", "region": "auto", "prefix": "backups/" },
  "retention": { "daily": 7, "weekly": 4, "monthly": 3 },
  "encryption": { "keyEnv": "VAULT_ENCRYPTION_KEY" }
}
```

## 2. Project onboarding checklist

- [ ] Run `npx bulles-vault init` at the repository root.
- [ ] Store `VAULT_ENCRYPTION_KEY` in the secret manager and GitHub Actions secrets.
- [ ] Configure S3/R2 variables (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
- [ ] Test locally with `npx bulles-vault backup --skip-upload`.
- [ ] Verify a restore with `npx bulles-vault restore --tier daily` (extraction into `.restore/`).
