# SPEC-002 — Chiffrement client & rotation GFS

- **Statut** : Brouillon (reprise du socle validé `agencebulles-website`)

## 1. Chiffrement côté client (Zero-Knowledge Cloud)

- Algorithme : **AES-256-GCM** avec clé 256 bits (`VAULT_ENCRYPTION_KEY`, 64 car. hex).
- Format binaire : `[IV 12 octets][AuthTag 16 octets][Ciphertext]`.
- Compression préalable : `gzip` niveau 9 (DB) ou `tar -czf` (fichiers).
- Le fournisseur S3/R2 ne reçoit jamais de données non chiffrées.

## 2. Arborescence & rotation GFS

- Clés R2/S3 :
  - `backups/<project>/database/{daily,weekly,monthly}/db-YYYYMMDD-HHMM.<ext>.gz.enc`
  - `backups/<project>/site/{daily,weekly,monthly}/site-YYYYMMDD-HHMM.tar.gz.enc`
- Paliers : `daily` systématique, `weekly` le dimanche, `monthly` le 1er dimanche du mois.
- Rétention par défaut : **7 quotidiennes, 4 hebdomadaires, 3 mensuelles** (configurable dans `vault.config.json`).
