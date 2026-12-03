# Specs — Bulles Vault

Les specs sont créées en phase 5, après validation du schéma de données.

## Backlog de specs prévues

| ID | Titre | Dépend de | Statut |
| --- | --- | --- | --- |
| SPEC-001 | Registre projets/environnements + import Coolify | DATABASE | DRAFT à écrire |
| SPEC-002 | Sauvegarde Turso + config + source + inventaire médias | SPEC-001 | à écrire |
| SPEC-003 | Chiffrement, keyring et coffre de jetons | SPEC-001 | à écrire |
| SPEC-004 | Restauration bleu/vert, vérification et rollback | SPEC-002, SPEC-003 | à écrire |
| SPEC-005 | Console de secours (Worker) + kit hors ligne | SPEC-004 | à écrire |
| SPEC-006 | Intégration admin Agence Bulles (lien/SSO) | SPEC-001 | à écrire |

## Règles

- Toute création/modification d'une spec validée = `⛔ STOP` + validation humaine.
- Chaque spec est accompagnée de `docs/tests/SCENARIOS-XXX.md` (format Purpose + étapes numérotées).
- Écriture atomique : base locale `bulles-vault.local.db` + fichier Markdown.
