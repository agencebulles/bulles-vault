/**
 * Point d'entrée CLI `bulles-vault` (`vault`).
 * - Sous-commandes CI : `init`, `backup`, `list`, `restore`, `verify`, `prune`, `delete`
 * - Sans argument : menu interactif navigable aux flèches ↑/↓ + Entrée.
 */
import fs from 'node:fs';
import * as dotenv from 'dotenv';
import { runBackup } from './commands/backup.js';
import { runDeleteInteractive } from './commands/delete.js';
import { runInit } from './commands/init.js';
import { runList } from './commands/list.js';
import { runPrune } from './commands/prune.js';
import { runRestore } from './commands/restore.js';
import { runVerify } from './commands/verify.js';
import { C, selectPrompt } from './ui.js';

// Charge .env.prod en priorité si présent, sinon .env
if (fs.existsSync('.env.prod')) {
  dotenv.config({ path: '.env.prod', override: false });
}
if (fs.existsSync('.env')) {
  dotenv.config({ path: '.env', override: false });
}

function printHelp(): void {
  console.log(`
${C.bold}${C.pink}Bulles Vault${C.reset} — Sauvegardes chiffrées AES-256-GCM multi-DB / multi-S3

${C.bold}Usage :${C.reset}
  vault                      Lance le menu interactif
  vault init                 Initialise vault.config.json + clé AES-256 + workflow CI
  vault backup [options]     Sauvegarde DB + fichiers (--db-only, --files-only, --skip-upload, --dry-run, --ci)
  vault list [options]       Liste les sauvegardes distantes (--kind database|site, --json)
  vault restore [options]    Télécharge, déchiffre, vérifie et extrait (--tier, --date, --apply --confirm-host)
  vault verify [options]     Vérifie l'intégrité des sauvegardes distantes (--tier)
  vault prune [options]      Applique la rotation GFS (--dry-run)
  vault delete               Supprime une archive distante (double confirmation)
`);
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
          await runRestore([]);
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
      }
    } catch (err) {
      console.error(`\n${C.red}❌ Erreur :${C.reset} ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const rest = argv.slice(1);

  if (!cmd) {
    await runInteractiveMenu();
    return;
  }

  if (cmd === '-h' || cmd === '--help' || cmd === 'help') {
    printHelp();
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
    default:
      console.error(`${C.red}Commande inconnue : ${cmd}${C.reset}`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`${C.red}❌ ${err instanceof Error ? err.message : String(err)}${C.reset}`);
  process.exit(1);
});
