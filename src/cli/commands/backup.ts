/**
 * Commande `vault backup` : sauvegarde DB + fichiers, compression, chiffrement AES-256-GCM,
 * upload S3/R2 et rotation GFS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDatabaseAdapter } from '../../adapters/db/index.js';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import type { StorageAdapter } from '../../adapters/storage/types.js';
import { createTarGz, getGzipLevel } from '../../core/archive.js';
import { type DatabaseDriver, loadConfig, type VaultConfig } from '../../core/config.js';
import { encryptStreamToFile } from '../../core/crypto.js';
import { type BackupKind, isoStamp, normalizePrefix, planRotation, tierKeysFor } from '../../core/rotation.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { C, formatBytes } from '../ui.js';

const DRIVER_EXTENSIONS: Record<Exclude<DatabaseDriver, 'none'>, string> = {
  turso: 'sqlite',
  sqlite: 'sqlite',
  postgres: 'dump',
  mysql: 'sql',
  mongodb: 'archive'
};

function resolveEncryptionKey(config: VaultConfig, skipUpload: boolean): string {
  const key = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (key) return key;
  if (skipUpload) {
    console.log(
      `${C.yellow}⚠️  ${config.encryption.keyEnv} absent — clé de simulation utilisée (--skip-upload).${C.reset}`
    );
    return '0'.repeat(64);
  }
  throw new Error(`Clé de chiffrement absente : définissez ${config.encryption.keyEnv}`);
}

async function printDryRunPlan(
  config: VaultConfig,
  now: Date,
  stamp: string,
  runDb: boolean,
  runFiles: boolean
): Promise<void> {
  console.log(`\n${C.bold}🔍 Plan de sauvegarde (dry-run) [${config.project}] → ${stamp}${C.reset}`);
  console.log(`${C.dim}– Aucune archive ne sera écrite, aucun upload ne sera effectué.${C.reset}`);

  if (runDb && config.database.driver !== 'none') {
    const ext = DRIVER_EXTENSIONS[config.database.driver];
    const keys = tierKeysFor(now, stamp, config.project, 'database', ext, config.storage.prefix);
    console.log(`\n${C.cyan}Base de données (${config.database.driver}) :${C.reset}`);
    for (const key of [keys.daily, keys.weekly, keys.monthly].filter(Boolean)) {
      console.log(`  ${C.dim}→${C.reset} ${key}`);
    }
  }

  if (runFiles) {
    const keys = tierKeysFor(now, stamp, config.project, 'site', 'tar', config.storage.prefix);
    console.log(`\n${C.pink}Fichiers (${config.files.include.join(', ')}) :${C.reset}`);
    for (const key of [keys.daily, keys.weekly, keys.monthly].filter(Boolean)) {
      console.log(`  ${C.dim}→${C.reset} ${key}`);
    }
  }

  const keyEnv = config.encryption.keyEnv;
  if (!process.env[keyEnv] && !process.env.BACKUP_ENCRYPTION_KEY) {
    console.log(
      `\n${C.yellow}⚠️  Clé de chiffrement absente (${keyEnv}) — requise pour une sauvegarde réelle.${C.reset}`
    );
  }

  try {
    const s3 = createS3AdapterFromEnv(config.storage);
    const prefix = `${normalizePrefix(config.storage.prefix)}${config.project}/`;
    const objects = await s3.listObjects(prefix);
    const kinds: BackupKind[] = [];
    if (runDb) kinds.push('database');
    if (runFiles) kinds.push('site');

    let total = 0;
    for (const kind of kinds) {
      const deletions = planRotation(
        objects.map((o) => o.key),
        config.project,
        kind,
        config.retention,
        config.storage.prefix
      );
      for (const del of deletions) {
        console.log(`${C.yellow}  [rotation] serait supprimé :${C.reset} ${del.key}`);
        total++;
      }
    }
    console.log(
      `\n${C.dim}– Rotation GFS prévisionnelle : ${total} archive(s) à purger (rétention ${config.retention.daily}/${config.retention.weekly}/${config.retention.monthly}).${C.reset}`
    );
  } catch (err) {
    console.log(
      `\n${C.yellow}⚠️  Aperçu rotation ignoré (${err instanceof Error ? err.message : String(err)}).${C.reset}`
    );
  }
}

/** Plan d'upload : un PUT unique (daily) puis copies serveur-side (weekly/monthly). */
export function planUploadTargets(
  now: Date,
  stamp: string,
  config: VaultConfig,
  kind: BackupKind,
  ext: string
): { primary: string; copies: string[] } {
  const targets = tierKeysFor(now, stamp, config.project, kind, ext, config.storage.prefix);
  return {
    primary: targets.daily,
    copies: [targets.weekly, targets.monthly].filter((k): k is string => Boolean(k))
  };
}

export async function uploadToTiers(
  s3: StorageAdapter,
  config: VaultConfig,
  kind: BackupKind,
  filePath: string,
  now: Date,
  stamp: string,
  ext: string
): Promise<void> {
  const { primary, copies } = planUploadTargets(now, stamp, config, kind, ext);
  await s3.uploadFile(primary, filePath);
  console.log(`${C.green}☁️  Téléversé :${C.reset} ${primary}`);

  for (const dest of copies) {
    await s3.copyObject(primary, dest);
    console.log(`${C.green}☁️  Copié (serveur-side) :${C.reset} ${dest}`);
  }
}

