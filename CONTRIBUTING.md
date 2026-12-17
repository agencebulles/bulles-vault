# Contributing to Bulles Vault

> English | [Français](CONTRIBUTING.fr.md)

Thank you for your interest!

## Prerequisites
- Clone the repository and work on a dedicated branch (`feat/...`, `fix/...`) — never directly on `main`.
- Follow conventional commits (`type(scope): summary`).

## Development & validation
```bash
npm ci
npm run check        # biome lint + typecheck + tests + build
npm run format       # Biome formatting
```

## S3 integration test (local MinIO)
```bash
docker compose -f docker-compose.dev.yml up -d
VAULT_IT_S3_ENDPOINT=http://127.0.0.1:9000 npm run test:minio
docker compose -f docker-compose.dev.yml down
```
- Without `VAULT_IT_S3_ENDPOINT`, the integration test is skipped.
- Local endpoint → `forcePathStyle` enabled automatically (or `S3_FORCE_PATH_STYLE=true`).

## Adding a database adapter
1. Implement the `DatabaseAdapter` interface (`exportDump`, `verifyDump`, `restoreDump`) in `src/adapters/db/`.
2. Add the matching unit tests in `tests/`.
3. Document the expected environment variable in `README.md`.

## Interface translations
- The CLI and documentation are bilingual (English primary, French secondary).
- CLI messages live in `src/i18n.ts` (`en` and `fr` catalogs must stay in sync).
- English docs are in `docs/`, French mirrors in `docs/fr/`; keep both updated together.
