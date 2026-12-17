# Runbook — Bulles Vault

> English | [Français](fr/RUNBOOK.md)

## 1. Periodic verification

```bash
npx bulles-vault list
npx bulles-vault verify --tier daily
```

## 2. Emergency restore (safe mode, then apply)

1. Download, decrypt and verify into `.restore/<timestamp>/`:
   ```bash
   npx bulles-vault restore --tier daily
   ```
2. Inspect the extracted content in `.restore/<timestamp>/`.
3. To apply to the target database (with a prior snapshot for SQLite):
   ```bash
   npx bulles-vault restore --tier daily --apply --confirm-host <target-host>
   ```

## 3. Secret compromise

1. Immediately revoke the affected token (`S3_SECRET_ACCESS_KEY`, `TURSO_AUTH_TOKEN`, etc.).
2. If `VAULT_ENCRYPTION_KEY` is compromised, generate a new key (`openssl rand -hex 32`), run `vault backup` again, then purge old archives encrypted with the old key.

## 4. Restore test log

> Restores are logged automatically as JSONL in `<out-dir>/audit.jsonl` (or `--audit-log`), outside the repository.
