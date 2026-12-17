/**
 * Commande `vault verify` : télécharge, déchiffre et vérifie l'intégrité
 * des sauvegardes dans un dossier temporaire sans laisser de traces.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseAdapter } from '../../adapters/db/index.js';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { gzipDecompress, verifyTarGz } from '../../core/archive.js';
import { loadConfig } from '../../core/config.js';
import { decryptBuffer } from '../../core/crypto.js';
import type { BackupTier } from '../../core/rotation.js';
import { C, getFlagValue } from '../ui.js';
import { fetchRemoteBackups } from './list.js';

export async function runVerify(argv: string[]): Promise<void> {
  const configPath = getFlagValue(argv, '--config');
  const { config } = loadConfig(configPath);
  const keyHex = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (!keyHex) {
    throw new Error(`Clé de chiffrement absente : définissez ${config.encryption.keyEnv}`);
  }

  const tier = (getFlagValue(argv, '--tier') as BackupTier | undefined) ?? 'daily';
  const entries = await fetchRemoteBackups(configPath);
  const s3 = createS3AdapterFromEnv(config.storage);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bulles-vault-verify-'));

  try {
    let checked = 0;

    if (config.database.driver !== 'none') {
      const dbEntry = entries.find((e) => e.ref.kind === 'database' && e.ref.tier === tier);
      if (dbEntry) {
        const enc = await s3.getObject(dbEntry.ref.key);
        const plain = gzipDecompress(decryptBuffer(enc, keyHex));
        const dbPath = path.join(tmpDir, `verify.${dbEntry.ref.ext}`);
        fs.writeFileSync(dbPath, plain);

        const adapter = createDatabaseAdapter(config.database);
        if (adapter) {
          const res = await adapter.verifyDump(dbPath);
          if (!res.ok) throw new Error(`Échec vérification DB : ${res.details}`);
          console.log(`${C.green}✅ DB (${dbEntry.ref.stamp}) :${C.reset} ${res.details}`);
          checked++;
        }
      }
    }

    if (config.files.enabled) {
      const siteEntry = entries.find((e) => e.ref.kind === 'site' && e.ref.tier === tier);
      if (siteEntry) {
        const enc = await s3.getObject(siteEntry.ref.key);
        const tarBuf = decryptBuffer(enc, keyHex);
        const tarPath = path.join(tmpDir, 'verify.tar.gz');
        fs.writeFileSync(tarPath, tarBuf);
        const count = verifyTarGz(tarPath);
        console.log(`${C.green}✅ Fichiers (${siteEntry.ref.stamp}) :${C.reset} tar.gz valide (${count} entrées)`);
        checked++;
      }
    }

    if (checked === 0) {
      console.log(`${C.yellow}Aucune archive trouvée pour le palier "${tier}".${C.reset}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
