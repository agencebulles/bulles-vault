# ARCHITECTURE — Bulles Vault

> Détail des composants, des flux et de l'API. Complète `BLUEPRINT.md`.

## 1. Vue des composants

| Composant | Responsabilité | Ne fait pas |
| --- | --- | --- |
| `registry` | CRUD projets/environnements/politiques, import Coolify | ne touche pas aux artefacts |
| `secrets` | chiffrement/déchiffrement des jetons, masquage, rotation | n'expose jamais une valeur |
| `adapters/*` | lire/écrire une source (turso, coolify, git, r2) | pas d'orchestration |
| `planner` | transforme une politique en plan d'étapes | pas d'exécution |
| `runner` | exécute un plan, verrous, reprise, journal | pas de décision métier |
| `verifier` | checksums, parité, restauration éphémère | ne corrige pas |
| `console` | UI, step-up, confirmation, rapports | pas d'accès direct aux jetons |
| `notifier` | alertes e-mail, rapport hebdomadaire | — |
| `worker-secours` | catalogue + liens signés + déclenchement GH | aucune écriture en base |

## 2. Interface des adaptateurs

```ts
interface BackupAdapter {
  kind: 'db' | 'config' | 'source' | 'media-inventory';
  preflight(env: Environment): Promise<Preflight>;
  create(env: Environment, ctx: RunContext): Promise<ArtifactDraft>;
  verify(artifact: ArtifactRef): Promise<VerifyResult>;
  restore?(artifact: ArtifactRef, target: RestoreTarget): Promise<RestoreResult>;
}
```

- Toute erreur est typée (`AdapterError` avec `code`, `retryable`).
- Un adaptateur ne connaît ni R2 ni la base Vault : il produit un flux ou un fichier, le runner chiffre/stocke.
- Chaque étape est idempotente et reprenable (clé d'étape = `run_id:kind`).

## 3. Machine d'état d'un run

```
queued → running → (succeeded | partial | failed)
                       │
                       └→ verifying → verified | verification_failed
```

- `partial` : au moins un artefact produit, au moins un en échec → run **non** restaurable en un clic.
- `failed` : aucun artefact exploitable.
- `verified` : checksums relus **et** test de restauration réussi (ou en attente si file).
- Un run `running` sans heartbeat > 30 min est marqué `failed` par le prochain cron.

## 4. Machine d'état d'une restauration

```
draft → preflight → awaiting_confirmation → executing → verifying
      → succeeded | failed | rolled_back | cancelled
```

- `awaiting_confirmation` expire après 15 min.
- `executing` pose un verrou sur l'environnement (une seule restauration à la fois).
- En cas d'échec après bascule : `rollback` réapplique l'ancienne URL/jeton et redémarre.
- L'ancienne base est conservée 24 h (`expires_at`) puis supprimée par un job tracé.

## 5. Séquence de sauvegarde

```
Cron Coolify
  └─ POST /api/cron/backup  (Authorization: Bearer CRON_SECRET)
       ├─ acquire lock (settings/backup_lock)
       ├─ select environments where enabled and due
       ├─ for each: runBackup()
       │    ├─ git.resolveCommit(coolify_app)
       │    ├─ turso.dump(db)        → artifact db
       │    ├─ coolify.readEnv(app)  → artifact config
       │    ├─ git.archive(commit)   → artifact source
       │    ├─ r2.inventory(prefix)  → artifact media-inventory
       │    ├─ encrypt → upload → read-back → checksum
       │    └─ manifest + latest pointer
       ├─ enqueue verification (éphémère, 1 projet / jour en rotation)
       └─ release lock + notify
```

## 6. Séquence de restauration (un clic)

```
POST /api/restores            → crée un draft + plan + préflight
POST /api/restores/:id/confirm → step-up + slug tapé
  ├─ verrou environnement
  ├─ turso.createDatabase(db-restore-<ts>)
  ├─ download + decrypt + import dump
  ├─ verifier rowcounts + smoke queries
  ├─ (option) coolify.deploy(commit) + attendre healthy
  ├─ coolify.updateEnv(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN)
  ├─ coolify.restart + healthcheck
  ├─ conserver l'ancienne base (rollback 24 h)
  └─ rapport + audit
```

## 7. API (brouillon)

| Méthode | Route | Rôle |
| --- | --- | --- |
| GET | `/api/health` | liveness (sans auth, sans détail) |
| GET | `/api/ready` | base + R2 joignables |
| GET/POST | `/api/projects` | registre |
| PATCH/DELETE | `/api/projects/:id` | édition / archivage (pas de suppression dure) |
| GET/POST | `/api/environments` | environnements |
| GET/PUT | `/api/environments/:id/policy` | planification, rétention |
| POST | `/api/backups` | lancer un run manuel |
| GET | `/api/backups?env=&status=` | historique paginé |
| GET | `/api/backups/:id` | détail + artefacts + vérifications |
| POST | `/api/backups/:id/verify` | vérification à la demande |
| POST | `/api/restores` | créer un plan de restauration |
| POST | `/api/restores/:id/confirm` | step-up + exécution |
| POST | `/api/restores/:id/rollback` | revenir à l'état précédent |
| GET | `/api/restores/:id/report` | rapport Markdown/PDF |
| GET | `/api/artifacts/:id/download` | lien signé court (step-up) |
| POST | `/api/cron/backup` | planification signée HMAC |
| GET | `/api/catalog.json` | catalogue public **chiffré/sans secret** pour le Worker |

Règles communes : Zod, réponses JSON `{ data, error }`, codes HTTP corrects, rate limit, audit de toute mutation, aucun secret dans les réponses.

## 8. Structure du dépôt (cible)

```
src/
  routes/
    (app)/                 tableau de bord, projets, backups, restores, audit
    api/                   endpoints ci-dessus
    login/                 2FA / passkey
  lib/
    server/
      db/                  drizzle schema + client
      auth/                better-auth
      crypto/              AES-GCM, HKDF, keyring
      adapters/            turso, coolify, git, r2, media
      engine/              planner, runner, verifier, locks
      secrets/             coffre de jetons
    components/            UI (tables, timeline, confirmations)
  hooks.server.ts          sécurité, session, step-up
scripts/                   CLI backup/restore/verify/restore-kit
worker-secours/            Cloudflare Worker (v1)
infra/                     docker-compose, lifecycle R2, Access
```

## 9. Contraintes techniques

- **Un seul processus** : le runner doit être non réentrant ; verrou en base, pas en mémoire.
- **Mémoire** : les dumps sont streamés (jamais chargés entièrement) ; limite de taille par artefact.
- **Timeouts** : dump 30 min, upload 30 min, restauration 45 min ; reprise par étape.
- **R2** : clés immuables, aucun écrasement ; `latest.json` est le seul pointeur mutable.
- **Turso** : pas de RLS → chaque requête Vault filtre par propriétaire (un seul compte, mais anti-IDOR sur les IDs).
- **Worker** : ne détient que des droits de lecture R2 + un jeton GitHub à scope `actions:write` pour le repo de secours.
