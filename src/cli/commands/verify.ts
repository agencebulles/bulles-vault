/**
 * Commande `vault verify` : télécharge, déchiffre et vérifie l'intégrité
 * des sauvegardes dans un dossier temporaire sans laisser de traces.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseAdapter } from '../../adapters/db/index.js';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { verifyTarGz } from '../../core/archive.js';
import { loadConfig } from '../../core/config.js';
import { decryptFileToFile } from '../../core/crypto.js';
import type { BackupTier } from '../../core/rotation.js';
import { t } from '../../i18n.js';
import { getStringFlag, parseCommandArgs } from '../args.js';
import { CliError } from '../errors.js';
import { C } from '../ui.js';
import { listRemoteBackups } from './list.js';

export async function runVerify(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'verify');
  const configPath = getStringFlag(parsed, 'config');
  const { config } = loadConfig(configPath);
  const keyHex = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (!keyHex) {
    throw new Error(t('common.errEncryptionKeyMissing', { env: config.encryption.keyEnv }));
  }

  const tier = (getStringFlag(parsed, 'tier') as BackupTier | undefined) ?? 'daily';
  const s3 = createS3AdapterFromEnv(config.storage);
  const entries = await listRemoteBackups(config, s3);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bulles-vault-verify-'));

  try {
    let checked = 0;

    if (config.database.driver !== 'none') {
      const dbEntry = entries.find((e) => e.ref.kind === 'database' && e.ref.tier === tier);
      if (dbEntry) {
        try {
          const encPath = path.join(tmpDir, 'verify-db.enc');
          await s3.downloadToFile(dbEntry.ref.key, encPath);
          const dbPath = path.join(tmpDir, `verify.${dbEntry.ref.ext}`);
          await decryptFileToFile(encPath, dbPath, keyHex, { gunzip: true });

          const adapter = createDatabaseAdapter(config.database);
          if (adapter) {
            const res = await adapter.verifyDump(dbPath);
            if (!res.ok) throw new Error(res.details);
            console.log(
              `${C.green}✅ ${t('verify.okDb', { stamp: dbEntry.ref.stamp, details: res.details })}${C.reset}`
            );
            checked++;
          }
        } catch (err) {
          throw new CliError(
            t('verify.failDb', { stamp: dbEntry.ref.stamp, message: err instanceof Error ? err.message : String(err) }),
            3
          );
        }
      }
    }

    if (config.files.enabled) {
      const siteEntry = entries.find((e) => e.ref.kind === 'site' && e.ref.tier === tier);
      if (siteEntry) {
        try {
          const encPath = path.join(tmpDir, 'verify-site.enc');
          await s3.downloadToFile(siteEntry.ref.key, encPath);
          const tarPath = path.join(tmpDir, 'verify.tar.gz');
          await decryptFileToFile(encPath, tarPath, keyHex);
          const count = verifyTarGz(tarPath);
          console.log(`${C.green}✅ ${t('verify.okFiles', { stamp: siteEntry.ref.stamp, count })}${C.reset}`);
          checked++;
        } catch (err) {
          throw new CliError(
            t('verify.failFiles', {
              stamp: siteEntry.ref.stamp,
              message: err instanceof Error ? err.message : String(err)
            }),
            3
          );
        }
      }
    }

    if (checked === 0) {
      throw new CliError(t('verify.noArchive', { tier }), 3);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
