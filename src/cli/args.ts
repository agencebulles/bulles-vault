/**
 * Parser d'arguments strict et spécifications d'aide par sous-commande.
 * - Supporte `--flag`, `--flag valeur` et `--flag=valeur`.
 * - Rejette les options/arguments inconnus (UsageError, exit 2).
 * - `-h`/`--help` est reconnu partout.
 */
import { UsageError } from './errors.js';

export interface OptionSpec {
  /** Nom complet, ex. `--tier`. */
  flag: string;
  /** Placeholder si l'option attend une valeur (ex. `<daily|weekly|monthly>`). */
  value?: string;
  /** Valeurs autorisées (validation stricte). */
  choices?: readonly string[];
  description: string;
}

export interface CommandSpec {
  summary: string;
  usage: string;
  options: OptionSpec[];
}

export type FlagValue = string | boolean;
export type ParsedFlags = Record<string, FlagValue | undefined>;

export interface ParsedArgs {
  flags: ParsedFlags;
  positionals: string[];
}

const TIERS = ['daily', 'weekly', 'monthly'] as const;
const KINDS = ['database', 'site'] as const;

export const COMMAND_SPECS: Record<string, CommandSpec> = {
  init: {
    summary: 'Initialise vault.config.json + clé AES-256 + workflow CI optionnel.',
    usage: 'vault init [options]',
    options: [
      { flag: '--yes', description: 'Mode non interactif (équivaut à --ci)' },
      { flag: '--ci', description: 'Mode non interactif, logs sans couleur' },
      { flag: '--project', value: '<kebab-case>', description: 'Nom du projet' },
      {
        flag: '--driver',
        value: '<driver>',
        choices: ['turso', 'sqlite', 'postgres', 'mysql', 'none'],
        description: 'Driver de base de données'
      },
      { flag: '--github-actions', description: 'Génère .github/workflows/vault-backup.yml' }
    ]
  },
  backup: {
    summary: 'Sauvegarde DB et/ou fichiers, compresse, chiffre (AES-256-GCM) et téléverse vers S3.',
    usage: 'vault backup [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--db-only', description: 'Base de données uniquement' },
      { flag: '--files-only', description: 'Fichiers uniquement' },
      { flag: '--skip-upload', description: 'Archive locale chiffrée sans upload ni rotation' },
      { flag: '--skip-rotation', description: 'Téléverse sans appliquer la rotation GFS' },
      { flag: '--dry-run', description: 'Affiche le plan sans écrire ni téléverser' },
      { flag: '--out-dir', value: '<dossier>', description: 'Dossier local temporaire (défaut .backups)' },
      { flag: '--ci', description: 'Mode CI : logs plats sans couleur' }
    ]
  },
  list: {
    summary: 'Liste les sauvegardes distantes.',
    usage: 'vault list [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--kind', value: '<kind>', choices: KINDS, description: 'Filtrer par type (database|site)' },
      { flag: '--json', description: 'Sortie JSON' }
    ]
  },
  restore: {
    summary: 'Télécharge, déchiffre, vérifie et extrait une sauvegarde dans .restore/<stamp>/ (mode sûr par défaut).',
    usage: 'vault restore [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--tier', value: '<tier>', choices: TIERS, description: 'Palier GFS (défaut daily)' },
      { flag: '--date', value: '<YYYYMMDD>', description: 'Date de la sauvegarde à restaurer' },
      { flag: '--skip-db', description: 'Ne pas restaurer la base de données' },
      { flag: '--skip-files', description: 'Ne pas restaurer les fichiers' },
      { flag: '--apply', description: 'Applique la restauration à la cible' },
      { flag: '--confirm-host', value: '<hôte>', description: 'Hôte confirmé pour --apply distant' },
      { flag: '--out-dir', value: '<dossier>', description: 'Dossier d’extraction (défaut .restore)' },
      { flag: '--audit-log', value: '<chemin>', description: 'Journal JSONL d’audit (défaut <out-dir>/audit.jsonl)' },
      { flag: '--interactive', description: 'Sélection guidée du palier et de la date, puis confirmation' }
    ]
  },
  verify: {
    summary: 'Télécharge, déchiffre et vérifie l’intégrité des sauvegardes distantes (exit 3 si échec).',
    usage: 'vault verify [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--tier', value: '<tier>', choices: TIERS, description: 'Palier GFS (défaut daily)' }
    ]
  },
  prune: {
    summary: 'Applique la rotation GFS sur le stockage distant.',
    usage: 'vault prune [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--dry-run', description: 'Affiche ce qui serait supprimé sans supprimer' }
    ]
  },
  delete: {
    summary: 'Supprime une archive distante (double confirmation).',
    usage: 'vault delete [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--dry-run', description: 'Affiche la cible sans supprimer' }
    ]
  },
  doctor: {
    summary: 'Diagnostique la configuration, la clé, l’accès S3/DB et l’ancienneté des sauvegardes.',
    usage: 'vault doctor [options]',
    options: [
      { flag: '--config', value: '<chemin>', description: 'Chemin de vault.config.json' },
      { flag: '--json', description: 'Sortie JSON' }
    ]
  }
};

