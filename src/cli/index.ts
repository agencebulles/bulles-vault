/**
 * Point d'entrée CLI `bulles-vault` (`vault`).
 * - Sous-commandes CI : `init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`, `doctor`
 * - Sans argument : menu interactif navigable aux flèches ↑/↓ + Entrée.
 * - Codes de sortie : 0 ok, 1 erreur, 2 usage, 3 échec de vérification.
 */
import fs from 'node:fs';
import * as dotenv from 'dotenv';
import { applyLangFlag, initLocaleFromEnv, t } from '../i18n.js';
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
      return `  ${usage}  ${t(spec.summary)}`;
    })
    .join('\n');

  console.log(`
${C.bold}${C.pink}Bulles Vault${C.reset} ${C.dim}v${VERSION}${C.reset} — ${t('help.tagline')}

${C.bold}${t('help.usageHeader')}${C.reset}
  vault                      ${t('help.menuLine')}
${commands}

${C.bold}${t('help.globalHeader')}${C.reset}
  -h, --help                 ${t('help.helpLine')}
  -v, --version              ${t('help.versionLine')}
  --lang <en|fr>             ${t('help.langLine')}
  vault <command> --help     ${t('help.commandHelpLine')}

${C.bold}${t('help.exitCodes')}${C.reset} ${t('help.exitCodesLine')}
`);
}

function printCommandHelp(command: string): void {
  console.log(`\n${C.bold}${C.pink}vault ${command}${C.reset}\n\n${renderCommandHelp(command)}\n`);
}

async function runInteractiveMenu(): Promise<void> {
  while (true) {
    console.log('');
    const action = await selectPrompt(t('menu.title'), [
      { label: t('menu.backupAll'), hint: t('menu.backupAllHint'), value: 'backup-all' },
      { label: t('menu.backupDb'), hint: '--db-only', value: 'backup-db' },
      { label: t('menu.backupFiles'), hint: '--files-only', value: 'backup-files' },
      { label: t('menu.backupLocal'), hint: '--skip-upload', value: 'backup-local' },
      { label: t('menu.list'), hint: t('menu.listHint'), value: 'list' },
      { label: t('menu.verify'), hint: t('menu.verifyHint'), value: 'verify' },
      { label: t('menu.restore'), hint: t('menu.restoreHint'), value: 'restore' },
      { label: t('menu.prune'), hint: 'vault prune', value: 'prune' },
      { label: t('menu.delete'), hint: t('menu.deleteHint'), value: 'delete' },
      { label: t('menu.init'), hint: 'vault init', value: 'init' },
      { label: t('menu.doctor'), hint: 'vault doctor', value: 'doctor' },
      { label: t('menu.quit'), value: 'quit' }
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
      console.error(
        `\n${C.red}❌ ${t('help.errorPrefix')}${C.reset} ${err instanceof Error ? err.message : String(err)}${hint}`
      );
    }
  }
}

async function main(): Promise<void> {
  initLocaleFromEnv();
  let argv: string[];
  try {
    argv = applyLangFlag(process.argv.slice(2));
  } catch (err) {
    // Message bilingue selon la locale courante (anglais par défaut)
    throw new CliError(err instanceof Error ? err.message : String(err), 2, 'Usage: vault --lang <en|fr>');
  }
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
        throw new UsageError(t('args.unknownCommand', { cmd: target }), 'vault --help');
      }
      printCommandHelp(target);
    } else {
      printHelp();
    }
    return;
  }

  if (!COMMAND_SPECS[cmd]) {
    throw new UsageError(t('args.unknownCommand', { cmd }), 'vault --help');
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
