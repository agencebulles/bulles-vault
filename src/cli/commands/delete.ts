/**
 * Suppression interactive d'une sauvegarde distante avec double confirmation `SUPPRIMER`.
 */
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import { loadConfig } from '../../core/config.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { askInput, C, formatBytes, selectPrompt } from '../ui.js';
import { fetchRemoteBackups } from './list.js';

export async function runDeleteInteractive(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'delete');
  const configPath = getStringFlag(parsed, 'config');
  const dryRun = getBoolFlag(parsed, 'dry-run');
  const { config } = loadConfig(configPath);
  const entries = await fetchRemoteBackups(configPath);

  if (entries.length === 0) {
    console.log(`${C.yellow}Aucune sauvegarde à supprimer.${C.reset}`);
    return;
  }

  const targetKey = await selectPrompt(
    'Sélectionner une archive à supprimer',
    entries.map((e) => ({
      label: `[${e.ref.kind}] ${e.ref.tier.padEnd(7)} ${e.ref.stamp}`,
      hint: `${formatBytes(e.size)} · ${e.ref.key}`,
      value: e.ref.key
    }))
  );

  if (!targetKey) return;

  if (dryRun) {
    console.log(`${C.yellow}[dry-run] Serait supprimé :${C.reset} ${targetKey}`);
    return;
  }

  console.log(`\n${C.red}${C.bold}⚠️  Suppression définitive :${C.reset} ${targetKey}`);
  const confirmation = await askInput('Tapez exactement SUPPRIMER pour confirmer');
  if (confirmation !== 'SUPPRIMER') {
    console.log(`${C.yellow}Suppression annulée.${C.reset}`);
    return;
  }

  const s3 = createS3AdapterFromEnv(config.storage);
  await s3.deleteObject(targetKey);
  console.log(`${C.green}✅ Archive supprimée :${C.reset} ${targetKey}`);
}
