/**
 * Commande `vault init` : assistant de création de `vault.config.json`,
 * génération de clé AES-256 et workflow GitHub Actions optionnel.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  CONFIG_FILENAME,
  type DatabaseDriver,
  DEFAULT_EXCLUDES,
  type VaultConfig,
  writeConfig
} from '../../core/config.js';
import { generateEncryptionKey } from '../../core/crypto.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { askInput, C, selectPrompt } from '../ui.js';

function sanitizeProjectName(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mon-projet'
  );
}

function githubWorkflowTemplate(driver: DatabaseDriver): string {
  const needsToken = driver === 'turso' ? `\n          TURSO_AUTH_TOKEN: \${{ secrets.TURSO_AUTH_TOKEN }}` : '';
  const dbEnv = driver !== 'none' ? `\n          DATABASE_URL: \${{ secrets.DATABASE_URL }}${needsToken}` : '';

  return `name: Bulles Vault Backup

on:
  schedule:
    - cron: '0 3 * * *'
  workflow_dispatch:

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Run encrypted backup
        env:
          S3_ENDPOINT: \${{ secrets.S3_ENDPOINT }}
          S3_BUCKET: \${{ secrets.S3_BUCKET }}
          S3_ACCESS_KEY_ID: \${{ secrets.S3_ACCESS_KEY_ID }}
          S3_SECRET_ACCESS_KEY: \${{ secrets.S3_SECRET_ACCESS_KEY }}
          VAULT_ENCRYPTION_KEY: \${{ secrets.VAULT_ENCRYPTION_KEY }}${dbEnv}
        run: npx -y bulles-vault backup --ci
`;
}

export async function runInit(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'init');
  const nonInteractive = getBoolFlag(parsed, 'yes') || getBoolFlag(parsed, 'ci');
  const defaultProject = sanitizeProjectName(path.basename(process.cwd()));
  const projectArg = getStringFlag(parsed, 'project');
  const driverArg = getStringFlag(parsed, 'driver') as DatabaseDriver | undefined;

  let project = projectArg ? sanitizeProjectName(projectArg) : defaultProject;
  let driver: DatabaseDriver = driverArg ?? 'turso';
  let includeFiles = true;

  if (!nonInteractive) {
    console.log(`\n${C.bold}${C.pink}◆ Initialisation Bulles Vault${C.reset}\n`);
    project = sanitizeProjectName(await askInput('Nom du projet (kebab-case)', project));

    const chosenDriver = await selectPrompt<DatabaseDriver>('Type de base de données', [
      { label: 'Turso (libSQL)', hint: 'distant ou local', value: 'turso' },
      { label: 'SQLite', hint: 'fichier local VACUUM INTO', value: 'sqlite' },
      { label: 'PostgreSQL', hint: 'pg_dump / pg_restore', value: 'postgres' },
      { label: 'MySQL / MariaDB', hint: 'mysqldump', value: 'mysql' },
      { label: 'Aucune', hint: 'fichiers uniquement', value: 'none' }
    ]);
    if (!chosenDriver) {
      console.log(`${C.yellow}Initialisation annulée.${C.reset}`);
      return;
    }
    driver = chosenDriver;

    const filesChoice = await selectPrompt<boolean>('Sauvegarder également les fichiers du projet ?', [
      { label: 'Oui (recommandé)', hint: 'tar.gz chiffré hors .git/node_modules/.env', value: true },
      { label: 'Non', hint: 'base de données uniquement', value: false }
    ]);
    if (filesChoice === null) {
      console.log(`${C.yellow}Initialisation annulée.${C.reset}`);
      return;
    }
    includeFiles = filesChoice;
  }

  const config: VaultConfig = {
    project,
    database: {
      driver,
      urlEnv: driver === 'turso' ? 'TURSO_DATABASE_URL' : 'DATABASE_URL',
      ...(driver === 'turso' ? { tokenEnv: 'TURSO_AUTH_TOKEN' } : {})
    },
    files: {
      enabled: includeFiles,
      include: ['.'],
      exclude: DEFAULT_EXCLUDES
    },
    storage: {
      driver: 's3',
      endpointEnv: 'S3_ENDPOINT',
      bucketEnv: 'S3_BUCKET',
      accessKeyEnv: 'S3_ACCESS_KEY_ID',
      secretKeyEnv: 'S3_SECRET_ACCESS_KEY',
      region: 'auto',
      prefix: 'backups/'
    },
    retention: {
      daily: 7,
      weekly: 4,
      monthly: 3
    },
    encryption: {
      keyEnv: 'VAULT_ENCRYPTION_KEY'
    }
  };

  const configPath = writeConfig(config, CONFIG_FILENAME);
  console.log(`\n${C.green}✅ Configuration créée :${C.reset} ${configPath}`);

  const key = generateEncryptionKey();
  console.log(
    `\n${C.bold}${C.yellow}🔐 Clé de chiffrement AES-256-GCM générée (à conserver dans votre gestionnaire de secrets) :${C.reset}`
  );
  console.log(`   VAULT_ENCRYPTION_KEY=${key}\n`);

  let createWorkflow = getBoolFlag(parsed, 'github-actions');
  if (!nonInteractive && !createWorkflow) {
    const wfChoice = await selectPrompt<boolean>(
      'Générer le workflow GitHub Actions (.github/workflows/vault-backup.yml) ?',
      [
        { label: 'Oui', hint: 'cron quotidien 03:00 UTC', value: true },
        { label: 'Non', value: false }
      ]
    );
    createWorkflow = wfChoice === true;
  }

  if (createWorkflow) {
    const wfDir = path.resolve('.github/workflows');
    fs.mkdirSync(wfDir, { recursive: true });
    const wfPath = path.join(wfDir, 'vault-backup.yml');
    fs.writeFileSync(wfPath, githubWorkflowTemplate(driver), 'utf8');
    console.log(`${C.green}✅ Workflow GitHub Actions créé :${C.reset} ${wfPath}`);
  }
}
