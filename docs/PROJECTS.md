# PROJECTS — registre des applications à couvrir

> Seed issu de l'inventaire Coolify du 2026-12-03. À compléter à l'enrôlement.
> Les valeurs inconnues sont marquées `à confirmer`.

## 1. Applications Coolify

| Projet | App Coolify | UUID | Environnement | Domaine | Dépôt | Base | Criticité |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Agence Bulles | `agencebulles-prod` | `yq8zjzpe9uyctbhisahabfpa` | production | `agencebulles.net`, `admin.agencebulles.net` | `guysilvere/agencebulles-website` | Turso `agencebulles` (à confirmer) | P0 |
| Agence Bulles | `agencebulles-testing` | `jacnw5zkxy5owmouwve5nfrw` | staging | `staging.agencebulles.net` | idem | Turso staging | P2 |
| Lodgi | `lodgi` | `r8kdbj7i2udtkp5usm9gmcz0` | production | `lodgi.test` (prod à confirmer) | `guysilvere/lodgi` | Turso `lodgi` | P0 |
| BRVM Radar | `brvmradar-prod` | `pnrgbudx8pqtu7ljsv8gkpb0` | production | `brvmradar.app` | `guysilvere/brvmradar` | Turso (à confirmer) | P1 |
| BRVM Radar | `brvmradar-ml` | `a8x4ybne6pqiq2fap4c6kfpf` | production | sslip.io | `guysilvere/brvmradar` | — | P2 |
| Meya.me | `meya.me` | `vvhoivjvotwdxwsor0guikru` | production | `meya.me` | `guysilvere/meya.me` | Turso `meya` (à confirmer) | P1 |
| Meya.me | `hermes-backend` | `hrsm0sbqameekpdw7rolsqqp` | production | `assistant.meya.me` | `NousResearch/hermes-agent` | à confirmer | P2 |
| Meya.me | `syntaxia-lab` | `bc2dcaros1g07bgw7e6lvuj1` | production | `syntaxia.agencebulles.net` | `guysilvere/syntaxia-lab` | à confirmer | P2 |
| Smatech | `smatech-website` | `a14bj015z65zrmkv45u2122n` | production | `smatech-multiservices.com` | `guysilvere/smatech-website` | — (statique probable) | P2 |
| Smatech | `staging-smatech-website` | `v12fusy8maxlltaqnwpw5f6y` | staging | `staging.smatech-multiservices.com` | idem | — | P2 |

## 2. Projets hors Coolify (à qualifier)

| Projet | Dossier local | Nature | Couverture |
| --- | --- | --- | --- |
| DSH — DeepSeek Harness | `~/Projets/dsh` | Next.js / outil local | v2 (hors périmètre initial) |
| Trombone Mail | `~/Projets/trombone-mail` | Rust + Svelte + Tauri | v2 |
| Pixel Office | `~/Projets/agents-skills/pixel-office` | outil interne | v2 |
| agents-skills | `~/Projets/agents-skills` | configuration agents | hors sauvegarde applicative |
| n8n | `~/Projets/n8n` | service d'automatisation | v2 (volume + config) |
| Typebot | `~/Projets/Typebot` | service auto-hébergé | v2 |

## 3. Criticité & objectifs

| Criticité | Définition | RPO | RTO | Test de restauration |
| --- | --- | --- | --- | --- |
| P0 | revenu ou image directement impactés | 24 h | 30 min | mensuel |
| P1 | usage quotidien, impact fort | 24 h | 45 min | mensuel |
| P2 | vitrine / interne | 48 h | 1 h | trimestriel |

## 4. Médias R2

| Projet | Bucket | Préfixe | Versioning | Réplication |
| --- | --- | --- | --- | --- |
| Agence Bulles | `ab-media` (à confirmer) | `projects/agencebulles/` | à activer | v1 |
| Lodgi | `ab-media` (à confirmer) | `projects/lodgi/` | à activer | v1 |
| Meya.me | `ab-media` (à confirmer) | `projects/meya/` | à activer | v1 |
| BRVM Radar | `ab-media` (à confirmer) | `projects/brvmradar/` | à activer | v1 |
| Smatech / Syntaxia | `ab-media` | `projects/<slug>/` | à activer | — |

## 5. Inventaire des sauvegardes existantes

| Projet | Mécanisme | Emplacement | Statut |
| --- | --- | --- | --- |
| Agence Bulles | GitHub Actions `.github/workflows/backup.yml`, `scripts/backup-r2.ts` | R2 `backups/database/{daily,weekly,monthly}/` | actif — à migrer sous `legacy/` |
| Lodgi | `scripts/sauvegarde-turso.mjs`, cron Coolify | R2 `R2_BUCKET_SAUVEGARDES` | actif — à migrer |
| Meya.me | non vérifié | — | à enrôler |
| BRVM Radar | non vérifié | — | à enrôler |
| Smatech | non vérifié | — | à enrôler |
| Syntaxia | non vérifié | — | à enrôler |

## 6. À compléter à l'enrôlement

- [ ] Nom exact des bases Turso et URLs.
- [ ] Buckets R2 réels et politiques.
- [ ] Endpoints de santé.
- [ ] Commits/releases déployés.
- [ ] Contrôles métier post-restauration (3 par projet).
- [ ] Contacts d'escalade.