/** Parse et valide les arguments d'une sous-commande. */
export function parseArgs(argv: string[], spec: CommandSpec, command: string): ParsedArgs {
  const flags: ParsedFlags = {};
  const positionals: string[] = [];
  const byFlag = new Map(spec.options.map((o) => [o.flag, o]));

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];

    if (token === '-h' || token === '--help') {
      flags.help = true;
      continue;
    }

    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      const name = eq >= 0 ? token.slice(0, eq) : token;
      const inlineValue = eq >= 0 ? token.slice(eq + 1) : undefined;
      const opt = byFlag.get(name);
      if (!opt) {
        throw new UsageError(`Option inconnue pour "${command}" : ${name}`, `vault ${command} --help`);
      }

      const key = name.slice(2);
      if (opt.value) {
        let value = inlineValue;
        if (value === undefined) {
          const next = argv[i + 1];
          if (next === undefined || next.startsWith('--')) {
            throw new UsageError(`Valeur manquante pour ${name}`, `vault ${command} --help`);
          }
          value = next;
          i++;
        }
        if (opt.choices && !opt.choices.includes(value)) {
          throw new UsageError(
            `Valeur invalide pour ${name} : "${value}" (attendu : ${opt.choices.join('|')})`,
            `vault ${command} --help`
          );
        }
        flags[key] = value;
      } else {
        if (inlineValue !== undefined) {
          throw new UsageError(`L'option ${name} n'accepte pas de valeur`, `vault ${command} --help`);
        }
        flags[key] = true;
      }
      continue;
    }

    if (token.startsWith('-') && token !== '-') {
      throw new UsageError(`Option inconnue pour "${command}" : ${token}`, `vault ${command} --help`);
    }

    positionals.push(token);
  }

  return { flags, positionals };
}

/** Parse en rejetant tout argument positionnel (aucune commande n'en accepte). */
export function parseCommandArgs(argv: string[], command: string): ParsedArgs {
  const spec = COMMAND_SPECS[command];
  if (!spec) {
    throw new UsageError(`Commande inconnue : ${command}`, 'vault --help');
  }
  const parsed = parseArgs(argv, spec, command);
  if (parsed.positionals.length > 0) {
    throw new UsageError(`Argument inattendu : ${parsed.positionals[0]}`, `vault ${command} --help`);
  }
  return parsed;
}

export function getBoolFlag(parsed: ParsedArgs, name: string): boolean {
  return parsed.flags[name] === true;
}

export function getStringFlag(parsed: ParsedArgs, name: string): string | undefined {
  const value = parsed.flags[name];
  return typeof value === 'string' ? value : undefined;
}

/** Rend l'aide d'une sous-commande. */
export function renderCommandHelp(command: string): string {
  const spec = COMMAND_SPECS[command];
  const lines: string[] = [`Usage : ${spec.usage}`, '', spec.summary, '', 'Options :'];
  const width = Math.max(
    ...spec.options.map((o) => `${o.flag}${o.value ? ` ${o.value}` : ''}`.length),
    '-h, --help'.length
  );
  for (const opt of spec.options) {
    const label = `${opt.flag}${opt.value ? ` ${opt.value}` : ''}`.padEnd(width);
    lines.push(`  ${label}  ${opt.description}`);
  }
  lines.push(`  ${'-h, --help'.padEnd(width)}  Affiche cette aide`);
  return lines.join('\n');
}
