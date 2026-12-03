# RUNBOOK — Bulles Vault

> Procédures opérationnelles. À lire avant toute restauration. Toute action destructive = confirmation humaine.
> Accès de test locaux : `docs/credentials.md` (local, non versionné).

## 1. Rôles & responsabilités

| Action | Responsable | Validation |
| --- | --- | --- |
| Enrôlement d'un projet | `lead-dev` | propriétaire |
| Run manuel / vérification | `operator` | — |
| Restauration réelle | `owner` | step-up + slug tapé |
| Rotation de clé / jeton | `owner` | tracée |
| Test de restauration mensuel | `ops-quality` | rapport |
| Purge d'artefacts | `owner` | confirmation explicite |

## 2. Routine

### Quotidien (automatique)
- Cron 02:00 UTC → sauvegardes de tous les environnements actifs.
- Vérification checksum + relecture R2.
- Alerte e-mail si échec, run bloqué > 30 min ou RPO dépassé.

### Hebdomadaire (5 min)
- [ ] Tableau de bord : tous les environnements en `verified`.
- [ ] Âge du dernier backup < RPO.
- [ ] Aucun `partial`/`failed` non expliqué.
- [ ] Espace R2 stable (< +20 %).
- [ ] Un test de restauration éphémère réussi dans la semaine.

### Mensuel (30 min)
- [ ] Restauration complète d'un projet tournant (rotation) sur base éphémère.
- [ ] Contrôles métier documentés (login, liste, facture, etc.).
- [ ] Vérification d'un artefact ancien (déchiffrement avec la clé courante).
- [ ] Revue des accès et des jetons.
- [ ] Consigner le résultat dans le journal (§ 8).

### Trimestriel
- [ ] Rotation des jetons Turso/Coolify/R2/GitHub.
- [ ] Test de perte de la console (Worker + kit hors ligne).
- [ ] Revue Cloudflare Access, WAF, enregistrements DNS.
- [ ] Test d'escrow de la clé maître.

## 3. Scénario A — Base corrompue ou données perdues

```
1. Vault → projet → environnement → choisir le dernier run `verified`
2. Restaurer → mode `new_database` → préflight
3. Vérifier le plan (RTO estimé, taille, commit)
4. Confirmer (step-up + slug)
5. Attendre : création base → import → vérification → bascule Coolify → healthcheck
6. Contrôles métier :
   - login administrateur
   - lecture d'une entité clé (ex. dernière réservation)
   - génération d'une facture/reçu
7. Laisser l'ancienne base 24 h, puis purge automatique
8. Télécharger le rapport de restauration
```

Rollback : `Restaurer → rollback` (réapplique l'ancienne URL/jeton et redémarre).

CLI équivalent :

```bash
node scripts/restore.ts \
  --project lodgi --env production \
  --run latest --mode new-database \
  --confirm lodgi
```

## 4. Scénario B — Application ou VPS perdu

```
1. Console Vault (hôte distinct) → projet → dernier run vérifié
2. Vérifier que le dépôt GitHub et le commit sont disponibles
3. Restaurer la base (scénario A) sur une base neuve
4. Redéployer l'application :
   - Coolify → application → deploy au commit sauvegardé
   - ou recréer l'application depuis le repo + Dockerfile
5. Réinjecter les variables depuis le backup `config` (chiffré)
6. Mettre à jour TURSO_DATABASE_URL / AUTH_TOKEN vers la base restaurée
7. Healthcheck + contrôles métier
8. Mettre à jour les DNS si le domaine a changé
```

## 5. Scénario C — `agencebulles.net` ou le VPS principal est down

> C'est le scénario qui justifie l'existence de Vault.

```
Niveau 1 — Console Vault (hôte indépendant)
  https://vault.<domaine> → Cloudflare Access → passkey + TOTP
  → catalogue, runs, téléchargement, restauration

Niveau 2 — Console de secours (Worker)
  https://secours.<domaine> → Access
  → liste des artefacts R2, liens signés (15 min), déclenchement GitHub Actions

Niveau 3 — Kit hors ligne
  restore-kit/<slug>.tar.gz sur le poste + gestionnaire de mots de passe
  → CLI + manifestes + runbook + clé maître
  → restauration sans aucune dépendance à l'écosystème
```

- Le Worker ne peut **pas** écrire en base : il fournit un téléchargement et déclenche un workflow.
- Si le compte Cloudflare est lui-même inaccessible, le kit hors ligne est la seule voie.
- DNS : conserver un domaine de secours enregistré ailleurs, ou un export de zone hors ligne.

## 6. Scénario D — Compromission d'un jeton

```
1. Révoquer le jeton chez le fournisseur (Turso / Coolify / R2 / GitHub)
2. Créer un nouveau jeton à scope minimal
3. Vault → Paramètres → Credentials → remplacer (jamais afficher l'ancien)
4. Vérifier les runs et l'audit sur la période d'exposition
5. Forcer un run de vérification
6. Consigner l'incident (date, portée, actions)
```

## 7. Scénario E — Perte de la clé maître

- **Les artefacts existants sont illisibles** sans la clé.
- Vérifier immédiatement les deux escrows (gestionnaire + coffre physique).
- Si la clé est perdue : conserver les artefacts (ils restent illisibles mais audités), créer une nouvelle clé, relancer des sauvegardes fraîches, documenter la perte.
- Ne jamais supprimer les anciens artefacts « inutiles » : une clé peut être retrouvée.

## 8. Journal des tests de restauration

| Date | Projet | Mode | Durée | Résultat | Contrôles métier | Opérateur |
| --- | --- | --- | --- | --- | --- | --- |
| — | — | — | — | — | — | — |

Règle : **une sauvegarde jamais restaurée n'est pas une sauvegarde**. Un mois sans test = alerte.

## 9. RPO / RTO cibles

| Projet | Criticité | RPO | RTO base | RTO complet |
| --- | --- | --- | --- | --- |
| `agencebulles` | P0 | 24 h | 15 min | 30 min |
| `lodgi` | P0 | 24 h | 15 min | 30 min |
| `brvmradar` | P1 | 24 h | 20 min | 45 min |
| `meya.me` | P1 | 24 h | 20 min | 45 min |
| `smatech-website` | P2 | 48 h | 30 min | 1 h |
| `syntaxia-lab` | P2 | 48 h | 30 min | 1 h |

## 10. Escalade

1. Alerte automatique → propriétaire.
2. Pas de réponse sous 30 min → téléphone (répertoire hors ligne).
3. Restauration impossible → kit hors ligne + fournisseur (Turso/Cloudflare/GitHub).
4. Incident majeur → ouvrir une **Issue GitHub** et consigner chaque étape.

## 11. Maintenance planifiée

- Mise à jour de Vault : staging → validation → production (jamais le vendredi).
- Migration de schéma Vault : backup Vault d'abord, puis migration (jalon humain si non local).
- Changement de politique de rétention : documenter et vérifier l'impact stockage.
