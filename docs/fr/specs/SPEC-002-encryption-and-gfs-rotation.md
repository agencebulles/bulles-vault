# SPEC-002 — Chiffrement client & rotation GFS

> [English](../../specs/SPEC-002-encryption-and-gfs-rotation.md) | Français

- **Statut** : Brouillon (reprise du socle validé `agencebulles-website`)

## 1. Chiffrement côté client (Zero-Knowledge Cloud)

- Algorithme : **AES-256-GCM** avec clé 256 bits (`VAULT_ENCRYPTION_KEY`, 64 car. hex).
- Format binaire : `ABK1 (4) | IV (12) | AuthTag (16) | Ciphertext`.
- Streaming : chiffrement/déchiffrement fichier par flux (l'AuthTag est écrit à l'offset 16 après la fin du flux), compatible avec le format buffer historique `ABK1`.
- Compression préalable : `gzip` en streaming niveau configurable `VAULT_GZIP_LEVEL` (1-9, défaut 6) pour la DB, ou `tar -czf` pour les fichiers.
- Transfert S3 : upload multipart en streaming (`@aws-sdk/lib-storage`, partSize 5 Mo) et téléchargement direct vers fichier ; aucune archive complète en mémoire.
- Le fournisseur S3/R2 ne reçoit jamais de données non chiffrées.

## 2. Arborescence & rotation GFS

- Clés R2/S3 :
  - `backups/<project>/database/{daily,weekly,monthly}/db-YYYYMMDD-HHMM.<ext>.gz.enc`
  - `backups/<project>/site/{daily,weekly,monthly}/site-YYYYMMDD-HHMM.tar.gz.enc`
- Paliers : `daily` systématique, `weekly` le dimanche, `monthly` le 1er dimanche du mois.
- Transport optimisé : un seul `PUT` (`daily`) puis `CopyObject` serveur-side pour `weekly`/`monthly` ; un seul `LIST` S3 par exécution de `backup`/`prune` pour la rotation GFS.
- Rétention par défaut : **7 quotidiennes, 4 hebdomadaires, 3 mensuelles** (configurable dans `vault.config.json`).
