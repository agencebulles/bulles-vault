/**
 * Parser d'arguments strict et spécifications d'aide par sous-commande.
 * - Supporte `--flag`, `--flag valeur` et `--flag=valeur`.
 * - Rejette les options/arguments inconnus (UsageError, exit 2).
 * - `-h`/`--help` est reconnu partout.
 */
import { type MessageKey, t } from '../i18n.js';
import { UsageError } from './errors.js';

export interface OptionSpec {
  /** Nom complet, ex. `--tier`. */
  flag: string;
  /** Placeholder si l'option attend une valeur (ex. `<daily|weekly|monthly>`). */
  value?: string;
  /** Valeurs autorisées (validation stricte). */
  choices?: readonly string[];
  /** Clé du catalogue i18n. */
  description: MessageKey;
}

export interface CommandSpec {
  summary: MessageKey;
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
    summary: 'spec.init.summary',
    usage: 'vault init [options]',
    options: [
      { flag: '--yes', description: 'spec.init.yes' },
      { flag: '--ci', description: 'spec.opt.ci' },
      { flag: '--project', value: '<kebab-case>', description: 'spec.init.project' },
      {
        flag: '--driver',
        value: '<driver>',
        choices: ['turso', 'sqlite', 'postgres', 'mysql', 'none'],
        description: 'spec.init.driver'
      },
      { flag: '--github-actions', description: 'spec.init.githubActions' }
    ]
  },
  backup: {
    summary: 'spec.backup.summary',
    usage: 'vault backup [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--db-only', description: 'spec.backup.dbOnly' },
      { flag: '--files-only', description: 'spec.backup.filesOnly' },
      { flag: '--skip-upload', description: 'spec.backup.skipUpload' },
      { flag: '--skip-rotation', description: 'spec.backup.skipRotation' },
      { flag: '--dry-run', description: 'spec.backup.dryRun' },
      { flag: '--out-dir', value: '<dir>', description: 'spec.backup.outDir' },
      { flag: '--ci', description: 'spec.opt.ci' }
    ]
  },
  list: {
    summary: 'spec.list.summary',
    usage: 'vault list [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--kind', value: '<kind>', choices: KINDS, description: 'spec.list.kind' },
      { flag: '--json', description: 'spec.opt.json' }
    ]
  },
  restore: {
    summary: 'spec.restore.summary',
    usage: 'vault restore [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--tier', value: '<tier>', choices: TIERS, description: 'spec.opt.tier' },
      { flag: '--date', value: '<YYYYMMDD>', description: 'spec.restore.date' },
      { flag: '--skip-db', description: 'spec.restore.skipDb' },
      { flag: '--skip-files', description: 'spec.restore.skipFiles' },
      { flag: '--apply', description: 'spec.restore.apply' },
      { flag: '--confirm-host', value: '<host>', description: 'spec.restore.confirmHost' },
      { flag: '--out-dir', value: '<dir>', description: 'spec.restore.outDir' },
      { flag: '--audit-log', value: '<path>', description: 'spec.restore.auditLog' },
      { flag: '--interactive', description: 'spec.restore.interactive' }
    ]
  },
  verify: {
    summary: 'spec.verify.summary',
    usage: 'vault verify [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--tier', value: '<tier>', choices: TIERS, description: 'spec.opt.tier' }
    ]
  },
  prune: {
    summary: 'spec.prune.summary',
    usage: 'vault prune [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--dry-run', description: 'spec.opt.dryRun' }
    ]
  },
  delete: {
    summary: 'spec.delete.summary',
    usage: 'vault delete [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--dry-run', description: 'spec.opt.dryRun' }
    ]
  },
  doctor: {
    summary: 'spec.doctor.summary',
    usage: 'vault doctor [options]',
    options: [
      { flag: '--config', value: '<path>', description: 'spec.opt.config' },
      { flag: '--json', description: 'spec.opt.json' }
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
        throw new UsageError(t('args.unknownOption', { command, name }), `vault ${command} --help`);
      }

      const key = name.slice(2);
      if (opt.value) {
        let value = inlineValue;
        if (value === undefined) {
          const next = argv[i + 1];
          if (next === undefined || next.startsWith('--')) {
            throw new UsageError(t('args.missingValue', { name }), `vault ${command} --help`);
          }
          value = next;
          i++;
        }
        if (opt.choices && !opt.choices.includes(value)) {
          throw new UsageError(
            t('args.invalidValue', { name, value, choices: opt.choices.join('|') }),
            `vault ${command} --help`
          );
        }
        flags[key] = value;
      } else {
        if (inlineValue !== undefined) {
          throw new UsageError(t('args.boolNoValue', { name }), `vault ${command} --help`);
        }
        flags[key] = true;
      }
      continue;
    }

    if (token.startsWith('-') && token !== '-') {
      throw new UsageError(t('args.unknownOption', { command, name: token }), `vault ${command} --help`);
    }

    positionals.push(token);
  }

  return { flags, positionals };
}

/** Parse en rejetant tout argument positionnel (aucune commande n'en accepte). */
export function parseCommandArgs(argv: string[], command: string): ParsedArgs {
  const spec = COMMAND_SPECS[command];
  if (!spec) {
    throw new UsageError(t('args.unknownCommand', { cmd: command }), 'vault --help');
  }
  const parsed = parseArgs(argv, spec, command);
  if (parsed.positionals.length > 0) {
    throw new UsageError(t('args.unexpectedArg', { arg: parsed.positionals[0] }), `vault ${command} --help`);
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
  const lines: string[] = [t('args.usage', { usage: spec.usage }), '', t(spec.summary), '', t('args.options')];
  const width = Math.max(
    ...spec.options.map((o) => `${o.flag}${o.value ? ` ${o.value}` : ''}`.length),
    '-h, --help'.length
  );
  for (const opt of spec.options) {
    const label = `${opt.flag}${opt.value ? ` ${opt.value}` : ''}`.padEnd(width);
    lines.push(`  ${label}  ${t(opt.description)}`);
  }
  lines.push(`  ${'-h, --help'.padEnd(width)}  ${t('args.showHelp')}`);
  return lines.join('\n');
}
