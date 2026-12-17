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
    throw new Error(`Clé de chiffrement absente : définissez ${config.encryption.keyEnv}`);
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
      throw new Error('Aucune cible à restaurer (--skip-db et --skip-files).');
    }

    const relevant = entries.filter((e) => kinds.includes(e.ref.kind));
    if (relevant.length === 0) {
      throw new Error('Aucune sauvegarde distante trouvée.');
    }

    const tiers = (['daily', 'weekly', 'monthly'] as BackupTier[]).filter((t) =>
      relevant.some((e) => e.ref.tier === t)
    );
    if (!getStringFlag(parsed, 'tier')) {
      if (tiers.length > 1) {
        const chosen = await selectPrompt<BackupTier>(
          'Palier de sauvegarde à restaurer',
          tiers.map((t) => ({
            label: t,
            hint: `${relevant.filter((e) => e.ref.tier === t).length} archive(s)`,
            value: t
          }))
        );
        if (!chosen) {
          console.log(`${C.yellow}Restauration annulée.${C.reset}`);
          return;
        }
        tier = chosen;
      } else {
        tier = tiers[0];
      }
    }
    if (!tiers.includes(tier)) {
      throw new Error(`Aucune sauvegarde pour le palier "${tier}".`);
    }

    const dates = [...new Set(relevant.filter((e) => e.ref.tier === tier).map((e) => e.ref.date))].sort().reverse();
    if (!dateFilter) {
      if (dates.length > 1) {
        const chosenDate = await selectPrompt<string>(
          'Date de la sauvegarde',
          dates.map((d) => {
            const forDate = relevant.filter((e) => e.ref.tier === tier && e.ref.date === d);
            return {
              label: d,
              hint: `${forDate[0]?.ref.stamp ?? d} · ${forDate.length} archive(s)`,
              value: d
            };
          })
        );
        if (!chosenDate) {
          console.log(`${C.yellow}Restauration annulée.${C.reset}`);
          return;
        }
        dateFilter = chosenDate;
      } else {
        dateFilter = dates[0];
      }
    }

    const selected = relevant.filter((e) => e.ref.tier === tier && (!dateFilter || e.ref.date === dateFilter));
    if (selected.length === 0) {
      throw new Error(`Aucune archive trouvée (tier=${tier}, date=${dateFilter ?? '—'}).`);
    }

    console.log(`\n${C.bold}Récapitulatif de restauration [${config.project}]${C.reset}`);
    console.log(`  Palier : ${tier}`);
    console.log(`  Date   : ${dateFilter}`);
    for (const e of selected) {
      console.log(`  ${e.ref.kind.padEnd(8)} ${e.ref.key} ${C.dim}(${formatBytes(e.size)})${C.reset}`);
    }

    const confirm = await selectPrompt<boolean>('Confirmer la restauration en mode sûr ?', [
      {
        label: 'Oui, restaurer',
        hint: apply ? 'extraction sûre puis application à la cible' : 'extraction seule dans .restore/',
        value: true
      },
      { label: 'Annuler', value: false }
    ]);
    if (!confirm) {
      console.log(`${C.yellow}Restauration annulée.${C.reset}`);
      return;
    }

    if (apply) {
      const confirmApply = await selectPrompt<boolean>('Appliquer la restauration à la cible (écriture) ?', [
        {
          label: 'Oui, appliquer',
          hint: confirmHost ? `hôte confirmé : ${confirmHost}` : '--confirm-host requis pour une cible distante',
          value: true
        },
        { label: 'Non, mode sûr uniquement', value: false }
      ]);
      if (confirmApply === null) {
        console.log(`${C.yellow}Restauration annulée.${C.reset}`);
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

  console.log(`\n${C.bold}♻️  Restauration [${config.project}] (palier: ${tier}) → ${restoreDir}${C.reset}`);

  const summary: string[] = [];

  if (!skipDb && config.database.driver !== 'none') {
    const dbEntry = pickEntry('database');
    if (!dbEntry) {
      throw new Error(`Aucune sauvegarde DB trouvée (tier=${tier}${dateFilter ? `, date=${dateFilter}` : ''})`);
    }

    console.log(`${C.dim}– Téléchargement DB : ${dbEntry.ref.key}${C.reset}`);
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
        throw new Error(`Vérification intégrité DB échouée : ${verify.details}`);
      }
      console.log(`${C.green}✅ Intégrité DB :${C.reset} ${verify.details} (${formatBytes(plainSize)})`);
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

    console.log(`${C.green}✅ Fichiers extraits :${C.reset} ${fileCount} entrées → ${siteDir}`);
    summary.push(`site=${siteEntry.ref.stamp} (${fileCount} fichiers)`);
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
  console.log(
    `\n${C.green}✅ Restauration vérifiée terminée (${apply ? 'appliquée' : 'mode sûr — aucune écriture prod'}).${C.reset}`
  );
}
