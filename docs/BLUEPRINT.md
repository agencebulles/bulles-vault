# BLUEPRINT — Bulles Vault

> Statut : **PROPOSÉ (phase 2)** — validation humaine requise avant implémentation.
> Dernière révision : 2026-12-03 · Écosystème Agence Bulles.

## 1. Proposition

Une console unique, déployée **hors de l'hôte des applications**, qui :

1. **enrôle** chaque projet (Git, Coolify, Turso, R2, domaine, criticité) ;
2. **tire** les sauvegardes par API (aucun agent dans les projets) ;
3. **chiffre**, **vérifie** et **classe** les artefacts dans un bucket R2 dédié ;
4. **restaure** en un clic (bleu/vert) ou fournit un kit hors ligne ;
5. reste **joignable** quand les SaaS ou le domaine principal sont indisponibles.

## 2. Stack proposée

| Couche | Choix | Justification |
| --- | --- | --- |
| Console | **SvelteKit 2 / Svelte 5 (runes)** + TypeScript strict, `adapter-node` | Stack de l'écosystème, PWA mobile-first, SSR pour les procédures d'urgence |
| UI | **Tailwind CSS v4** + composants maison | Cohérence Agence Bulles, pas de dépendance lourde |
| Validation | **Zod** sur chaque payload et fichier de configuration | Contrat strict, messages exploitables |
| Métadonnées | **Turso (libSQL)** + **Drizzle ORM** | Même socle que les autres projets ; base locale fichier en dev |
| Auth | **Better Auth** — passkey + TOTP, un seul propriétaire | Pas d'inscription publique, surface minimale |
| Stockage artefacts | **Cloudflare R2** via `@aws-sdk/client-s3` | Egress gratuit, compatible S3, versioning/object lock |
| Chiffrement | `node:crypto` — **AES-256-GCM**, clé dérivée **HKDF-SHA256** par projet/env, AAD contextualisé | Zéro secret en clair sur R2, séparation cryptographique par projet |
| Irrigation API | **Turso Platform API + CLI**, **Coolify API**, **GitHub API** | Modèle pull, pas d'agent |
| Planification | Tâche planifiée Coolify → `POST /api/cron/backup` signé HMAC + verrou en base | Pas de scheduler en mémoire, pas de double exécution |
| Emails | **Brevo** (ou SMTP o2switch) | Alertes d'échec et rapports |
| Déploiement | **Docker multi-stage non-root** → Coolify, Cloudflare proxy orange | Standard écosystème |
| Secours | **Cloudflare Worker** + R2 + Access | Lecture seule joignable sans le VPS |

### Ce que la stack ne fait pas
- Pas de stockage de fichiers local en production (tout sur R2).
- Pas de RLS (Turso) : toute autorisation est applicative.
- Pas de secrets dans les manifests, les logs ou le dépôt.

## 3. Architecture

```
                     ┌──────────────────────────────┐
                     │  Propriétaire / opérateur    │
                     │  passkey + TOTP + Access     │
                     └──────────────┬───────────────┘
                                    │ HTTPS
              ┌─────────────────────▼─────────────────────┐
              │  Bulles Vault (hôte INDÉPENDANT)          │
              │  SvelteKit + Turso (métadonnées)          │
              │  ┌────────────┐  ┌─────────────────────┐  │
              │  │ Console UI │  │ Moteur backup/restore│ │
              │  └────────────┘  └──────┬──────────────┘  │
              └───────────┬─────────────┼─────────────────┘
                          │             │
        ┌─────────────────┼─────────────┼──────────────────┐
        │                 │             │                  │
        ▼                 ▼             ▼                  ▼
  ┌──────────┐     ┌───────────┐  ┌──────────┐      ┌────────────┐
  │  Turso   │     │  Coolify  │  │  GitHub  │      │ R2 backups │
  │ dumps +  │     │ env +     │  │ commit + │      │ privé,     │
  │ création │     │ deploy    │  │ source   │      │ versionné  │
  └──────────┘     └───────────┘  └──────────┘      └─────┬──────┘
                                                          │
                                              ┌───────────▼───────────┐
                                              │ R2 médias (par projet) │
                                              │ inventaire uniquement  │
                                              └───────────────────────┘

  Secours (si Vault/VPS down) :
  ┌──────────────────────────────┐      ┌─────────────────────────────┐
  │ Worker Cloudflare « secours »│      │ Kit hors ligne (local +     │
  │ Access + presigned + catalog │      │ gestionnaire de mots de passe)│
  └──────────────────────────────┘      └─────────────────────────────┘
```

### Topologie de déploiement

| Composant | Hôte | Domaine | Rôle |
| --- | --- | --- | --- |
| Console Vault | **VPS distinct** (recommandé) ou second serveur Coolify | `vault.<domaine>` | UI + moteur |
| Console de secours | Cloudflare Worker | `secours.<domaine>` | lecture R2, liens signés, déclenchement GH Actions |
| Base Vault | Turso (managé) | — | métadonnées, audit |
| Artefacts | R2 `ab-backups` | — | dumps, config, source, manifestes |
| Médias | R2 `ab-media` (existant) | — | source de vérité, non dupliquée quotidiennement |

