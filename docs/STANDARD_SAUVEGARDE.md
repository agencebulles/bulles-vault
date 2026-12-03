# STANDARD DE SAUVEGARDE — contrat d'intégration

> Tout projet de l'écosystème Agence Bulles doit respecter ce contrat pour être couvert par Bulles Vault.
> Objectif : un seul modèle, zéro script divergent, restauration identique partout.

## 1. Principe

- **Pull** : Vault interroge les API du projet. Le projet n'embarque ni agent ni secret Vault.
- **Déclaratif** : un fichier `backup.project.json` versionné décrit le projet (sans secret).
- **Responsabilité** : le projet fournit des accès à scope minimal ; Vault garantit la sauvegarde, la vérification et la restauration.

## 2. Fichier `backup.project.json` (dans chaque dépôt)

```json
{
  "schema": "ab.project/1",
  "slug": "lodgi",
  "name": "Lodgi",
  "criticality": "P0",
  "owner_contact": "ops@agencebulles.net",
  "environments": [
    {
      "name": "production",
      "base_url": "https://lodgi.test",
      "healthcheck_url": "https://lodgi.test/api/health",
      "git": { "repo": "guysilvere/lodgi", "branch": "main" },
      "coolify_app_uuid": "r8kdbj7i2udtkp5usm9gmcz0",
      "database": { "engine": "turso", "db_name": "lodgi" },
      "media": { "bucket": "ab-media", "prefix": "projects/lodgi/" },
      "policy": {
        "cron": "0 2 * * *",
        "retention": { "daily": 14, "weekly": 8, "monthly": 12 },
        "include": ["db", "config", "source", "media_inventory"]
      },
      "rpo_hours": 24,
      "rto_minutes": 30
    }
  ]
}
```

- Aucun jeton, mot de passe ou URL signée dans ce fichier.
- `slug` est définitif : il conditionne les clés R2 et l'historique.
- Le fichier est validé par Zod à l'import ; une divergence avec le registre central bloque l'enrôlement.

## 3. Adaptateurs par type de projet

| Type | DB | Config | Source | Médias | Statut |
| --- | --- | --- | --- | --- | --- |
| SvelteKit + Turso (défaut) | dump logique | env Coolify | `git archive` + digest image | inventaire R2 | v0 |
| Site statique / vitrine | — | env build | `git archive` | inventaire R2 | v0 |
| Service Rust / binaire | — | env + volume | source + binaire | inventaire R2 | v1 |
| PostgreSQL / MySQL | `pg_dump` / `mysqldump` | env | source | inventaire | v2 |
| Service tiers (n8n, Hermes) | volume/DB dédiée | env | config exportée | — | v2 |

## 4. Ce que chaque projet doit fournir

1. Un dépôt GitHub accessible en lecture (`GITHUB_TOKEN` global, scope `repo:read`).
2. Un identifiant d'application Coolify + variables d'environnement complètes.
3. Une base Turso dédiée et un jeton **par environnement** (jamais partagé).
4. Un préfixe R2 médias stable (`projects/<slug>/`).
5. Un endpoint de santé (`/api/health` ou `/health`) qui répond 200 sans auth.
6. Un commit déployé identifiable (Coolify l'expose) et des releases taguées.
7. Son `backup.project.json` et une ligne dans `docs/PROJECTS.md`.
8. Une procédure de contrôle post-restauration (3 vérifications métier).

## 5. Ce que Bulles Vault fournit

- Sauvegarde planifiée + manuelle, chiffrée, vérifiée, avec rétention GFS.
- Tableau de bord : dernier run, âge, intégrité, dernier test de restauration.
- Restauration bleu/vert en un clic + rollback 24 h.
- Kit de secours téléchargeable (`restore-kit/<slug>.tar.gz`) : CLI, manifestes, runbook, **sans secret**.
- Rapport de restauration (Markdown/PDF) et journal d'audit.
- Alerte e-mail si un run échoue ou si le RPO est dépassé.

## 6. Onboarding d'un projet (checklist)

- [ ] `slug`, criticité, RPO/RTO validés.
- [ ] Entrée créée dans le registre (import Coolify ou manuel).
- [ ] Jetons Turso/Coolify/R2 stockés dans le coffre, scopes minimaux, testés.
- [ ] `backup.project.json` mergé dans le dépôt du projet.
- [ ] Premier run manuel → statut `verified`.
- [ ] Test de restauration sur base éphémère → succès.
- [ ] Healthcheck + 3 contrôles métier documentés.
- [ ] `docs/RUNBOOK.md` du projet mis à jour (lien Vault, procédure).
- [ ] Ancien script de sauvegarde du projet : conservé 30 j en parallèle, puis déprécié.
- [ ] Alerte e-mail testée.

## 7. Migration des sauvegardes existantes

| Projet | Existant | Action |
| --- | --- | --- |
| `agencebulles-website` | GitHub Actions `backup.yml`, `backups/database/{daily,weekly,monthly}/` | import sous `legacy/agencebulles/`, double-run 30 j, puis désactivation du workflow |
| `lodgi` | `scripts/sauvegarde-turso.mjs`, bucket `R2_BUCKET_SAUVEGARDES` | import sous `legacy/lodgi/`, double-run 30 j, puis arrêt du cron Coolify |
| autres | aucun | enrôlement direct |

- Les anciens artefacts restent lisibles (clé `BACKUP_KEY` conservée).
- Aucune suppression d'ancien backup avant validation humaine.

## 8. Règles de nommage

- `slug` : `[a-z0-9-]`, identique au dossier local et au repo.
- Environnements : `production`, `staging`.
- Clés R2 : voir `R2_STORAGE.md` — UTC, ULID, aucune donnée sensible.
- Branches Git : `testing` pour le travail, `main` pour la production.

## 9. Anti-patterns interdits

- Script de sauvegarde spécifique à un projet après migration.
- Jeton partagé entre plusieurs projets.
- Dump non chiffré, même temporairement sur disque partagé.
- Sauvegarde poussée dans le bucket médias.
- Restauration en écrasement direct sans base de secours.
- « Sauvegarde » non testée déclarée verte.
