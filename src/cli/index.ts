/**
 * Point d'entrée CLI `bulles-vault` (`vault`).
 * - Sous-commandes CI : `init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`, `doctor`
 * - Sans argument : menu interactif navigable aux flèches ↑/↓ + Entrée.
 * - Codes de sortie : 0 ok, 1 erreur, 2 usage, 3 échec de vérification.
 */
import fs from 'node:fs';
import * as dotenv from 'dotenv';
import { COMMAND_SPECS, renderCommandHelp } from './args.js';
import { runBackup } from './commands/backup.js';
import { runDeleteInteractive } from './commands/delete.js';
import { runDoctor } from './commands/doctor.js';
import { runInit } from './commands/init.js';
import { runList } from './commands/list.js';
import { runPrune } from './commands/prune.js';
import { runRestore } from './commands/restore.js';
import { runVerify } from './commands/verify.js';
import { CliError, UsageError } from './errors.js';
import { applyColorPolicy, C, disableColors, selectPrompt } from './ui.js';
import { VERSION } from './version.js';

// Charge .env.prod en priorité si présent, sinon .env
if (fs.existsSync('.env.prod')) {
  dotenv.config({ path: '.env.prod', override: false });
}
if (fs.existsSync('.env')) {
  dotenv.config({ path: '.env', override: false });
}

function printHelp(): void {
  const commands = Object.entries(COMMAND_SPECS)
    .map(([name, spec]) => {
      const usage = `vault ${name}`.padEnd(12);
      return `  ${usage}  ${spec.summary}`;
    })
    .join('\n');

  console.log(`
${C.bold}${C.pink}Bulles Vault${C.reset} ${C.dim}v${VERSION}${C.reset} — Sauvegardes chiffrées AES-256-GCM multi-DB / multi-S3

${C.bold}Usage :${C.reset}
  vault                      Lance le menu interactif
${commands}

${C.bold}Global :${C.reset}
  -h, --help                 Affiche cette aide
  -v, --version              Affiche la version
  vault <commande> --help    Aide détaillée d'une commande

${C.bold}Codes de sortie :${C.reset} 0 ok · 1 erreur · 2 usage · 3 échec de vérification
`);
}

function printCommandHelp(command: string): void {
  console.log(`\n${C.bold}${C.pink}vault ${command}${C.reset}\n\n${renderCommandHelp(command)}\n`);
}

async function runInteractiveMenu(): Promise<void> {
  while (true) {
    console.log('');
    const action = await selectPrompt('Bulles Vault — Menu principal', [
      { label: 'Sauvegarde complète (DB + Fichiers)', hint: 'compression + AES-256-GCM + S3/R2', value: 'backup-all' },
      { label: 'Sauvegarde Base de données seule', hint: '--db-only', value: 'backup-db' },
      { label: 'Sauvegarde Fichiers seuls', hint: '--files-only', value: 'backup-files' },
      { label: 'Simulation locale sans upload', hint: '--skip-upload', value: 'backup-local' },
      { label: 'Lister les sauvegardes distantes', hint: 'palier, date, taille', value: 'list' },
      { label: 'Vérifier intégrité distante', hint: 'déchiffrement + integrity_check', value: 'verify' },
      { label: 'Restaurer une sauvegarde', hint: 'extraction sûre dans .restore/', value: 'restore' },
      { label: 'Purger selon rotation GFS', hint: 'vault prune', value: 'prune' },
      { label: 'Supprimer une sauvegarde', hint: 'double confirmation SUPPRIMER', value: 'delete' },
      { label: 'Initialiser un projet', hint: 'vault init', value: 'init' },
      { label: 'Diagnostic (config, S3, DB, sauvegardes)', hint: 'vault doctor', value: 'doctor' },
      { label: 'Quitter', value: 'quit' }
    ]);

    if (!action || action === 'quit') break;

    try {
      switch (action) {
        case 'backup-all':
          await runBackup([]);
          break;
        case 'backup-db':
          await runBackup(['--db-only']);
          break;
        case 'backup-files':
          await runBackup(['--files-only']);
          break;
        case 'backup-local':
          await runBackup(['--skip-upload']);
          break;
        case 'list':
          await runList([]);
          break;
        case 'verify':
          await runVerify([]);
          break;
        case 'restore':
          await runRestore(['--interactive']);
          break;
        case 'prune':
          await runPrune([]);
          break;
        case 'delete':
          await runDeleteInteractive([]);
          break;
        case 'init':
          await runInit([]);
          break;
        case 'doctor':
          await runDoctor([]);
          break;
      }
    } catch (err) {
      const hint = err instanceof CliError && err.hint ? ` ${C.dim}(${err.hint})${C.reset}` : '';
      console.error(`\n${C.red}❌ Erreur :${C.reset} ${err instanceof Error ? err.message : String(err)}${hint}`);
    }
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  applyColorPolicy();
  if (argv.includes('--ci') || argv.includes('--no-color')) {
    disableColors();
  }

  const cmd = argv[0];
  const rest = argv.slice(1);

  if (!cmd) {
    await runInteractiveMenu();
    return;
  }

  if (cmd === '-v' || cmd === '--version' || cmd === 'version') {
    console.log(VERSION);
    return;
  }

  if (cmd === '-h' || cmd === '--help') {
    printHelp();
    return;
  }

  if (cmd === 'help') {
    const target = rest[0];
    if (target) {
      if (!COMMAND_SPECS[target]) {
        throw new UsageError(`Commande inconnue : ${target}`, 'vault --help');
      }
      printCommandHelp(target);
    } else {
      printHelp();
    }
    return;
  }

  if (!COMMAND_SPECS[cmd]) {
    throw new UsageError(`Commande inconnue : ${cmd}`, 'vault --help');
  }

  if (rest.some((token) => token === '-h' || token === '--help')) {
    printCommandHelp(cmd);
    return;
  }

  switch (cmd) {
    case 'init':
      await runInit(rest);
      break;
    case 'backup':
      await runBackup(rest);
      break;
    case 'list':
      await runList(rest);
      break;
    case 'restore':
      await runRestore(rest);
      break;
    case 'verify':
      await runVerify(rest);
      break;
    case 'prune':
      await runPrune(rest);
      break;
    case 'delete':
      await runDeleteInteractive(rest);
      break;
    case 'doctor':
      await runDoctor(rest);
      break;
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  const hint = err instanceof CliError && err.hint ? `\n${C.dim}${err.hint}${C.reset}` : '';
  console.error(`${C.red}❌ ${message}${C.reset}${hint}`);
  process.exit(err instanceof CliError ? err.exitCode : 1);
});
