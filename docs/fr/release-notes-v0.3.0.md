# Notes de release — v0.3.0

> [English](../release-notes-v0.3.0.md) | Français

> CLI autonome de sauvegarde chiffrée (AES-256-GCM) multi-bases et multi-S3. Aucun changement cassant.

## Nouvelles fonctionnalités
- `vault doctor` : diagnostic complet (config, clé, stockage S3, base de données, ancienneté des sauvegardes) avec sortie lisible ou `--json` et code de sortie exploitable en CI.
- `vault restore --interactive` : sélection guidée du palier, de la date, récapitulatif et confirmations avant restauration (le menu utilise ce parcours).
- Parser CLI strict : aide par sous-commande sans exécution, `-v/--version`, support `--flag=valeur`, rejet explicite des options inconnues, codes de sortie standardisés (`0` ok, `1` erreur, `2` usage, `3` échec de vérification).
- `--dry-run` réel sur `backup`, `prune` et `delete` (plan sans écriture ni upload) ; `--ci` et `--no-color` pour des logs plats.
- Stockage : copie serveur-side (`CopyObject`) pour les paliers GFS `weekly`/`monthly` et upload S3 multipart ; compatibilité MinIO via path-style automatique pour les endpoints locaux.
- Fichiers : suppression des buffers complets en mémoire (gzip, chiffrement `ABK1` et transferts S3 en streaming) ; niveau gzip configurable via `VAULT_GZIP_LEVEL` (1-9, défaut 6).
- Journal d'audit JSONL des restaurations (`<out-dir>/audit.jsonl` ou `--audit-log`), hors dépôt.

## Améliorations
- Rotation GFS avec un seul listing S3 par sauvegarde et par `prune` ; client/config S3 mutualisés.
- Erreurs et confirmations plus explicites ; `formatBytes` gère Go/To ; restauration guidée sortie du mode silencieux.
- Documentation synchronisée : README, SPEC-001/002/003, ARCHITECTURE, SECURITY, THREAT_MODEL, ROADMAP, CHANGELOG.
- Qualité : Biome (lint + format), 46 tests unitaires, test d'intégration MinIO local/CI, matrice CI Ubuntu Node 20/22 + macOS 22.

## Corrections & sécurité
- Validation anti-traversée des archives `tar.gz` avant extraction : refus des chemins absolus, segments `..`, séparateurs Windows et liens symboliques/durs sortants.
- La restauration ne modifie plus `docs/fr/RUNBOOK.md`.
- Compatibilité ascendante conservée pour les archives `ABK1` existantes.

---
*Dépôt : https://github.com/guysilvere/bulles-vault*
