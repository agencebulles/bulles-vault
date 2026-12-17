/**
 * Commande `vault prune` : applique la rotation GFS sur le stockage distant.
 */
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { loadConfig } from '../../core/config.js';
import { type BackupKind, normalizePrefix, planRotation } from '../../core/rotation.js';
import { t } from '../../i18n.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { C } from '../ui.js';

export async function runPrune(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'prune');
  const { config } = loadConfig(getStringFlag(parsed, 'config'));
  const dryRun = getBoolFlag(parsed, 'dry-run');
  const s3 = createS3AdapterFromEnv(config.storage);
  const prefix = `${normalizePrefix(config.storage.prefix)}${config.project}/`;
  const objects = await s3.listObjects(prefix);
  const keys = objects.map((o) => o.key);

  let totalDeleted = 0;
  for (const kind of ['database', 'site'] as BackupKind[]) {
    const deletions = planRotation(keys, config.project, kind, config.retention, config.storage.prefix);

    for (const del of deletions) {
      if (dryRun) {
        console.log(`${C.yellow}${t('prune.dryRunLine', { key: del.key })}${C.reset}`);
      } else {
        await s3.deleteObject(del.key);
        console.log(`${C.dim}🗑️  ${t('prune.deleted', { key: del.key })}${C.reset}`);
      }
      totalDeleted++;
    }
  }

  console.log(`${C.green}✅ ${t(dryRun ? 'prune.doneDry' : 'prune.donePurged', { count: totalDeleted })}${C.reset}`);
}
