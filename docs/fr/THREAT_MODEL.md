# Modèle de menace (STRIDE) — Bulles Vault

> [English](../THREAT_MODEL.md) | Français

| Menace | Vecteur | Impact | Mitigation implémentée |
| --- | --- | --- | --- |
| **Disclosure** | Fuite ou accès illégitime au bucket S3/R2 | Critique | Chiffrement AES-256-GCM côté client (`ABK1`) avant upload |
| **Disclosure** | Secrets `.env` embarqués dans l'archive fichiers | Élevé | `DEFAULT_EXCLUDES` exclut `.env`, `.env.*`, `*.db`, `.git` |
| **Tampering** | Archive S3 altérée ou corrompue | Élevé | AuthTag GCM (échec immédiat au déchiffrement) + `verifyDump` / `verifyTarGz` |
| **Tampering** | Écriture accidentelle sur la base de prod | Critique | Mode sûr `.restore/` par défaut ; `--apply` exige `--confirm-host` |
| **Elevation of Privilege** | Archive piégée (chemin `../`, lien symbolique sortant) | Élevé | `assertSafeTarGz` valide chemins et liens avant extraction |
| **Repudiation** | Suppression accidentelle d'une sauvegarde | Élevé | Double confirmation `SUPPRIMER` sur `vault delete` |
| **Denial of Service** | Perte de la clé `VAULT_ENCRYPTION_KEY` | Critique | Affichée à `vault init` avec consigne de sauvegarde hors-site |
