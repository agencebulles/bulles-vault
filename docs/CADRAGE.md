# CADRAGE — Bulles Vault

> Statut : **DRAFT (phase 0)** · Version : 0.1.0 · Projet conçu par **Agence Bulles** (agencebulles.net)
> Validation humaine requise avant de clore la phase 0.

## 1. Contexte

- **Écosystème** : 6 projets Coolify, 10 applications, plusieurs domaines (`agencebulles.net`, `lodgi`, `brvmradar.app`, `meya.me`, `smatech-multiservices.com`, `syntaxia.agencebulles.net`), une seule base Turso par application, des médias sur Cloudflare R2.
- **Existant** : sauvegarde Turso chiffrée pour `agencebulles-website` (GitHub Actions, GFS 7/4/3) ; script de sauvegarde dédié à `lodgi` (Coolify cron, 7/4/6) ; les autres applications n'ont pas de sauvegarde centralisée ni de test de restauration tracé.
- **Faiblesse structurelle** : un seul serveur Coolify (`localhost`) héberge toutes les applications. Une panne de l'hôte coupe **à la fois** les SaaS et la console de sauvegarde si elle y est installée.
- **R2** : stocke déjà des médias applicatifs et, par projet, des dumps de bases. Les conventions de nommage et les buckets diffèrent d'un projet à l'autre.

## 2. Problème

- Impossible de savoir en un coup d'œil **ce qui est sauvegardé, quand, et si la sauvegarde est restaurable**.
- Restaurer un projet exige de retrouver des jetons, un script et une procédure propres à ce projet : délai long, risque d'erreur sous stress.
- Si `agencebulles.net` (ou le VPS) est indisponible, le propriétaire n'a **aucun point d'accès** aux sauvegardes.
- Les médias R2 et les sauvegardes cohabitent sans isolation ni protection contre une suppression accidentelle ou malveillante.

## 3. Cible / personas

- **Propriétaire (décideur, non-technicien sous stress)** : ouvre la console, voit l'état de chaque projet, restaure en un clic ou télécharge un kit.
- **Opérateur technique (lead-dev / ops-quality / agent)** : configure les projets, lance et vérifie les sauvegardes, exécute les restaurations avancées.
- **Urgence** : accès depuis un autre appareil, sans dépendance au domaine ni au VPS principal.

## 4. Objectifs & KPIs

| Objectif | KPI |
| --- | --- |
| Couverture | 100 % des environnements de production enrôlés et sauvegardés |
| Fraîcheur | RPO ≤ 24 h par défaut (6 h possible), alerte si dépassé |
| Restaurabilité | RTO ≤ 30 min (base + application) sur un hôte sain |
| Confiance | 100 % des sauvegardes vérifiées (checksum + relecture) ; 1 test de restauration réussi par mois et par projet critique |
| Sécurité | 0 secret en clair sur R2 ou en base ; 100 % des accès tracés |
| Disponibilité | Console joignable même si `agencebulles.net` est hors ligne |

## 5. Périmètre

### v0 — socle (bêta privée)
- Registre des projets/environnements (UI + API), import initial depuis Coolify.
- Sauvegarde **Turso** (dump logique), **configuration** (variables Coolify), **source** (commit Git exact), **inventaire médias** R2.
- Chiffrement AES-256-GCM, manifeste + checksums, upload R2, rétention GFS.
- Déclenchement manuel + planifié, journal d'audit, alertes e-mail.
- Restauration **bleu/vert** : nouvelle base Turso, import, vérification, bascule de variable Coolify, redéploiement, rollback.
- CLI de secours (`scripts/restore.ts`) + export d'un kit hors ligne.

### v1 — fiabilité & indépendance
- Console sur **hôte distinct** + accès Cloudflare Access.
- **Console de secours** Cloudflare Worker en lecture seule (`secours.<domaine>`), téléchargement signé + déclenchement GitHub Actions.
- Test de restauration automatique (base éphémère) et tableau de bord de conformité.
- Intégration dans l'admin Agence Bulles (page « Sauvegardes » via API, SSO signé).
- Inventaire médias avec détection de suppressions et restauration par version.

### v2 — extension
- Adaptateurs PostgreSQL/MySQL, serveurs Rust, sites statiques.
- Réplication des médias vers un second compte/bucket.
- Multi-utilisateurs et rôles, exports de conformité, offre managée pour clients.

### Hors périmètre
- PRA complet multi-région actif/actif.
- Sauvegarde des postes de travail et des dépôts Git locaux.
- Gestion de paquets ou déploiement initial des projets.

## 6. Modèle économique

- **Outil interne** (centre de coût), pas de facturation.
- Coût cible : < 15 USD/mois (VPS de secours + stockage R2 + opérations).
- Option v2 : sauvegarde managée pour les clients Agence Bulles (offre séparée, jalon humain).

## 7. Données personnelles & conformité

- **Régime** : Côte d'Ivoire, loi n°2013-450 (ARTCI). Obligations exactes à valider par une personne compétente.
- **Données dans les sauvegardes** : données clients des SaaS (identités, contacts, factures, réservations, messages). Les sauvegardes sont donc **sensibles par nature**.
- **Minimisation** : ne sauvegarder que les bases et médias nécessaires ; pas de logs bruts ni de secrets en clair.
- **Chiffrement** : en transit (TLS) et au repos (AES-256-GCM côté application + SSE R2).
- **Accès** : un seul propriétaire, 2FA, journal d'audit, revue trimestrielle.
- **Conservation** : GFS configurable par projet ; purge documentée et tracée.
- **Sous-traitants** : Cloudflare (R2, Access, Workers), Turso, hébergeur du VPS, GitHub. Localisation à documenter.
- **Droits des personnes** : la restauration ne doit pas réintroduire des données supprimées ; procédure de purge post-restauration à prévoir.

## 8. Hypothèses

- [ ] Chaque application de production utilise une base Turso (ou peut être exportée en SQL logique).
- [ ] Les variables d'environnement Coolify suffisent à reconstruire une application.
- [ ] Les images Docker peuvent être reconstruites depuis Git ; les releases sont taguées.
- [ ] Un second hôte (ou un Worker) peut être financé et maintenu.
- [ ] Les médias R2 sont versionnés ou réplicables.

## 9. Questions ouvertes (à trancher avant phase 2)

- [ ] **Nom** : `Bulles Vault` (travailler), alternatives `SOS Bulles`, `SauveGarde`.
- [ ] **Hôte de secours** : second VPS (recommandé) ou Worker seul ? Coût accepté ?
- [ ] **Domaine indépendant** : garder `vault.agencebulles.net` ou enregistrer un domaine séparé (ex. `bulles-vault.com`) pour survivre à une perte du compte Cloudflare principal ?
- [ ] **Clé maître** : où est l'escrow hors ligne (gestionnaire de mots de passe, papier en coffre) ?
- [ ] **Médias** : versioning R2 suffit-il, ou réplication vers un second compte ?
- [ ] **Périmètre initial** : les 4 projets critiques (`agencebulles`, `lodgi`, `brvmradar`, `meya.me`) ou les 6 ?
- [ ] **Intégration admin Agence Bulles** : SSO signé ou simple lien (v0) ?

## 10. Critères de sortie de phase 0

- Périmètre v0/v1 validé, questions ci-dessus tranchées.
- `BLUEPRINT.md` et `DATABASE.md` relus.
- Accord explicite sur le principe « console hors du VPS principal ».