/** Applique la rotation GFS avec un seul listing S3 pour tous les kinds téléversés. */
export async function applyRotation(
  s3: StorageAdapter,
  config: VaultConfig,
  kinds: BackupKind[],
  skipRotation: boolean
): Promise<void> {
  if (skipRotation || kinds.length === 0) return;

  const prefix = `${normalizePrefix(config.storage.prefix)}${config.project}/`;
  const objects = await s3.listObjects(prefix);
  const keys = objects.map((o) => o.key);

  for (const kind of kinds) {
    const deletions = planRotation(keys, config.project, kind, config.retention, config.storage.prefix);
    for (const del of deletions) {
      await s3.deleteObject(del.key);
      console.log(`${C.dim}🗑️  Rotation GFS : supprimé ${del.key}${C.reset}`);
    }
    console.log(`${C.dim}– Rotation (${kind}) : ${deletions.length} archive(s) purgée(s)${C.reset}`);
  }
}

export async function runBackup(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'backup');
  const { config } = loadConfig(getStringFlag(parsed, 'config'));
  const dbOnly = getBoolFlag(parsed, 'db-only');
  const filesOnly = getBoolFlag(parsed, 'files-only');
  const skipUpload = getBoolFlag(parsed, 'skip-upload');
  const skipRotation = getBoolFlag(parsed, 'skip-rotation');
  const dryRun = getBoolFlag(parsed, 'dry-run');
  const outDir = path.resolve(getStringFlag(parsed, 'out-dir') ?? '.backups');

  if (dbOnly && filesOnly) {
    throw new Error('Options incompatibles : --db-only et --files-only');
  }
  if (dryRun && skipUpload) {
    throw new Error('Options incompatibles : --dry-run et --skip-upload');
  }

  const now = new Date();
  const stamp = isoStamp(now);
  const runDb = !filesOnly && config.database.driver !== 'none';
  const runFiles = !dbOnly && config.files.enabled;

  if (!runDb && !runFiles) {
    console.log(`${C.yellow}⚠️  Aucune cible active (database.driver=none et files.enabled=false).${C.reset}`);
    return;
  }

  if (dryRun) {
    await printDryRunPlan(config, now, stamp, runDb, runFiles);
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });
  const keyHex = resolveEncryptionKey(config, skipUpload);
  const s3 = skipUpload ? null : createS3AdapterFromEnv(config.storage);
  const uploadedKinds: BackupKind[] = [];

  console.log(`\n${C.bold}🔐 Sauvegarde [${config.project}] → ${stamp}${C.reset}`);

  if (runDb) {
    const adapter = createDatabaseAdapter(config.database);
    if (adapter) {
      const dumpPath = path.join(outDir, `db-${stamp}.${adapter.extension}`);
      console.log(`${C.dim}– Export base (${adapter.driver})…${C.reset}`);
      const dump = await adapter.exportDump(dumpPath);
      const encPath = `${dumpPath}.gz.enc`;
      await encryptStreamToFile(fs.createReadStream(dump.filePath), encPath, keyHex, {
        gzipLevel: getGzipLevel()
      });
      fs.rmSync(dump.filePath, { force: true });
      const size = fs.statSync(encPath).size;

      console.log(
        `${C.cyan}📦 Base chiffrée :${C.reset} ${formatBytes(size)}${
          dump.tables !== undefined ? ` (${dump.tables} tables, ${dump.rows} lignes)` : ''
        }`
      );

      if (skipUpload) {
        console.log(`${C.yellow}⏭️  --skip-upload : archive locale → ${encPath}${C.reset}`);
      } else if (s3) {
        await uploadToTiers(s3, config, 'database', encPath, now, stamp, adapter.extension);
        uploadedKinds.push('database');
        fs.rmSync(encPath, { force: true });
      }
    }
  }

  if (runFiles) {
    const tarPath = path.join(outDir, `site-${stamp}.tar.gz`);
    console.log(`${C.dim}– Archivage fichiers (tar.gz)…${C.reset}`);
    createTarGz(tarPath, config.files.include, config.files.exclude);
    const encPath = `${tarPath}.enc`;
    await encryptStreamToFile(fs.createReadStream(tarPath), encPath, keyHex);
    fs.rmSync(tarPath, { force: true });
    const size = fs.statSync(encPath).size;

    console.log(`${C.cyan}📦 Fichiers chiffrés :${C.reset} ${formatBytes(size)}`);

    if (skipUpload) {
      console.log(`${C.yellow}⏭️  --skip-upload : archive locale → ${encPath}${C.reset}`);
    } else if (s3) {
      await uploadToTiers(s3, config, 'site', encPath, now, stamp, 'tar');
      uploadedKinds.push('site');
      fs.rmSync(encPath, { force: true });
    }
  }

  if (s3) {
    await applyRotation(s3, config, uploadedKinds, skipRotation);
  }

  console.log(`\n${C.green}✅ Sauvegarde terminée.${C.reset}`);
}
