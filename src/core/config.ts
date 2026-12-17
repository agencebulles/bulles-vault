/**
 * Lecture et validation du fichier `vault.config.json` par projet.
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export const CONFIG_FILENAME = 'vault.config.json';

export const DEFAULT_EXCLUDES = [
  '.git',
  'node_modules',
  '.svelte-kit',
  'dist',
  'build',
  '.backups',
  '.restore',
  'graft',
  '.env',
  '.env.*',
  '*.db',
  '*.db-wal',
  '*.db-shm',
  '*.sqlite',
  '.DS_Store'
];

export const DatabaseDriverSchema = z.enum(['turso', 'sqlite', 'postgres', 'mysql', 'mongodb', 'none']);
export type DatabaseDriver = z.infer<typeof DatabaseDriverSchema>;

export const VaultConfigSchema = z.object({
  $schema: z.string().optional(),
  project: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Le nom du projet doit être en kebab-case (ex. mon-saas)'),
  database: z
    .object({
      driver: DatabaseDriverSchema,
      urlEnv: z.string().min(1).default('DATABASE_URL'),
      tokenEnv: z.string().min(1).optional()
    })
    .default({ driver: 'none', urlEnv: 'DATABASE_URL' }),
  files: z
    .object({
      enabled: z.boolean().default(true),
      include: z.array(z.string().min(1)).default(['.']),
      exclude: z.array(z.string().min(1)).default(DEFAULT_EXCLUDES)
    })
    .default({ enabled: true, include: ['.'], exclude: DEFAULT_EXCLUDES }),
  storage: z
    .object({
      driver: z.literal('s3').default('s3'),
      endpointEnv: z.string().min(1).default('S3_ENDPOINT'),
      bucketEnv: z.string().min(1).default('S3_BUCKET'),
      accessKeyEnv: z.string().min(1).default('S3_ACCESS_KEY_ID'),
      secretKeyEnv: z.string().min(1).default('S3_SECRET_ACCESS_KEY'),
      region: z.string().min(1).default('auto'),
      prefix: z.string().default('backups/')
    })
    .default({
      driver: 's3',
      endpointEnv: 'S3_ENDPOINT',
      bucketEnv: 'S3_BUCKET',
      accessKeyEnv: 'S3_ACCESS_KEY_ID',
      secretKeyEnv: 'S3_SECRET_ACCESS_KEY',
      region: 'auto',
      prefix: 'backups/'
    }),
  retention: z
    .object({
      daily: z.number().int().min(1).default(7),
      weekly: z.number().int().min(0).default(4),
      monthly: z.number().int().min(0).default(3)
    })
    .default({ daily: 7, weekly: 4, monthly: 3 }),
  encryption: z
    .object({
      keyEnv: z.string().min(1).default('VAULT_ENCRYPTION_KEY')
    })
    .default({ keyEnv: 'VAULT_ENCRYPTION_KEY' })
});

export type VaultConfig = z.infer<typeof VaultConfigSchema>;

/** Charge et valide `vault.config.json` depuis `cwd` (ou un chemin explicite). */
export function loadConfig(configPath?: string): { config: VaultConfig; path: string } {
  const resolved = path.resolve(configPath ?? CONFIG_FILENAME);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Configuration introuvable : ${resolved}. Exécutez "vault init" pour l'initialiser.`);
  }
  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8')) as unknown;
  const parsed = VaultConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  - ${i.path.join('.') || 'racine'}: ${i.message}`).join('\n');
    throw new Error(`Configuration invalide (${resolved}) :\n${details}`);
  }
  return { config: parsed.data, path: resolved };
}

/** Écrit `vault.config.json` proprement formaté. */
export function writeConfig(config: VaultConfig, targetPath?: string): string {
  const resolved = path.resolve(targetPath ?? CONFIG_FILENAME);
  const validated = VaultConfigSchema.parse(config);
  fs.writeFileSync(resolved, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
  return resolved;
}
