# Bulles Vault — console de sauvegarde & restauration

> Sauvegarder, vérifier et restaurer en un clic tous les SaaS et sites de l'écosystème Agence Bulles, même quand le site principal est hors ligne.

- **Statut** : cadrage terminé — aucun code applicatif encore (phases 0–2)
- **Version** : `0.1.0`
- **Port local réservé** : `5180` (`https://vault.test`)
- **Hébergement cible** : hôte **indépendant** des applications sauvegardées
- **Stockage** : Cloudflare R2 (artefacts chiffrés) + Turso (métadonnées)

## Pourquoi

- Les sauvegardes sont aujourd'hui **fragmentées** : GitHub Actions pour `agencebulles-website`, script dédié pour `lodgi`, rien de centralisé pour les autres.
- Aucune **vue d'ensemble** : ni âge, ni intégrité, ni succès du dernier test de restauration.
- Restaurer exige un terminal, des jetons dispersés et une procédure différente par projet.
- Si `agencebulles.net` tombe, l'accès aux sauvegardes tombe avec lui.

## Principes

- **Pull, pas push** : Vault tire les sauvegardes via les API (Turso, Coolify, R2, GitHub). Aucun agent à installer dans les projets.
- **Sauvegarde = artefact vérifié** : checksum relu après upload + test de restauration éphémère. Une sauvegarde non restaurée n'existe pas.
- **Restauration bleu/vert** : nouvelle base + bascule de variable, jamais d'écrasement direct. Rollback immédiat.
- **Séparation des risques** : console sur un hôte et un domaine distincts, secrets chiffrés, R2 verrouillé, kit de secours hors ligne.
- **3-2-1** : 3 copies, 2 supports, 1 hors site (R2 + copie froide + kit local).

## Documentation

| Document | Contenu |
| --- | --- |
| [docs/CADRAGE.md](docs/CADRAGE.md) | problème, périmètre, KPIs, hypothèses |
| [docs/BLUEPRINT.md](docs/BLUEPRINT.md) | stack proposée, architecture, décisions, risques |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | composants, flux de sauvegarde/restauration, API |
| [docs/R2_STORAGE.md](docs/R2_STORAGE.md) | buckets, arborescence, manifestes, cycle de vie |
| [docs/DATABASE.md](docs/DATABASE.md) | schéma Turso/Drizzle |
| [docs/STANDARD_SAUVEGARDE.md](docs/STANDARD_SAUVEGARDE.md) | contrat d'intégration de chaque projet |
| [docs/SECURITY.md](docs/SECURITY.md) | authentification, secrets, jetons, audit |
| [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | analyse STRIDE |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | procédures, incidents, tests de restauration |
| [docs/PROJECTS.md](docs/PROJECTS.md) | registre seed des applications à couvrir |
| [docs/ROADMAP.md](docs/ROADMAP.md) | phases 0–10 et jalons |

Fichiers locaux non versionnés : `docs/credentials.md`, `.env*`, `restore-kit/`.

## Démarrage local (après phase 2 validée)

```bash
docker compose -f docker-compose.dev.yml up
# https://vault.test — base fichier locale : file:bulles-vault.local.db
```

## Règles

- Aucun secret dans le dépôt, un `.env.example` sans valeur.
- Toute modification du schéma ou des procédures met à jour la doc dans le même changement.
- Restauration, rotation de clé et suppression d'artefact = **jalon humain**.
- Branche de travail `testing`, merge via PR uniquement.
