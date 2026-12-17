/**
 * Suppression interactive d'une sauvegarde distante avec double confirmation `SUPPRIMER`.
 */
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { loadConfig } from '../../core/config.js';
import { t } from '../../i18n.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { askInput, C, formatBytes, selectPrompt } from '../ui.js';
import { listRemoteBackups } from './list.js';

export async function runDeleteInteractive(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'delete');
  const configPath = getStringFlag(parsed, 'config');
  const dryRun = getBoolFlag(parsed, 'dry-run');
  const { config } = loadConfig(configPath);
  const s3 = createS3AdapterFromEnv(config.storage);
  const entries = await listRemoteBackups(config, s3);

  if (entries.length === 0) {
    console.log(`${C.yellow}${t('delete.none')}${C.reset}`);
    return;
  }

  const targetKey = await selectPrompt(
    t('delete.selectPrompt'),
    entries.map((e) => ({
      label: `[${e.ref.kind}] ${e.ref.tier.padEnd(7)} ${e.ref.stamp}`,
      hint: `${formatBytes(e.size)} · ${e.ref.key}`,
      value: e.ref.key
    }))
  );

  if (!targetKey) return;

  if (dryRun) {
    console.log(`${C.yellow}${t('delete.dryRun', { key: targetKey })}${C.reset}`);
    return;
  }

  console.log(`\n${C.red}${C.bold}⚠️  ${t('delete.confirmTitle', { key: targetKey })}${C.reset}`);
  const confirmation = await askInput(t('delete.confirmPrompt', { word: t('delete.confirmWord') }));
  if (confirmation !== t('delete.confirmWord')) {
    console.log(`${C.yellow}${t('delete.cancelled')}${C.reset}`);
    return;
  }

  await s3.deleteObject(targetKey);
  console.log(`${C.green}✅ ${t('delete.done', { key: targetKey })}${C.reset}`);
}
