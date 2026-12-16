# SPEC-003 — Restauration vérifiée en un clic

- **Statut** : Brouillon

## 1. Processus de restauration (`vault restore`)

- Fonctionne **même si le site et son API sont totalement hors ligne** (accès direct au bucket S3/R2).
- Étapes automatiques :
  1. Résolution de la sauvegarde (dernière en date ou `--date YYYYMMDD --tier daily|weekly|monthly`).
  2. Téléchargement depuis S3/R2 + déchiffrement AES-256-GCM.
  3. Vérification d'intégrité obligatoire avant toute extraction (`PRAGMA integrity_check` pour SQLite/Turso, `pg_restore --list` pour Postgres, test d'archive `tar -tzf` pour les fichiers).
  4. Extraction dans `.restore/<date>/` (mode sûr par défaut : **aucune écriture sur la prod**).
- Option `--apply` : exige `--confirm-host <hôte>` et crée systématiquement un snapshot de sauvegarde préalable (`pre-restore`) avant d'appliquer.
- Journalisation automatique du test de restauration dans `docs/RUNBOOK.md` (si présent).
