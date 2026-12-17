# Runbook — Bulles Vault

> [English](../RUNBOOK.md) | Français

## 1. Vérification périodique

```bash
npx bulles-vault list
npx bulles-vault verify --tier daily
```

## 2. Restauration d'urgence (mode sûr puis application)

1. Télécharger, déchiffrer et vérifier dans `.restore/<timestamp>/` :
   ```bash
   npx bulles-vault restore --tier daily
   ```
2. Inspecter le contenu extrait dans `.restore/<timestamp>/`.
3. Pour appliquer vers la base cible (avec snapshot préalable pour SQLite) :
   ```bash
   npx bulles-vault restore --tier daily --apply --confirm-host <hote-cible>
   ```

## 3. Compromission d'un secret

1. Révoquer immédiatement le jeton concerné (`S3_SECRET_ACCESS_KEY`, `TURSO_AUTH_TOKEN`, etc.).
2. En cas de compromission de `VAULT_ENCRYPTION_KEY`, générer une nouvelle clé (`openssl rand -hex 32`), relancer `vault backup`, puis purger les anciennes archives chiffrées avec l'ancienne clé.

## 4. Journal des tests de restauration

> Les restaurations sont journalisées automatiquement en JSONL dans `<out-dir>/audit.jsonl` (ou `--audit-log`), hors dépôt.
