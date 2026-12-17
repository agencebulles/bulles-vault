# Cadrage — Bulles Vault

> [English](../CADRAGE.md) | Français

## 1. Problème

- Les sauvegardes applicatives hébergées sur le même serveur que l'application tombent en panne en même temps qu'elle.
- Chaque projet finit par dupliquer des scripts ad hoc de dump, compression, chiffrement et rotation, rarement testés en restauration.

## 2. Solution

- **Bulles Vault** est un CLI open source autonome (`npx bulles-vault`) qui fonctionne indépendamment de tout serveur web ou API applicative.
- Il unifie :
  - l'export multi-bases (`turso`, `sqlite`, `postgres`, `mysql`) ;
  - l'archivage de fichiers (`tar.gz` avec exclusions standardisées) ;
  - le chiffrement **AES-256-GCM côté client** avant envoi ;
  - l'upload et la rotation **GFS** vers tout stockage compatible S3 ;
  - la vérification d'intégrité et la restauration sûre dans `.restore/`.

## 3. Périmètre

- **Inclus (v0.2.0)** : CLI interactif + mode CI, configuration `vault.config.json`, adaptateurs `turso`/`sqlite`/`postgres`/`mysql`/`s3`, tests Vitest, workflows GitHub Actions.
- **Hors périmètre (v0.2.0)** : interface web, orchestration de déploiement ou gestion de serveurs.
