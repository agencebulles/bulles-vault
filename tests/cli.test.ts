import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import pkg from '../package.json';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TSX_BIN = path.join(ROOT, 'node_modules', '.bin', 'tsx');
const CLI = path.join(ROOT, 'src', 'cli', 'index.ts');

function runCli(args: string[], cwd = ROOT, env: NodeJS.ProcessEnv = {}) {
  return spawnSync(TSX_BIN, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', ...env }
  });
}

function tempProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-cli-'));
  fs.writeFileSync(
    path.join(dir, 'vault.config.json'),
    JSON.stringify({
      project: 'demo-cli',
      database: { driver: 'sqlite', urlEnv: 'DATABASE_URL' },
      files: { enabled: false },
      storage: { prefix: 'backups/' },
      retention: { daily: 7, weekly: 4, monthly: 3 },
      encryption: { keyEnv: 'VAULT_ENCRYPTION_KEY' }
    })
  );
  return dir;
}

describe('cli (intégration processus)', () => {
  it('affiche la version avec -v/--version', () => {
    const res = runCli(['--version']);
    expect(res.status).toBe(0);
    expect(res.stdout.trim()).toBe(pkg.version);
  });

  it('affiche l’aide globale', () => {
    const res = runCli(['--help']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('Usage:');
    expect(res.stdout).toContain('vault backup');
  });

  it('bascule en français avec --lang fr ou VAULT_LANG=fr', () => {
    const viaFlag = runCli(['--lang', 'fr', '--help']);
    expect(viaFlag.status).toBe(0);
    expect(viaFlag.stdout).toContain('Usage :');
    expect(viaFlag.stdout).toContain('Lance le menu interactif');

    const viaEnv = runCli(['nope'], ROOT, { VAULT_LANG: 'fr' });
    expect(viaEnv.status).toBe(2);
    expect(viaEnv.stderr).toContain('Commande inconnue');

    const invalid = runCli(['--lang', 'de', '--help']);
    expect(invalid.status).toBe(2);
    expect(invalid.stderr).toContain('Invalid language');
  });

  it('affiche l’aide d’une sous-commande sans l’exécuter', () => {
    const res = runCli(['restore', '--help']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('Usage: vault restore [options]');
    expect(res.stderr).not.toContain('Configuration introuvable');
  });

  it('retourne exit 2 sur commande ou option inconnue', () => {
    const unknownCmd = runCli(['nope']);
    expect(unknownCmd.status).toBe(2);
    expect(unknownCmd.stderr).toContain('Unknown command');

    const unknownFlag = runCli(['list', '--nope']);
    expect(unknownFlag.status).toBe(2);
    expect(unknownFlag.stderr).toContain('Unknown option');
  });

  it('--dry-run affiche le plan sans créer de dossier .backups', () => {
    const dir = tempProject();
    try {
      const env = { ...process.env };
      delete env.S3_ENDPOINT;
      delete env.S3_BUCKET;
      delete env.S3_ACCESS_KEY_ID;
      delete env.S3_SECRET_ACCESS_KEY;
      delete env.VAULT_ENCRYPTION_KEY;
      const res = runCli(['backup', '--dry-run'], dir, env);
      expect(res.status).toBe(0);
      expect(res.stdout).toContain('Backup plan (dry-run) [demo-cli]');
      expect(res.stdout).toContain('backups/demo-cli/database/daily/');
      expect(fs.existsSync(path.join(dir, '.backups'))).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('init --yes accepte --flag=valeur et valide les choix', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-init-'));
    try {
      const bad = runCli(['init', '--yes', '--driver=nope'], dir);
      expect(bad.status).toBe(2);
      expect(bad.stderr).toContain('Invalid value');

      const ok = runCli(['init', '--yes', '--driver=none', '--project=demo-init'], dir);
      expect(ok.status).toBe(0);
      const config = JSON.parse(fs.readFileSync(path.join(dir, 'vault.config.json'), 'utf8'));
      expect(config.project).toBe('demo-init');
      expect(config.database.driver).toBe('none');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
