/**
 * Commande `vault restore` : téléchargement, déchiffrement AES-256-GCM,
 * vérification d'intégrité obligatoire et extraction sûre dans `.restore/<stamp>/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDatabaseAdapter } from '../../adapters/db/index.js';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { extractTarGz, verifyTarGz } from '../../core/archive.js';
import { loadConfig } from '../../core/config.js';
import { decryptFileToFile } from '../../core/crypto.js';
import type { BackupKind, BackupTier } from '../../core/rotation.js';
import { t } from '../../i18n.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { appendAuditLog } from '../audit.js';
import { C, formatBytes, selectPrompt } from '../ui.js';
import { listRemoteBackups } from './list.js';

export async function runRestore(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'restore');
  const configPath = getStringFlag(parsed, 'config');
  const { config } = loadConfig(configPath);
  const keyHex = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (!keyHex) {
    throw new Error(t('common.errEncryptionKeyMissing', { env: config.encryption.keyEnv }));
  }

  let tier = (getStringFlag(parsed, 'tier') as BackupTier | undefined) ?? 'daily';
  let dateFilter = getStringFlag(parsed, 'date');
  const skipDb = getBoolFlag(parsed, 'skip-db');
  const skipFiles = getBoolFlag(parsed, 'skip-files');
  let apply = getBoolFlag(parsed, 'apply');
  const confirmHost = getStringFlag(parsed, 'confirm-host');
  const interactive = getBoolFlag(parsed, 'interactive');
  const baseOutDir = path.resolve(getStringFlag(parsed, 'out-dir') ?? '.restore');
  const auditLogPath = path.resolve(getStringFlag(parsed, 'audit-log') ?? path.join(baseOutDir, 'audit.jsonl'));

  const s3 = createS3AdapterFromEnv(config.storage);
  const entries = await listRemoteBackups(config, s3);

  if (interactive) {
    const kinds: BackupKind[] = [];
    if (!skipDb && config.database.driver !== 'none') kinds.push('database');
    if (!skipFiles && config.files.enabled) kinds.push('site');
    if (kinds.length === 0) {
      throw new Error(t('restore.noTargets'));
    }

    const relevant = entries.filter((e) => kinds.includes(e.ref.kind));
    if (relevant.length === 0) {
      throw new Error(t('restore.noRemote'));
    }

    const tiers = (['daily', 'weekly', 'monthly'] as BackupTier[]).filter((tierName) =>
      relevant.some((e) => e.ref.tier === tierName)
    );
    if (!getStringFlag(parsed, 'tier')) {
      if (tiers.length > 1) {
        const chosen = await selectPrompt<BackupTier>(
          t('restore.tierPrompt'),
          tiers.map((tierName) => ({
            label: tierName,
            hint: t('restore.archiveCount', { count: relevant.filter((e) => e.ref.tier === tierName).length }),
            value: tierName
          }))
        );
        if (!chosen) {
          console.log(`${C.yellow}${t('restore.cancelled')}${C.reset}`);
          return;
        }
        tier = chosen;
      } else {
        tier = tiers[0];
      }
    }
    if (!tiers.includes(tier)) {
      throw new Error(t('restore.noTier', { tier }));
    }

    const dates = [...new Set(relevant.filter((e) => e.ref.tier === tier).map((e) => e.ref.date))].sort().reverse();
    if (!dateFilter) {
      if (dates.length > 1) {
        const chosenDate = await selectPrompt<string>(
          t('restore.datePrompt'),
          dates.map((d) => {
            const forDate = relevant.filter((e) => e.ref.tier === tier && e.ref.date === d);
            return {
              label: d,
              hint: t('restore.dateHint', { stamp: forDate[0]?.ref.stamp ?? d, count: forDate.length }),
              value: d
            };
          })
        );
        if (!chosenDate) {
          console.log(`${C.yellow}${t('restore.cancelled')}${C.reset}`);
          return;
        }
        dateFilter = chosenDate;
      } else {
        dateFilter = dates[0];
      }
    }

    const selected = relevant.filter((e) => e.ref.tier === tier && (!dateFilter || e.ref.date === dateFilter));
    if (selected.length === 0) {
      throw new Error(t('restore.noArchive', { tier, date: dateFilter ?? '—' }));
    }

    console.log(`\n${C.bold}${t('restore.summaryTitle', { project: config.project })}${C.reset}`);
    console.log(`  ${t('restore.summaryTier', { tier })}`);
    console.log(`  ${t('restore.summaryDate', { date: dateFilter })}`);
    for (const e of selected) {
      console.log(`  ${e.ref.kind.padEnd(8)} ${e.ref.key} ${C.dim}(${formatBytes(e.size)})${C.reset}`);
    }

    const confirm = await selectPrompt<boolean>(t('restore.confirmSafe'), [
      {
        label: t('restore.confirmSafeYes'),
        hint: apply ? t('restore.confirmSafeHintApply') : t('restore.confirmSafeHintSafe'),
        value: true
      },
      { label: t('restore.optionCancel'), value: false }
    ]);
    if (!confirm) {
      console.log(`${C.yellow}${t('restore.cancelled')}${C.reset}`);
      return;
    }

    if (apply) {
      const confirmApply = await selectPrompt<boolean>(t('restore.confirmApply'), [
        {
          label: t('restore.confirmApplyYes'),
          hint: confirmHost
            ? t('restore.confirmApplyHintConfirmed', { host: confirmHost })
            : t('restore.confirmApplyHintRemote'),
          value: true
        },
        { label: t('restore.confirmApplyNo'), value: false }
      ]);
      if (confirmApply === null) {
        console.log(`${C.yellow}${t('restore.cancelled')}${C.reset}`);
        return;
      }
      if (!confirmApply) apply = false;
    }
  }

  const pickEntry = (kind: 'database' | 'site') =>
    entries.find((e) => e.ref.kind === kind && e.ref.tier === tier && (!dateFilter || e.ref.date === dateFilter));

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const restoreDir = path.join(baseOutDir, stamp);
  fs.mkdirSync(restoreDir, { recursive: true });

  console.log(`\n${C.bold}♻️  ${t('restore.title', { project: config.project, tier, dir: restoreDir })}${C.reset}`);

  const summary: string[] = [];

  if (!skipDb && config.database.driver !== 'none') {
    const dbEntry = pickEntry('database');
    if (!dbEntry) {
      throw new Error(t('restore.noDbBackup', { tier, dateSuffix: dateFilter ? `, date=${dateFilter}` : '' }));
    }

    console.log(`${C.dim}– ${t('restore.downloadingDb', { key: dbEntry.ref.key })}${C.reset}`);
    const encPath = path.join(restoreDir, `db-${dbEntry.ref.stamp}.download.enc`);
    await s3.downloadToFile(dbEntry.ref.key, encPath);
    const dbOutPath = path.join(restoreDir, `db-${dbEntry.ref.stamp}.${dbEntry.ref.ext}`);
    try {
      await decryptFileToFile(encPath, dbOutPath, keyHex, { gunzip: true });
    } finally {
      fs.rmSync(encPath, { force: true });
    }
    const plainSize = fs.statSync(dbOutPath).size;

    const adapter = createDatabaseAdapter(config.database);
    if (adapter) {
      const verify = await adapter.verifyDump(dbOutPath);
      if (!verify.ok) {
        throw new Error(t('restore.dbIntegrityFailed', { details: verify.details }));
      }
      console.log(
        `${C.green}✅ ${t('restore.dbIntegrityOk', { details: verify.details, size: formatBytes(plainSize) })}${C.reset}`
      );
      summary.push(`db=${dbEntry.ref.stamp} (${verify.details})`);

      if (apply) {
        const targetUrl = process.env[config.database.urlEnv];
        if (!targetUrl) throw new Error(t('restore.envMissingApply', { env: config.database.urlEnv }));
        const token = config.database.tokenEnv ? process.env[config.database.tokenEnv] : process.env.TURSO_AUTH_TOKEN;
        await adapter.restoreDump(dbOutPath, { targetUrl, authToken: token, confirmHost });
        console.log(`${C.green}🚀 ${t('restore.dbApplied', { driver: config.database.driver })}${C.reset}`);
      }
    }
  }

  if (!skipFiles && config.files.enabled) {
    const siteEntry = pickEntry('site');
    if (!siteEntry) {
      throw new Error(t('restore.noFilesBackup', { tier, dateSuffix: dateFilter ? `, date=${dateFilter}` : '' }));
    }

    console.log(`${C.dim}– ${t('restore.downloadingFiles', { key: siteEntry.ref.key })}${C.reset}`);
    const encPath = path.join(restoreDir, `site-${siteEntry.ref.stamp}.download.enc`);
    await s3.downloadToFile(siteEntry.ref.key, encPath);
    const tarPath = path.join(restoreDir, `site-${siteEntry.ref.stamp}.tar.gz`);
    try {
      await decryptFileToFile(encPath, tarPath, keyHex);
    } finally {
      fs.rmSync(encPath, { force: true });
    }

    const fileCount = verifyTarGz(tarPath);
    const siteDir = path.join(restoreDir, 'site');
    extractTarGz(tarPath, siteDir);
    fs.rmSync(tarPath, { force: true });

    console.log(`${C.green}✅ ${t('restore.filesExtracted', { count: fileCount, dir: siteDir })}${C.reset}`);
    summary.push(`site=${siteEntry.ref.stamp} (${t('restore.summaryFiles', { count: fileCount })})`);
  }

  appendAuditLog(auditLogPath, {
    timestamp: new Date().toISOString(),
    project: config.project,
    tier,
    date: dateFilter ?? null,
    apply,
    restoreDir,
    entries: summary
  });
  console.log(`\n${C.green}✅ ${t(apply ? 'restore.doneApplied' : 'restore.doneSafe')}${C.reset}`);
}
