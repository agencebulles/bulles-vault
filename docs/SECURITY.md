# SECURITY — Bulles Vault

> La console détient des clés capables de lire toutes les bases et de redéployer tous les sites. Son niveau de sécurité doit être supérieur à celui de n'importe quel SaaS sauvegardé.

## 1. Authentification & accès

- **Un seul compte propriétaire**, création hors ligne (pas d'inscription publique).
- **Passkey** (WebAuthn) obligatoire + **TOTP** en second facteur.
- **Cloudflare Access** devant toute l'application (OTP e-mail ou SSO), indépendamment de l'auth applicative.
- **Step-up** avant : restauration, téléchargement d'artefact, révélation de configuration, rotation de jeton.
- Session : 30 min d'inactivité, cookie `HttpOnly`, `Secure`, `SameSite=Strict`, rotation après login.
- Rate limit sur `/login`, `/api/restores/*`, `/api/artifacts/*`.
- Aucune page publique hors `/login` et `/api/health` (réponse minimale).

## 2. Rôles

| Rôle | Droits |
| --- | --- |
| `owner` | tout, avec step-up sur les actions sensibles |
| `operator` | lecture, lancer un backup, vérifier ; pas de restauration ni de rotation |
| `emergency` | lecture du catalogue + téléchargement d'artefact (Worker/kit) |

- Pas de RLS Turso : chaque requête filtre côté serveur, y compris pour un compte unique (défense contre une session volée et les IDOR).

## 3. Secrets

### 3.1 Jetons API
- Stockés **chiffrés** en base (`credentials.secret_enc`), clé dérivée de `BACKUP_MASTER_KEY`.
- Scopes minimaux :
  - Turso : par base, création + lecture ; pas d'accès aux autres bases de l'organisation.
  - Coolify : lecture env + déploiement + restart ; pas de suppression.
  - R2 : `ab-backups` en lecture/écriture, `ab-media` en lecture seule.
  - GitHub : lecture du code + `actions:write` limité au repo de secours.
- Jamais renvoyés par l'API, jamais loggés, jamais dans une URL.
- Rotation trimestrielle ou immédiate en cas de doute ; `last_rotated_at` suivi.

### 3.2 Clé maître
- 32 octets aléatoires, base64, hors ligne **et** dans le gestionnaire de mots de passe.
- Deux copies : gestionnaire + coffre physique. Jamais dans Coolify seul, jamais dans Git.
- Test de déchiffrement trimestriel d'un vieil artefact.
- Perte = sauvegardes illisibles : procédure d'escrow documentée et testée.

### 3.3 Chiffrement des artefacts
- AES-256-GCM, clé HKDF par projet/env, AAD contextuel.
- `key_id` versionné, keyring conservé pour les anciennes clés.
- SSE R2 activé en plus.

## 4. Réseau & surface

- Origine non exposée directement : **Cloudflare Tunnel** vers le VPS.
- Cloudflare proxy orange, SSL Full (Strict), HSTS, WAF, Turnstile sur le login.
- Aucun port d'administration public (SSH par clé, IP allowlist).
- En-têtes : CSP stricte, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`.
- Le Worker de secours n'a que des droits **lecture R2** + déclenchement d'un workflow de restauration.

## 5. Audit

- `audit_events` append-only pour toute action sensible.
- Copie quotidienne chiffrée dans `_audit/` R2 (conservation 2 ans).
- Alertes : login depuis une nouvelle IP, échec step-up répété, restauration, rotation, suppression.
- Rapport hebdomadaire : runs, échecs, RPO, taille, tests.

## 6. Garde-fous de restauration

- Mode par défaut : `dry_run` — aucun effet de bord.
- Restauration réelle : nouvelle base, jamais d'écrasement ; slug tapé manuellement ; step-up.
- Ancienne base conservée 24 h ; rollback en un clic.
- Interdiction de restaurer un run non `verified`.
- Un seul opérateur à la fois (verrou) ; double validation possible en v2.
- Toute suppression d'artefact est manuelle, confirmée et auditée.

## 7. Supply chain

- Dépendances verrouillées (`package-lock.json`), Dependabot, `npm audit` en CI.
- Image Docker multi-stage, utilisateur non-root, pas de `latest` en prod.
- Secrets injectés par Coolify (jamais dans l'image).
- Revue de code avant merge sur `main` ; branche `testing`.

## 8. Réponse à incident

| Événement | Réflexe |
| --- | --- |
| Jeton compromis | révoquer chez le fournisseur, rotation Vault, audit, vérifier les runs |
| Clé maître exposée | rotation immédiate, ré-chiffrement des prochains backups, conserver l'ancienne clé pour la lecture |
| Accès console suspect | couper Cloudflare Access, révoquer sessions, examiner l'audit + logs R2 |
| Suppression R2 | arrêter la purge, versioning/object lock, restaurer, enquête |
| Ransomware | isoler le VPS, révoquer les jetons, restaurer depuis `ab-backups` + copie froide |
