# THREAT MODEL — STRIDE

> Projet : Bulles Vault · Date : 2026-12-03 · Auteur : `lead-dev`
> Actifs critiques : bases de production, secrets d'environnement, capacité de redéploiement, clé maître.

## 1. Surface d'attaque

| Point d'entrée | Exposition | Contrôle |
| --- | --- | --- |
| Console web | Internet via Cloudflare Access | auth + passkey + TOTP + step-up |
| API cron | Internet (Bearer HMAC) | secret long, rotation, rate limit |
| Worker de secours | Internet via Access | lecture seule, jetons courts |
| Turso (métadonnées) | managé | jeton dédié |
| R2 `ab-backups` | privé | clés S3 scopées, object lock |
| R2 `ab-media` | privé/public | lecture seule pour Vault |
| Coolify API | réseau privé/VPN | jeton scopé, IP allowlist |
| GitHub API | Internet | jeton lecture + actions limitées |
| Poste de l'opérateur | local | kit hors ligne, clé maître |

## 2. Matrice STRIDE

| Catégorie | Menace | Impact | Mitigation | Vérifié |
| --- | --- | --- | --- | --- |
| Spoofing | Vol de session console | Critique | cookie strict, 30 min, step-up, Access, rotation | [ ] |
| Spoofing | Faux appel `/api/cron/backup` | Majeur | Bearer HMAC long, comparaison temps constant | [ ] |
| Spoofing | Faux webhook de secours | Majeur | signature + nonce + expiration | [ ] |
| Tampering | Modification d'un dump sur R2 | Critique | AES-GCM (authentifié), checksums, object lock, versioning | [ ] |
| Tampering | Déplacement d'un artefact vers un autre projet | Critique | AAD = project/env/kind/run | [ ] |
| Tampering | Altération du manifeste | Majeur | manifeste signé/HMAC, `latest.json` vérifié | [ ] |
| Repudiation | Restauration non tracée | Critique | audit append-only + copie R2 + IP + step-up | [ ] |
| Information disclosure | Fuite de la clé maître | Critique | escrow hors ligne, pas de log, rotation | [ ] |
| Information disclosure | Config d'env lisible sur R2 | Critique | chiffrement applicatif avant upload | [ ] |
| Information disclosure | Jeton dans une réponse/URL | Critique | jamais d'exposition, liens signés courts | [ ] |
| Information disclosure | Bucket médias public mal configuré | Majeur | politique par bucket, revue trimestrielle | [ ] |
| Denial of service | Épuisement stockage/CPU par gros dump | Majeur | streaming, limites par artefact, quotas, alerte | [ ] |
| Denial of service | Suppression massive R2 | Critique | object lock, versioning, réplication, alerte | [ ] |
| Elevation of privilege | `operator` déclenche une restauration | Critique | RBAC serveur + step-up owner | [ ] |
| Elevation of privilege | IDOR sur `/api/restores/:id` | Critique | vérification propriétaire + état, IDs non devinables | [ ] |
| Elevation of privilege | Jeton Coolify sur-scopé | Critique | scope minimal, projet dédié, rotation | [ ] |

## 3. Scénarios de perte de données

| Scénario | Probabilité | Impact | Réponse |
| --- | --- | --- | --- |
| Corruption Turso | Moyenne | Critique | dump J-1 + restauration bleu/vert |
| Suppression accidentelle d'un projet | Faible | Critique | base conservée 24 h + backups GFS |
| Suppression du bucket médias | Faible | Majeur | versioning + réplique (v1) |
| Perte du VPS principal | Moyenne | Critique | console sur hôte distinct + redeploy Git |
| Perte du compte Cloudflare | Faible | Critique | domaine de secours + kit hors ligne + export catalogue |
| Perte de la clé maître | Faible | Critique | escrow double + test trimestriel |
| Ransomware du VPS | Faible | Critique | backups hors hôte + object lock + jetons révocables |

## 4. Hypothèses de sécurité

- Cloudflare Access est correctement configuré (revue trimestrielle).
- Le poste de l'opérateur est chiffré (FileVault) et à jour.
- Les jetons fournisseurs ont des scopes limités, vérifiés à l'enrôlement.
- Le bucket `ab-backups` n'a ni domaine public ni CORS.
- Les images Docker sont scannées avant déploiement.

## 5. Checklist avant mise en production

- [ ] Les 15 lignes STRIDE vérifiées et cochées.
- [ ] Test de restauration complet réussi sur un environnement jetable.
- [ ] Test de perte de la console (Worker + kit) réussi.
- [ ] Rotation de tous les jetons effectuée après les tests.
- [ ] Audit activé et copie R2 vérifiée.
- [ ] Object lock + versioning confirmés sur les buckets.
- [ ] Escrow de la clé maître confirmé hors ligne.
