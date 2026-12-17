# Threat model (STRIDE) — Bulles Vault

> English | [Français](fr/THREAT_MODEL.md)

| Threat | Vector | Impact | Implemented mitigation |
| --- | --- | --- | --- |
| **Disclosure** | Leak or illegitimate access to the S3/R2 bucket | Critical | Client-side AES-256-GCM encryption (`ABK1`) before upload |
| **Disclosure** | `.env` secrets embedded in the file archive | High | `DEFAULT_EXCLUDES` excludes `.env`, `.env.*`, `*.db`, `.git` |
| **Tampering** | Altered or corrupted S3 archive | High | GCM AuthTag (immediate failure on decryption) + `verifyDump` / `verifyTarGz` |
| **Tampering** | Accidental write to the production database | Critical | Safe `.restore/` mode by default; `--apply` requires `--confirm-host` |
| **Elevation of Privilege** | Trapped archive (`../` path, outgoing symlink) | High | `assertSafeTarGz` validates paths and links before extraction |
| **Repudiation** | Accidental deletion of a backup | High | Double confirmation (`DELETE` / `SUPPRIMER`) on `vault delete` |
| **Denial of Service** | Loss of the `VAULT_ENCRYPTION_KEY` key | Critical | Displayed by `vault init` with off-site backup guidance |
