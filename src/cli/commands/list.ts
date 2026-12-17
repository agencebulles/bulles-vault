/**
 * Commande `vault list` : inventaire des sauvegardes distantes sur S3/R2.
 */
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import type { StoredObject } from '../../adapters/storage/types.js';
import { loadConfig, type VaultConfig } from '../../core/config.js';
import type { StorageAdapter } from '../../adapters/storage/types.js';
import { normalizePrefix, parseBackupObjectKey, type BackupKind, type BackupRef } from '../../core/rotation.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { C, formatBytes } from '../ui.js';

export interface RemoteBackupEntry {
  ref: BackupRef;
  size: number;
  lastModified?: Date;
}

/** Liste les sauvegardes distantes avec un client S3 et une config déjà chargés (un seul LIST). */
export async function listRemoteBackups(
  config: VaultConfig,
  s3: StorageAdapter,
  kindFilter?: BackupKind
): Promise<RemoteBackupEntry[]> {
  const prefix = `${normalizePrefix(config.storage.prefix)}${config.project}/`;
  const objects: StoredObject[] = await s3.listObjects(prefix);

  const entries: RemoteBackupEntry[] = [];
  for (const obj of objects) {
    const ref = parseBackupObjectKey(obj.key, config.project, kindFilter, config.storage.prefix);
    if (ref) {
      entries.push({ ref, size: obj.size, lastModified: obj.lastModified });
    }
  }

  return entries.sort((a, b) => (a.ref.stamp < b.ref.stamp ? 1 : a.ref.stamp > b.ref.stamp ? -1 : 0));
}

export async function fetchRemoteBackups(
  configPath?: string,
  kindFilter?: BackupKind
): Promise<RemoteBackupEntry[]> {
  const { config } = loadConfig(configPath);
  const s3 = createS3AdapterFromEnv(config.storage);
  return listRemoteBackups(config, s3, kindFilter);
}

export async function runList(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'list');
  const kindArg = getStringFlag(parsed, 'kind') as BackupKind | undefined;
  const jsonMode = getBoolFlag(parsed, 'json');
  const entries = await fetchRemoteBackups(getStringFlag(parsed, 'config'), kindArg);

  if (jsonMode) {
    console.log(
      JSON.stringify(
        entries.map((e) => ({
          key: e.ref.key,
          kind: e.ref.kind,
          tier: e.ref.tier,
          stamp: e.ref.stamp,
          size: e.size,
          lastModified: e.lastModified?.toISOString()
        })),
        null,
        2
      )
    );
    return;
  }

  if (entries.length === 0) {
    console.log(`${C.yellow}Aucune sauvegarde trouvée sur le stockage distant.${C.reset}`);
    return;
  }

  console.log(`\n${C.bold}📚 Sauvegardes distantes (${entries.length})${C.reset}\n`);
  for (const { ref, size } of entries) {
    const kindBadge = ref.kind === 'database' ? `${C.cyan}DB  ${C.reset}` : `${C.pink}SITE${C.reset}`;
    const tierBadge = ref.tier.padEnd(7);
    console.log(`  ${kindBadge}  ${C.bold}${tierBadge}${C.reset}  ${ref.stamp}  ${C.dim}${formatBytes(size).padStart(9)}  ${ref.key}${C.reset}`);
  }
}
