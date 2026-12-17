# Stockage S3 / R2 & Rotation GFS — Bulles Vault

> [English](../R2_STORAGE.md) | Français

## 1. Arborescence des objets

Chaque projet isolé par son identifiant `project` (kebab-case dans `vault.config.json`) :

```text
<prefix><project>/
├── database/
│   ├── daily/db-YYYYMMDD-HHMM.<ext>.gz.enc
│   ├── weekly/db-YYYYMMDD-HHMM.<ext>.gz.enc
│   └── monthly/db-YYYYMMDD-HHMM.<ext>.gz.enc
└── site/
    ├── daily/site-YYYYMMDD-HHMM.tar.gz.enc
    ├── weekly/site-YYYYMMDD-HHMM.tar.gz.enc
    └── monthly/site-YYYYMMDD-HHMM.tar.gz.enc
```

- `<prefix>` : `backups/` par défaut (configurable).
- `<ext>` : `sqlite` (Turso/SQLite), `dump` (PostgreSQL), `sql` (MySQL).

## 2. Règles GFS (Grandfather-Father-Son)

- **`daily`** : écrit à chaque exécution (conservation par défaut : **7**).
- **`weekly`** : écrit le dimanche UTC (conservation par défaut : **4**).
- **`monthly`** : écrit le 1er dimanche du mois UTC (conservation par défaut : **3**).
- Purge automatique après upload (ou via `vault prune`).

## 3. Lifecycle bucket (optionnel)

- Le fichier [infra/r2-lifecycle.json](../../infra/r2-lifecycle.json) fournit un exemple de règle de cycle de vie R2/S3 complémentaire.
