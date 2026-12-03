# R2 — Organisation du stockage

> Deux familles d'objets, deux buckets, deux cycles de vie. Ne jamais mélanger.

## 1. Buckets

| Bucket | Visibilité | Contenu | Versioning | Object lock | Cycle de vie |
| --- | --- | --- | --- | --- | --- |
| `ab-backups` | **privé** | dumps, configs, sources, manifestes, audit | oui | oui (7 j governance minimum) | GFS applicatif + garde-fou 400 j |
| `ab-media` | privé ou public via domaine custom | images/médias des SaaS | **oui (obligatoire)** | non | noncurrent 30 j |
| `ab-archive` (option v1) | privé | copies mensuelles froides | oui | compliance 1 an | — |

- Buckets **existants** des projets (ex. `R2_BUCKET_SAUVEGARDES` de Lodgi, bucket de `agencebulles`) : conservés en lecture seule sous `legacy/` après migration.
- Aucun bucket de sauvegarde ne doit être public ni exposé par un domaine custom.
- Le bucket médias n'est **jamais** nettoyé par la politique de rétention des backups.

## 2. Arborescence `ab-backups`

```
catalog/
  projects.json                          # index des projets + dernier run (généré)
  environments/<slug>-<env>.json         # dernier état connu
projects/
  <slug>/<env>/
    manifests/
      <runId>.json                       # manifeste immuable
      latest.json                        # pointeur (seul objet mutable)
    db/
      2026/12/03/<runId>.dump.sql.gz.enc
      2026/12/03/<runId>.meta.json
    config/
      2026/12/03/<runId>.env.json.gz.enc
    source/
      2026/12/03/<commit>.tar.zst
      2026/12/03/<commit>.sha256
    media-inventory/
      2026/12/03/<runId>.inventory.json.gz
    restores/
      <restoreId>/report.json
      <restoreId>/report.md
    verification/
      <runId>.json
legacy/
  <slug>/<ancien-prefixe>/…              # import, lecture seule
_audit/
  2026/12/events-<runId>.jsonl.gz
_quarantine/
  <runId>/…                              # artefacts non vérifiés, jamais restaurés
```

### Grammaire des clés

- `projects/{slug}/{env}/{kind}/{YYYY}/{MM}/{DD}/{id}.{ext}`
- `slug` : minuscules, `[a-z0-9-]`, stable dans le temps.
- `env` : `production`, `staging`.
- `id` : **ULID** (tri chronologique) ou commit pour `source`.
- Horodatage **UTC**, jamais de heure locale.
- Aucun espace, accent, majuscule, ni secret dans un nom de clé.
- Les clés sont **immuables** : une correction produit une nouvelle clé.

## 3. Manifeste (contrat)

```json
{
  "schema": "ab.backup/1",
  "project": "lodgi",
  "env": "production",
  "run_id": "01JX8Z6Q2K7V9M3T5R1C4B8N0P",
  "created_at": "2026-12-03T02:00:00Z",
  "trigger": "scheduled",
  "source": {
    "git_repo": "guysilvere/lodgi",
    "git_commit": "9f2c1ab",
    "image_digest": "sha256:…",
    "coolify_app_uuid": "r8kdbj7i2udtkp5usm9gmcz0",
    "turso_db": "lodgi"
  },
  "artifacts": [
    {
      "kind": "db",
      "key": "projects/lodgi/production/db/2026/12/03/01JX….dump.sql.gz.enc",
      "bytes": 1843200,
      "sha256": "…",
      "compression": "gzip",
      "encryption": { "algo": "aes-256-gcm", "key_id": "vault-2026-01", "aad": "lodgi/production/db/01JX…" }
    }
  ],
  "verify": { "status": "ok", "checksum": "ok", "restore_test": "ok", "at": "2026-12-03T02:14:00Z" },
  "retention": { "class": "daily", "expires_at": "2026-12-17T02:00:00Z" },
  "tool": { "name": "bulles-vault", "version": "1.0.0" }
}
```

- Le manifeste ne contient **aucun secret**.
- `latest.json` pointe vers le dernier run `verified` (pas le dernier run tout court).
- Un manifeste est écrit après upload et relecture, jamais avant.
- Le catalogue `catalog/projects.json` est régénéré après chaque run ; en cas d'échec, l'ancien reste valide.

## 4. Rétention GFS

| Classe | Défaut | Règle |
| --- | --- | --- |
| `daily` | 14 j | chaque run quotidien |
| `weekly` | 8 sem. | run du dimanche (ou premier run de la semaine) |
| `monthly` | 12 mois | premier run du mois |
| `manual` | 90 j | run déclenché à la main, conservé plus longtemps |

- Calcul applicatif (journalisé) + **garde-fou** de cycle de vie R2 : expiration à 400 j sur `projects/`.
- Un artefact référencé par une restauration réussie est épinglé (`pinned=true`) et exclu de la purge.
- Object lock 7 j minimum : une suppression GFS ne peut pas précéder ce délai.
- Toute purge produit un événement d'audit (clé, taille, raison).

## 5. Médias — protection spécifique

Les médias ne sont pas rechargés chaque jour (coût). Protection par :

1. **Versioning** activé sur `ab-media` + purge des versions non courantes après 30 j.
2. **Inventaire quotidien** (clé, taille, ETag, version, last-modified) stocké dans les backups → détection des disparitions.
3. **Réplication** (v1) vers `ab-media-replica` (second bucket ou second compte).
4. **Restauration** : par version (objet supprimé/écrasé) ou depuis la réplique.
5. **Jamais** de `DeleteObject` déclenché par Vault sans confirmation explicite et audit.

## 6. Chiffrement

- Algorithme : AES-256-GCM, nonce 96 bits aléatoire par artefact.
- Clé : `BACKUP_MASTER_KEY` (32 octets) → `HKDF-SHA256(master, salt=project/env, info="ab.backup/1")`.
- AAD : `project/env/kind/run_id` (empêche le déplacement d'un artefact d'un projet à l'autre).
- `key_id` versionné ; anciennes clés conservées dans un keyring chiffré pour lire les anciens backups.
- Les métadonnées et manifestes restent lisibles sans clé (mais sans secret).
- Le bucket active aussi le chiffrement SSE R2 (défense en profondeur).

## 7. Cycle de vie — template

Voir `infra/r2-lifecycle.json`. Règles :

- `projects/` : transition vers stockage froid si disponible, expiration 400 j.
- `_quarantine/` : expiration 7 j.
- `legacy/` : conservation 1 an puis purge manuelle validée.
- `catalog/` : jamais expiré (petit).

## 8. Coûts & bonnes pratiques

- Compresser avant chiffrement (gzip niveau 9 ; `zstd` pour les sources).
- Ne pas versionner les gros binaires dans Git : `git archive` du commit suffit.
- Ne pas copier les médias chaque jour : inventaire + versioning.
- Surveiller `storage_snapshots` (objets, octets) et alerter sur une dérive > 20 %/semaine.
- Egress R2 gratuit : télécharger un artefact pour restauration ne coûte rien.
