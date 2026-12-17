# Security — Bulles Vault

> English | [Français](fr/SECURITY.md)

## 1. Client-side encryption (Zero-Knowledge Cloud)

- **Algorithm**: authenticated AES-256-GCM.
- **Binary format (`ABK1`)**: `[ABK1 (4 B)][random IV (12 B)][GCM AuthTag (16 B)][Ciphertext]`.
- **Key**: 256 bits (64 hexadecimal characters) via `VAULT_ENCRYPTION_KEY`.
- The S3/R2 provider never receives unencrypted data.

## 2. Secret management

- No secret is stored in `vault.config.json` (only environment variable **names**).
- File archives exclude by default `.env`, `.env.*`, `*.db`, `*.sqlite`, `.git`, `node_modules`.
- Use S3/R2 keys with minimal permissions on the backup bucket only.

## 3. Restore safeguards

- `vault restore` **never** writes to production by default: it extracts and verifies into `.restore/<timestamp>/`.
- The `--apply` option to a remote database requires `--confirm-host <host>`.
- Remote deletion via `vault delete` requires typing the exact confirmation word (`DELETE` in English, `SUPPRIMER` in French).
- **tar.gz archives**: before any extraction, absolute paths, `..` segments, Windows separators and absolute or upward symlinks/hardlinks are refused (`assertSafeTarGz`).
- **Traceability**: each restore is logged as JSONL in `<out-dir>/audit.jsonl` (or `--audit-log`), without writing to the repository.
