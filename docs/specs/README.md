# Specs — Bulles Vault

## Catalogue des specs

| ID | Titre | Dépend de | Statut |
| --- | --- | --- | --- |
| [SPEC-001](SPEC-001-cli-et-adaptateurs.md) | CLI universel, `vault.config.json` & adaptateurs DB/S3 | — | Brouillon |
| [SPEC-002](SPEC-002-chiffrement-et-rotation-gfs.md) | Chiffrement client AES-256-GCM & rotation GFS | SPEC-001 | Brouillon |
| [SPEC-003](SPEC-003-restauration-verifiee.md) | Restauration vérifiée en un clic | SPEC-001, SPEC-002 | Brouillon |
| SPEC-004 | Console web de supervision (optionnelle, v2) | SPEC-001..003 | Planifié |

## Règles

- Toute modification d'une spec validée = `⛔ STOP` + validation humaine.
- Chaque spec implémentée est couverte par des tests unitaires et d'intégration dans `tests/`.
