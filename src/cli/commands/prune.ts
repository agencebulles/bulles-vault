/**
 * Commande `vault prune` : applique la rotation GFS sur le stockage distant.
 */
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { loadConfig } from '../../core/config.js';
import { normalizePrefix, planRotation, type BackupKind } from '../../core/rotation.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { C } from '../ui.js';

export async function runPrune(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'prune');
  const { config } = loadConfig(getStringFlag(parsed, 'config'));
  const dryRun = getBoolFlag(parsed, 'dry-run');
  const s3 = createS3AdapterFromEnv(config.storage);

  let totalDeleted = 0;
  for (const kind of ['database', 'site'] as BackupKind[]) {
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
      if (dryRun) {
        console.log(`${C.yellow}[dry-run] À supprimer :${C.reset} ${del.key}`);
      } else {
        await s3.deleteObject(del.key);
        console.log(`${C.dim}🗑️  Supprimé : ${del.key}${C.reset}`);
      }
      totalDeleted++;
    }
  }

  console.log(
    `${C.green}✅ Rotation GFS terminée :${C.reset} ${totalDeleted} archive(s) ${dryRun ? 'à purger' : 'purgée(s)'}.`
  );
}
