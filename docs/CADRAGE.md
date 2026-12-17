# Scoping — Bulles Vault

> English | [Français](fr/CADRAGE.md)

## 1. Problem

- Application backups hosted on the same server as the application fail at the same time as the application.
- Every project ends up duplicating ad-hoc dump, compression, encryption and rotation scripts, rarely tested for restore.

## 2. Solution

- **Bulles Vault** is a standalone open-source CLI (`npx bulles-vault`) that works independently of any web server or application API.
- It unifies:
  - multi-database export (`turso`, `sqlite`, `postgres`, `mysql`);
  - file archiving (`tar.gz` with standardized exclusions);
  - client-side **AES-256-GCM** encryption before upload;
  - upload and **GFS** rotation to any S3-compatible storage;
  - integrity verification and safe restore into `.restore/`.

## 3. Scope

- **Included (v0.2.0)**: interactive CLI + CI mode, `vault.config.json` configuration, `turso`/`sqlite`/`postgres`/`mysql`/`s3` adapters, Vitest tests, GitHub Actions workflows.
- **Out of scope (v0.2.0)**: web interface, deployment orchestration or server management.
