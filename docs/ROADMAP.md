# ROADMAP — Bulles Vault

> Mise à jour à chaque livraison. Ultra-léger : listes à puces.

## Phase 0 — Cadrage
- [x] Problème, périmètre v0/v1/v2, KPIs, hypothèses (`docs/CADRAGE.md`)
- [ ] Validation humaine du cadrage et des questions ouvertes
- [ ] Nom définitif + domaine de secours

## Phase 1 — Naming / dépôt
- [ ] Nom validé (`Bulles Vault` proposé)
- [ ] Dépôt GitHub `guysilvere/bulles-vault` + protection de `main`
- [ ] Réservation du port `5180` (fait) et bloc Caddy `vault.test`

## Phase 2 — Stack & architecture
- [ ] Validation de la stack proposée (`docs/BLUEPRINT.md`)
- [ ] Choix de l'hôte de secours et du budget
- [ ] Escrow de la clé maître défini

## Phase 3 — Design
- [ ] `docs/DESIGN_SYSTEM.md` (tokens, composants, états vides, erreurs)
- [ ] Écrans : dashboard, projet, run, restauration, audit, réglages

## Phase 4 — Données
- [ ] `drizzle/schema.ts` + `harness.sql`
- [ ] Validation humaine du schéma (`docs/DATABASE.md`)
- [ ] Seeds de démonstration locaux

## Phase 5 — Specs & cockpit QA
- [ ] `SPEC-001` registre & politiques
- [ ] `SPEC-002` sauvegarde Turso + config + source
- [ ] `SPEC-003` chiffrement & coffre de secrets
- [ ] `SPEC-004` restauration bleu/vert + rollback
- [ ] `SPEC-005` console de secours + kit hors ligne
- [ ] `SCENARIOS-XXX` + pages `/admin/specs` et `/admin/test`

## Phase 6 — Développement
- [ ] Squelette SvelteKit + Docker + Caddy + Turso local
- [ ] Auth passkey/TOTP, rôles, step-up
- [ ] Registre + import Coolify
- [ ] Adaptateurs `turso`, `coolify-config`, `git-source`, `r2-media-inventory`
- [ ] Runner, verrous, reprise, audit
- [ ] UI backup + vérification
- [ ] Restauration + rollback
- [ ] CLI `backup` / `restore` / `verify` / `restore-kit`
- [ ] Tests unitaires + intégration

## Phase 7 — Validation
- [ ] Scénarios P0/P1 verts
- [ ] Test de restauration réel sur projet jetable
- [ ] Test de perte de console (Worker + kit)
- [ ] Revue sécurité / STRIDE
- [ ] Lighthouse (console) et a11y

## Phase 8 — Déploiement
- [ ] VPS de secours + Docker + Cloudflare Tunnel
- [ ] Cloudflare Access + WAF + Turnstile
- [ ] Buckets R2 + versioning + object lock + lifecycle
- [ ] Worker de secours
- [ ] `docs/RUNBOOK.md` finalisé + test de bout en bout

## Phase 9 — Intégration écosystème
- [ ] Enrôlement des 4 projets P0/P1
- [ ] Double-run 30 j avec les scripts existants
- [ ] Page « Sauvegardes » dans l'admin Agence Bulles (lien/SSO)
- [ ] Dépréciation des anciens scripts

## Phase 10 — Living doc & release
- [ ] Docs à jour, `CHANGELOG`, tag `v1.0.0`
- [ ] Rapport de conformité (couverture, RPO, tests)
- [ ] Merge `main` via PR + release

## Backlog priorisé

| Piste | Impact (1-5) | Confiance (%) | Effort (1-5) | Score |
| --- | --- | --- | --- | --- |
| Console sur hôte indépendant | 5 | 95 | 3 | 1,58 |
| Restauration bleu/vert | 5 | 90 | 4 | 1,13 |
| Worker de secours | 5 | 90 | 3 | 1,50 |
| Test de restauration automatique | 5 | 95 | 2 | 2,38 |
| Inventaire médias + versioning | 4 | 85 | 2 | 1,70 |
| Réplication médias second compte | 4 | 70 | 4 | 0,70 |
| Adaptateur PostgreSQL | 3 | 80 | 4 | 0,60 |

## Historique

- `0.1.0` — 2026-12-03 — cadrage + documentation de base + réservation du port.