> **Décision structurante** : si la console est installée sur le même serveur que les applications, elle ne sert à rien lors d'une panne de ce serveur. Un second VPS à faible coût (2 vCPU / 4 Go) est le minimum viable.

## 4. Composants

1. **Registre** — projets, environnements, politique, criticité, liens.
2. **Adaptateurs** — `turso`, `coolify-config`, `git-source`, `r2-media-inventory` ; interface commune `backup()` / `verify()` / `restore()`.
3. **Orchestrateur** — exécute un plan, journalise chaque étape, gère les verrous et les reprises.
4. **Coffre de secrets** — jetons API chiffrés en base, jamais renvoyés au client.
5. **Vérificateur** — checksum relu, parité de lignes, restauration éphémère.
6. **Console** — tableau de bord, historique, restauration guidée, audit.
7. **Secours** — Worker, kit hors ligne, procédures papier.
8. **Notificateur** — e-mail d'échec, rapport hebdomadaire, alerte RPO dépassé.

## 5. Flux clés

### Sauvegarde (quotidienne, pull)

```
cron signé → verrou → pour chaque environnement actif :
  1. Git : résoudre le commit déployé (Coolify) + archive `git archive`
  2. Turso : dump logique → gzip → SHA-256 → AES-256-GCM
  3. Coolify : lire les variables d'env → JSON → chiffrer
  4. R2 médias : lister les objets (clé, taille, ETag, version) → JSON gzip
  5. Écrire les artefacts sous projects/<slug>/<env>/…
  6. Relire les objets, vérifier taille + SHA-256
  7. Écrire le manifeste + pointeur latest.json
  8. Mettre à jour la base (run, artefacts, vérification) + audit
  9. Alerter en cas d'échec ou de dépassement RPO
```

### Restauration en un clic (bleu/vert)

```
1. Préflight : dernier run vérifié, jetons valides, cible saine, taille estimée
2. Dry-run par défaut : affiche le plan, les étapes et le RTO estimé
3. Confirmation : slug tapé + step-up (passkey/TOTP)
4. Créer une base Turso neuve `db-restore-<ts>` (jamais écraser)
5. Importer le dump, vérifier tables/lignes/checksums
6. (Option) redéployer l'application au commit sauvegardé
7. Basculer TURSO_DATABASE_URL / AUTH_TOKEN dans Coolify + redémarrer
8. Healthcheck + contrôles métier (login, liste, facture)
9. Conserver l'ancienne base 24 h → rollback en un clic
10. Journaliser et produire un rapport téléchargeable
```

## 6. Décisions (ADR condensées)

| # | Décision | Alternatives écartées | Raison |
| --- | --- | --- | --- |
| 1 | Console sur hôte distinct | même VPS | une panne hôte ne doit pas emporter les backups |
| 2 | Pull par API | agent/push dans chaque projet | zéro modification de code, zéro secret dans les projets |
| 3 | Dump logique Turso | copie de fichier | Turso est managé ; `.dump` est portable et vérifiable |
| 4 | Nouvelle base à la restauration | écrasement en place | rollback immédiat, aucun downtime destructif |
| 5 | Bucket `ab-backups` séparé des médias | bucket unique | rétention, verrouillage et accès distincts |
| 6 | Chiffrement applicatif AES-GCM | SSE R2 seul | R2 compromis ≠ données lisibles |
| 7 | Métadonnées dans Turso | fichiers JSON sur R2 | requêtes, audit, verrous transactionnels |
| 8 | Worker de secours | laisser la console seule | accès R2 sans VPS |

## 7. Risques & parades

| Risque | Impact | Parade |
| --- | --- | --- |
| Perte de la clé maître | Critique — backups illisibles | escrow hors ligne, double copie, test de déchiffrement trimestriel |
| Compromission du jeton Coolify | Critique — déploiement arbitraire | scope minimal, rotation, IP allowlist, audit, step-up |
| Suppression accidentelle R2 | Critique | object lock, versioning, rétention GFS, inventaire média |
| Panne du compte Cloudflare | Majeur | domaine de secours séparé, kit hors ligne, export des catalogues |
| Coût de stockage | Faible | GFS + compression + inventaire média au lieu de copie quotidienne |
| Fausse confiance dans un backup | Critique | test de restauration obligatoire, pas seulement un checksum |

## 8. Coûts indicatifs

- VPS de secours : 5–10 USD/mois.
- R2 : 0,015 USD/Go/mois + opérations ; egress gratuit.
- Turso : offre existante (métadonnées légères).
- Cloudflare Worker/Access : offre gratuite ou faible coût.
- **Total cible : < 15 USD/mois**, hors volume médias répliqué.

## 9. Points ouverts (bloquants phase 2)

- [ ] Hôte de secours retenu et budgété.
- [ ] Nom définitif et domaine.
- [ ] Escrow de la clé maître.
- [ ] Politique médias (versioning seul ou réplication).
- [ ] Périmètre initial (4 ou 6 projets).
