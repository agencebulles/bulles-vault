# S3 / R2 storage & GFS rotation — Bulles Vault

> English | [Français](fr/R2_STORAGE.md)

## 1. Object tree

Each project is isolated by its `project` identifier (kebab-case in `vault.config.json`):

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

- `<prefix>`: `backups/` by default (configurable).
- `<ext>`: `sqlite` (Turso/SQLite), `dump` (PostgreSQL), `sql` (MySQL).

## 2. GFS (Grandfather-Father-Son) rules

- **`daily`**: written on every run (default retention: **7**).
- **`weekly`**: written on Sunday UTC (default retention: **4**).
- **`monthly`**: written on the first Sunday of the month UTC (default retention: **3**).
- Automatic purge after upload (or via `vault prune`).

## 3. Bucket lifecycle (optional)

- The [infra/r2-lifecycle.json](../infra/r2-lifecycle.json) file provides an example of a complementary R2/S3 lifecycle rule.
