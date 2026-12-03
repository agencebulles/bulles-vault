# DATABASE — Bulles Vault

> Turso (libSQL) + Drizzle ORM. Dev : `file:bulles-vault.local.db`. Aucune RLS → autorisation applicative.
> Statut : **DRAFT (phase 4)** — validation humaine requise avant migration non locale.

## 1. Principes

- IDs : `TEXT` (ULID) pour les entités temporelles, `INTEGER` autoincrement pour les référentiels simples.
- Dates : `INTEGER` epoch millisecondes UTC (cohérence avec l'écosystème).
- Secrets : jamais en clair — `secret_enc` (AES-256-GCM) + `key_id`.
- Suppression logique (`status`, `archived_at`) ; pas de `DELETE` sur l'historique.
- Audit append-only.

## 2. Tables

### `users`
| Colonne | Type | Contraintes |
| --- | --- | --- |
| id | TEXT | PK |
| email | TEXT | UNIQUE NOT NULL |
| name | TEXT | |
| role | TEXT | `owner` \| `operator` \| `emergency` |
| totp_secret_enc | TEXT | |
| created_at / last_login_at | INTEGER | |

### `sessions` / `passkeys`
- Standard Better Auth (`sessions.token`, `expires_at`, `ip`, `user_agent` ; `passkeys.credential_id`, `public_key`, `counter`).

### `projects`
| Colonne | Type | Contraintes |
| --- | --- | --- |
| id | TEXT | PK |
| slug | TEXT | UNIQUE NOT NULL, `[a-z0-9-]` |
| name | TEXT | NOT NULL |
| description | TEXT | |
| criticality | TEXT | `P0` \| `P1` \| `P2` |
| status | TEXT | `active` \| `paused` \| `archived` |
| owner_contact | TEXT | |
| created_at / updated_at | INTEGER | |

### `environments`
| Colonne | Type | Contraintes |
| --- | --- | --- |
| id | TEXT | PK |
| project_id | TEXT | FK → projects.id |
| name | TEXT | `production` \| `staging` |
| base_url | TEXT | |
| healthcheck_url | TEXT | |
| coolify_app_uuid | TEXT | |
| coolify_server_uuid | TEXT | |
| turso_db_name | TEXT | |
| turso_db_url | TEXT | URL libSQL (non secrète) |
| git_repo | TEXT | `owner/repo` |
| git_branch | TEXT | défaut `main` |
| media_bucket | TEXT | |
| media_prefix | TEXT | |
| notes | TEXT | |
| | | UNIQUE(project_id, name) |

### `backup_policies`
| Colonne | Type | Défaut |
| --- | --- | --- |
| id | TEXT | PK |
| environment_id | TEXT | UNIQUE, FK |
| cron | TEXT | `0 2 * * *` |
| timezone | TEXT | `UTC` |
| include_db / include_config / include_source / include_media_inventory | INTEGER | 1 |
| retention_daily / weekly / monthly | INTEGER | 14 / 8 / 12 |
| encryption_key_id | TEXT | |
| enabled | INTEGER | 1 |
| last_run_at / next_run_at | INTEGER | |

### `backup_runs`
| Colonne | Type | Notes |
| --- | --- | --- |
| id | TEXT | PK (ULID) |
| environment_id | TEXT | FK |
| trigger | TEXT | `manual` \| `scheduled` \| `retry` |
| status | TEXT | `queued` \| `running` \| `succeeded` \| `partial` \| `failed` \| `verified` |
| started_at / finished_at | INTEGER | |
| duration_ms | INTEGER | |
| size_bytes | INTEGER | |
| git_commit / image_digest | TEXT | |
| manifest_key | TEXT | |
| verified_at | INTEGER | |
| error_code / error_message | TEXT | message générique, sans secret |
| heartbeat_at | INTEGER | détection de run bloqué |

Index : `(environment_id, started_at DESC)`, `(status, started_at)`.

### `backup_artifacts`
| Colonne | Type | Notes |
| --- | --- | --- |
| id | TEXT | PK |
| run_id | TEXT | FK → backup_runs |
| kind | TEXT | `db` \| `config` \| `source` \| `media_inventory` \| `image` |
| r2_bucket / r2_key | TEXT | |
| size_bytes / sha256 | INTEGER / TEXT | |
| content_type | TEXT | |
| compression | TEXT | `gzip` \| `zstd` \| `none` |
| encryption_algo / key_id / aad | TEXT | |
| verified_at | INTEGER | |
| pinned | INTEGER | 1 = exclu de la purge |
| created_at | INTEGER | |

Index : `(run_id, kind)`.

### `restore_jobs`
| Colonne | Type | Notes |
| --- | --- | --- |
| id | TEXT | PK |
| environment_id | TEXT | FK |
| source_run_id | TEXT | FK → backup_runs |
| mode | TEXT | `new_database` \| `swap_in_place` \| `download_only` \| `dry_run` |
| status | TEXT | `draft` \| `preflight` \| `awaiting_confirmation` \| `executing` \| `verifying` \| `succeeded` \| `failed` \| `rolled_back` \| `cancelled` |
| requested_by | TEXT | FK users |
| confirmation | TEXT | hash du slug + horodatage, jamais le slug seul |
| target_turso_db | TEXT | |
| previous_turso_url | TEXT | pour rollback |
| target_coolify_app_uuid | TEXT | |
| created_at / started_at / finished_at | INTEGER | |
| expires_at | INTEGER | conservation de l'ancienne base |
| result_summary | TEXT | |
| rollback_of | TEXT | FK restore_jobs.id |

### `restore_steps`
| Colonne | Type |
| --- | --- |
| id | TEXT PK |
| restore_job_id | TEXT FK |
| position | INTEGER |
| name | TEXT |
| status | TEXT (`pending`\|`running`\|`ok`\|`failed`\|`skipped`) |
| started_at / finished_at | INTEGER |
| log_excerpt | TEXT (sans secret) |
| error | TEXT |

UNIQUE(restore_job_id, position).

### `verification_runs`
| Colonne | Type |
| --- | --- |
| id | TEXT PK |
| backup_run_id | TEXT FK |
| method | TEXT (`checksum`\|`restore_ephemeral`\|`rowcount`) |
| status | TEXT (`ok`\|`failed`\|`pending`) |
| details_json | TEXT |
| duration_ms | INTEGER |
| created_at | INTEGER |

### `credentials`
| Colonne | Type | Notes |
| --- | --- | --- |
| id | TEXT | PK |
| project_id | TEXT | nullable (jeton global) |
| provider | TEXT | `turso` \| `coolify` \| `r2_backup` \| `r2_media` \| `github` \| `cloudflare` |
| label | TEXT | |
| secret_enc | TEXT | AES-256-GCM |
| key_id | TEXT | |
| scopes | TEXT | JSON |
| last_used_at / last_rotated_at / expires_at | INTEGER | |
| status | TEXT | `active` \| `revoked` \| `expired` |

Contrainte : jamais renvoyé par l'API (`SELECT` explicite sans `secret_enc`).

### `storage_snapshots`
`id`, `bucket`, `prefix`, `objects_count`, `bytes`, `captured_at`.

### `audit_events`
`id`, `actor`, `action`, `target_type`, `target_id`, `ip`, `user_agent`, `metadata_json`, `created_at`.
- Append-only ; copie quotidienne chiffrée dans `_audit/` R2.
- Actions tracées : login, step-up, création/édition projet, run, vérification, restauration, rollback, téléchargement, rotation, purge.

### `settings`
`key` PK, `value`, `is_secret`, `key_id`, `updated_at` (verrou de backup, dernier catalogue, feature flags).

## 3. Relations

```
projects 1─n environments 1─1 backup_policies
environments 1─n backup_runs 1─n backup_artifacts
backup_runs 1─n verification_runs
environments 1─n restore_jobs 1─n restore_steps
projects 1─n credentials
```

## 4. Règles d'accès

- `owner` : tout, avec step-up pour restauration/rotation/téléchargement.
- `operator` : lecture, lancement de backup, vérification ; pas de restauration.
- `emergency` : lecture + téléchargement d'artefact (Worker/kit), pas de mutation.
- Toute requête filtre par le rôle issu de la session serveur ; aucun ID fourni par le client n'est fait confiance.

## 5. Conservation

| Donnée | Durée |
| --- | --- |
| runs + artefacts (références) | 400 j |
| audit | 2 ans minimum |
| jets de restauration | 1 an |
| sessions | 30 j glissants |
| secrets révoqués | conservés 90 j (traçabilité), valeur effacée |
