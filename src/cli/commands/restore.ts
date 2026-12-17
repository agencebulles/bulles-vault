/**
 * Commande `vault restore` : téléchargement, déchiffrement AES-256-GCM,
 * vérification d'intégrité obligatoire et extraction sûre dans `.restore/<stamp>/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDatabaseAdapter } from '../../adapters/db/index.js';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { extractTarGz, gzipDecompress, verifyTarGz } from '../../core/archive.js';
import { loadConfig } from '../../core/config.js';
import { decryptBuffer } from '../../core/crypto.js';
import type { BackupTier } from '../../core/rotation.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { C, formatBytes } from '../ui.js';
import { fetchRemoteBackups } from './list.js';

function appendRunbook(entry: string): void {
  const rbPath = path.resolve('docs/RUNBOOK.md');
  if (!fs.existsSync(rbPath)) return;
  const content = fs.readFileSync(rbPath, 'utf8');
  fs.writeFileSync(rbPath, `${content.trimEnd()}\n${entry}\n`, 'utf8');
}

export async function runRestore(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'restore');
  const configPath = getStringFlag(parsed, 'config');
  const { config } = loadConfig(configPath);
  const keyHex = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (!keyHex) {
    throw new Error(`Clé de chiffrement absente : définissez ${config.encryption.keyEnv}`);
  }

  const tier = (getStringFlag(parsed, 'tier') as BackupTier | undefined) ?? 'daily';
  const dateFilter = getStringFlag(parsed, 'date');
  const skipDb = getBoolFlag(parsed, 'skip-db');
  const skipFiles = getBoolFlag(parsed, 'skip-files');
  const apply = getBoolFlag(parsed, 'apply');
  const confirmHost = getStringFlag(parsed, 'confirm-host');
  const baseOutDir = path.resolve(getStringFlag(parsed, 'out-dir') ?? '.restore');

  const entries = await fetchRemoteBackups(configPath);
  const s3 = createS3AdapterFromEnv(config.storage);

  const pickEntry = (kind: 'database' | 'site') =>
    entries.find(
      (e) =>
        e.ref.kind === kind &&
        e.ref.tier === tier &&
        (!dateFilter || e.ref.date === dateFilter)
    );

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const restoreDir = path.join(baseOutDir, stamp);
  fs.mkdirSync(restoreDir, { recursive: true });

  console.log(`\n${C.bold}♻️  Restauration [${config.project}] (palier: ${tier}) → ${restoreDir}${C.reset}`);

  const summary: string[] = [];

  if (!skipDb && config.database.driver !== 'none') {
    const dbEntry = pickEntry('database');
    if (!dbEntry) {
      throw new Error(`Aucune sauvegarde DB trouvée (tier=${tier}${dateFilter ? `, date=${dateFilter}` : ''})`);
    }

    console.log(`${C.dim}– Téléchargement DB : ${dbEntry.ref.key}${C.reset}`);
    const encrypted = await s3.getObject(dbEntry.ref.key);
    const plain = gzipDecompress(decryptBuffer(encrypted, keyHex));
    const dbOutPath = path.join(restoreDir, `db-${dbEntry.ref.stamp}.${dbEntry.ref.ext}`);
    fs.writeFileSync(dbOutPath, plain);

    const adapter = createDatabaseAdapter(config.database);
    if (adapter) {
      const verify = await adapter.verifyDump(dbOutPath);
      if (!verify.ok) {
        throw new Error(`Vérification intégrité DB échouée : ${verify.details}`);
      }
      console.log(`${C.green}✅ Intégrité DB :${C.reset} ${verify.details} (${formatBytes(plain.length)})`);
      summary.push(`db=${dbEntry.ref.stamp} (${verify.details})`);

      if (apply) {
        const targetUrl = process.env[config.database.urlEnv];
        if (!targetUrl) throw new Error(`${config.database.urlEnv} absent pour --apply`);
        const token = config.database.tokenEnv ? process.env[config.database.tokenEnv] : process.env.TURSO_AUTH_TOKEN;
        await adapter.restoreDump(dbOutPath, { targetUrl, authToken: token, confirmHost });
        console.log(`${C.green}🚀 Base restaurée vers cible (${config.database.driver}).${C.reset}`);
      }
    }
  }

  if (!skipFiles && config.files.enabled) {
    const siteEntry = pickEntry('site');
    if (!siteEntry) {
      throw new Error(`Aucune sauvegarde fichiers trouvée (tier=${tier}${dateFilter ? `, date=${dateFilter}` : ''})`);
    }

    console.log(`${C.dim}– Téléchargement fichiers : ${siteEntry.ref.key}${C.reset}`);
    const encrypted = await s3.getObject(siteEntry.ref.key);
    const tarBuf = decryptBuffer(encrypted, keyHex);
    const tarPath = path.join(restoreDir, `site-${siteEntry.ref.stamp}.tar.gz`);
    fs.writeFileSync(tarPath, tarBuf);

    const fileCount = verifyTarGz(tarPath);
    const siteDir = path.join(restoreDir, 'site');
    extractTarGz(tarPath, siteDir);
    fs.rmSync(tarPath, { force: true });

    console.log(`${C.green}✅ Fichiers extraits :${C.reset} ${fileCount} entrées → ${siteDir}`);
    summary.push(`site=${siteEntry.ref.stamp} (${fileCount} fichiers)`);
  }

  appendRunbook(`- ${new Date().toISOString()} — Restore test (${tier}) [${config.project}] : ${summary.join(' | ')}`);
  console.log(`\n${C.green}✅ Restauration vérifiée terminée (${apply ? 'appliquée' : 'mode sûr — aucune écriture prod'}).${C.reset}`);
}
