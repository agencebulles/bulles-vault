# SPEC-003 — Restauration vérifiée en un clic

> [English](../../specs/SPEC-003-verified-restore.md) | Français

- **Statut** : Brouillon

## 1. Processus de restauration (`vault restore`)

- Fonctionne **même si le site et son API sont totalement hors ligne** (accès direct au bucket S3/R2).
- Étapes automatiques :
  1. Résolution de la sauvegarde (dernière en date ou `--date YYYYMMDD --tier daily|weekly|monthly` ; sélection guidée avec `--interactive` : palier → date → récapitulatif → confirmation).
  2. Téléchargement depuis S3/R2 + déchiffrement AES-256-GCM.
  3. Vérification d'intégrité obligatoire avant toute extraction (`PRAGMA integrity_check` pour SQLite/Turso, `pg_restore --list` pour Postgres ; pour les fichiers : `tar -tzf` + contrôle anti-traversée).
  4. Extraction dans `.restore/<date>/` (mode sûr par défaut : **aucune écriture sur la prod**). Les archives contenant un chemin absolu, `..` ou un lien symbolique/dur sortant sont refusées avant extraction.
- Option `--apply` : exige `--confirm-host <hôte>` et crée systématiquement un snapshot de sauvegarde préalable (`pre-restore`) avant d'appliquer.
- Journalisation automatique de chaque restauration en JSONL dans `<out-dir>/audit.jsonl` (surchargeable via `--audit-log <chemin>`) ; le dépôt n'est jamais modifié.
