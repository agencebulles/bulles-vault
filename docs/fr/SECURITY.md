# Sécurité — Bulles Vault

> [English](../SECURITY.md) | Français

## 1. Chiffrement client (Zero-Knowledge Cloud)

- **Algorithme** : AES-256-GCM authentifié.
- **Format binaire (`ABK1`)** : `[ABK1 (4 o)][IV aléatoire (12 o)][AuthTag GCM (16 o)][Ciphertext]`.
- **Clé** : 256 bits (64 caractères hexadécimaux) via `VAULT_ENCRYPTION_KEY`.
- Le fournisseur S3/R2 ne reçoit jamais de données non chiffrées.

## 2. Gestion des secrets

- Aucun secret n'est stocké dans `vault.config.json` (uniquement des **noms** de variables d'environnement).
- Les archives de fichiers excluent par défaut `.env`, `.env.*`, `*.db`, `*.sqlite`, `.git`, `node_modules`.
- Utiliser des clés S3/R2 avec permissions minimales sur le bucket de sauvegarde uniquement.

## 3. Garde-fous de restauration

- `vault restore` n'écrit **jamais** en production par défaut : il extrait et vérifie dans `.restore/<timestamp>/`.
- L'option `--apply` vers une base distante exige `--confirm-host <hôte>`.
- La suppression distante via `vault delete` exige la saisie exacte du mot de confirmation (`DELETE` en anglais, `SUPPRIMER` en français).
- **Archives tar.gz** : avant toute extraction, refus des chemins absolus, des segments `..`, des séparateurs Windows et des liens symboliques/durs absolus ou remontant l'arborescence (`assertSafeTarGz`).
- **Traçabilité** : chaque restauration est journalisée en JSONL dans `<out-dir>/audit.jsonl` (ou `--audit-log`), sans écriture dans le dépôt.
