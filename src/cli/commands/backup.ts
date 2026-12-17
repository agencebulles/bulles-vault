/**
 * Commande `vault backup` : sauvegarde DB + fichiers, compression, chiffrement AES-256-GCM,
 * upload S3/R2 et rotation GFS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDatabaseAdapter } from '../../adapters/db/index.js';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { createTarGz, gzipCompress } from '../../core/archive.js';
import { loadConfig, type VaultConfig } from '../../core/config.js';
import { encryptBuffer } from '../../core/crypto.js';
import { isoStamp, normalizePrefix, planRotation, tierKeysFor, type BackupKind } from '../../core/rotation.js';
import { C, formatBytes, getFlagValue, hasFlag } from '../ui.js';

function resolveEncryptionKey(config: VaultConfig, skipUpload: boolean): string {
  const key = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (key) return key;
  if (skipUpload) {
    console.log(`${C.yellow}⚠️  ${config.encryption.keyEnv} absent — clé de simulation utilisée (--skip-upload).${C.reset}`);
    return '0'.repeat(64);
  }
  throw new Error(`Clé de chiffrement absente : définissez ${config.encryption.keyEnv}`);
}

async function uploadAndRotate(
  config: VaultConfig,
  kind: BackupKind,
  payload: Buffer,
  now: Date,
  stamp: string,
  ext: string,
  skipRotation: boolean
): Promise<void> {
  const s3 = createS3AdapterFromEnv(config.storage);
  const targets = tierKeysFor(now, stamp, config.project, kind, ext, config.storage.prefix);
  const keys = [targets.daily, targets.weekly, targets.monthly].filter((k): k is string => Boolean(k));

  for (const key of keys) {
    await s3.putObject(key, payload);
    console.log(`${C.green}☁️  Téléversé :${C.reset} ${key}`);
  }

  if (!skipRotation) {
    const prefix = `${normalizePrefix(config.storage.prefix)}${config.project}/${kind}/`;
    const objects = await s3.listObjects(prefix);
    const deletions = planRotation(
      objects.map((o) => o.key),
      config.project,
      kind,
      config.retention,
      config.storage.prefix
    );
    for (const del of deletions) {
      await s3.deleteObject(del.key);
      console.log(`${C.dim}🗑️  Rotation GFS : supprimé ${del.key}${C.reset}`);
    }
    console.log(`${C.dim}– Rotation (${kind}) : ${deletions.length} archive(s) purgée(s)${C.reset}`);
  }
}

export async function runBackup(argv: string[]): Promise<void> {
  const { config } = loadConfig(getFlagValue(argv, '--config'));
  const dbOnly = hasFlag(argv, '--db-only');
  const filesOnly = hasFlag(argv, '--files-only');
  const skipUpload = hasFlag(argv, '--skip-upload') || hasFlag(argv, '--dry-run');
  const skipRotation = hasFlag(argv, '--skip-rotation');
  const outDir = path.resolve(getFlagValue(argv, '--out-dir') ?? '.backups');

  if (dbOnly && filesOnly) {
    throw new Error('Options incompatibles : --db-only et --files-only');
  }

  fs.mkdirSync(outDir, { recursive: true });
  const now = new Date();
  const stamp = isoStamp(now);
  const keyHex = resolveEncryptionKey(config, skipUpload);

  const runDb = !filesOnly && config.database.driver !== 'none';
  const runFiles = !dbOnly && config.files.enabled;

  if (!runDb && !runFiles) {
    console.log(`${C.yellow}⚠️  Aucune cible active (database.driver=none et files.enabled=false).${C.reset}`);
    return;
  }

  console.log(`\n${C.bold}🔐 Sauvegarde [${config.project}] → ${stamp}${C.reset}`);

  if (runDb) {
    const adapter = createDatabaseAdapter(config.database);
    if (adapter) {
      const dumpPath = path.join(outDir, `db-${stamp}.${adapter.extension}`);
      console.log(`${C.dim}– Export base (${adapter.driver})…${C.reset}`);
      const dump = await adapter.exportDump(dumpPath);
      const compressed = gzipCompress(fs.readFileSync(dump.filePath));
      const encrypted = encryptBuffer(compressed, keyHex);
      fs.rmSync(dump.filePath, { force: true });

      console.log(
        `${C.cyan}📦 Base chiffrée :${C.reset} ${formatBytes(encrypted.length)}${
          dump.tables !== undefined ? ` (${dump.tables} tables, ${dump.rows} lignes)` : ''
        }`
      );

      if (skipUpload) {
        const encPath = `${dumpPath}.gz.enc`;
        fs.writeFileSync(encPath, encrypted);
        console.log(`${C.yellow}⏭️  --skip-upload : archive locale → ${encPath}${C.reset}`);
      } else {
        await uploadAndRotate(config, 'database', encrypted, now, stamp, adapter.extension, skipRotation);
      }
    }
  }

  if (runFiles) {
    const tarPath = path.join(outDir, `site-${stamp}.tar.gz`);
    console.log(`${C.dim}– Archivage fichiers (tar.gz)…${C.reset}`);
    createTarGz(tarPath, config.files.include, config.files.exclude);
    const tarBuf = fs.readFileSync(tarPath);
    const encrypted = encryptBuffer(tarBuf, keyHex);
    fs.rmSync(tarPath, { force: true });

    console.log(`${C.cyan}📦 Fichiers chiffrés :${C.reset} ${formatBytes(encrypted.length)}`);

    if (skipUpload) {
      const encPath = `${tarPath}.enc`;
      fs.writeFileSync(encPath, encrypted);
      console.log(`${C.yellow}⏭️  --skip-upload : archive locale → ${encPath}${C.reset}`);
    } else {
      await uploadAndRotate(config, 'site', encrypted, now, stamp, 'tar', skipRotation);
    }
  }

  console.log(`\n${C.green}✅ Sauvegarde terminée.${C.reset}`);
}
