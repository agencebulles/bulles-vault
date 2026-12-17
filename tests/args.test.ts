import { describe, expect, it } from 'vitest';
import {
  COMMAND_SPECS,
  getBoolFlag,
  getStringFlag,
  parseArgs,
  parseCommandArgs,
  renderCommandHelp
} from '../src/cli/args.js';
import { UsageError } from '../src/cli/errors.js';
import { setLocale } from '../src/i18n.js';

describe('cli/args (parser strict)', () => {
  it('accepte --flag valeur et --flag=valeur', () => {
    const parsed = parseArgs(['--kind', 'site', '--config=./vault.json', '--json'], COMMAND_SPECS.list, 'list');
    expect(getStringFlag(parsed, 'kind')).toBe('site');
    expect(getStringFlag(parsed, 'config')).toBe('./vault.json');
    expect(getBoolFlag(parsed, 'json')).toBe(true);

    const restoreParsed = parseCommandArgs(['--tier=weekly', '--apply'], 'restore');
    expect(getStringFlag(restoreParsed, 'tier')).toBe('weekly');
    expect(getBoolFlag(restoreParsed, 'apply')).toBe(true);
  });

  it('reconnaît -h / --help', () => {
    const parsed = parseCommandArgs(['--help'], 'backup');
    expect(getBoolFlag(parsed, 'help')).toBe(true);
  });

  it('rejette une option inconnue (UsageError)', () => {
    expect(() => parseCommandArgs(['--tierr', 'daily'], 'verify')).toThrow(UsageError);
  });

  it('rejette une valeur manquante ou invalide', () => {
    expect(() => parseCommandArgs(['--tier'], 'verify')).toThrow(/Missing value/);
    expect(() => parseCommandArgs(['--tier', 'hourly'], 'verify')).toThrow(/Invalid value/);
  });

  it('rejette une valeur sur un flag booléen et les arguments positionnels', () => {
    expect(() => parseCommandArgs(['--json=1'], 'list')).toThrow(/does not accept a value/);
    expect(() => parseCommandArgs(['extra'], 'list')).toThrow(/Unexpected argument/);
  });

  it('rend une aide lisible par commande', () => {
    const help = renderCommandHelp('backup');
    expect(help).toContain('Usage: vault backup [options]');
    expect(help).toContain('--dry-run');
    expect(help).toContain('-h, --help');
  });

  it('sert le catalogue français avec --lang fr / setLocale', () => {
    setLocale('fr');
    try {
      expect(() => parseCommandArgs(['--tier'], 'verify')).toThrow(/Valeur manquante/);
      expect(renderCommandHelp('backup')).toContain('Usage : vault backup [options]');
    } finally {
      setLocale('en');
    }
  });

  it('expose --interactive sur restore et la commande doctor', () => {
    const restore = parseCommandArgs(['--interactive'], 'restore');
    expect(getBoolFlag(restore, 'interactive')).toBe(true);
    expect(COMMAND_SPECS.doctor).toBeDefined();
    expect(renderCommandHelp('doctor')).toContain('--json');
  });
});
