import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig, VaultConfigSchema, writeConfig } from '../src/core/config.js';

describe('core/config (vault.config.json)', () => {
  it('valide une configuration minimale et applique les valeurs par défaut', () => {
    const parsed = VaultConfigSchema.parse({
      project: 'mon-saas',
      database: { driver: 'postgres' }
    });
    expect(parsed.storage.driver).toBe('s3');
    expect(parsed.retention).toEqual({ daily: 7, weekly: 4, monthly: 3 });
    expect(parsed.encryption.keyEnv).toBe('VAULT_ENCRYPTION_KEY');
  });

  it('rejette un nom de projet non kebab-case', () => {
    expect(() =>
      VaultConfigSchema.parse({
        project: 'Mon Projet!',
        database: { driver: 'none' }
      })
    ).toThrow();
  });

  it('écrit puis relit un fichier vault.config.json', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-cfg-'));
    const cfgPath = path.join(tmpDir, 'vault.config.json');

    try {
      const config = VaultConfigSchema.parse({
        project: 'agencebulles-website',
        database: { driver: 'turso', urlEnv: 'TURSO_DATABASE_URL', tokenEnv: 'TURSO_AUTH_TOKEN' }
      });
      writeConfig(config, cfgPath);

      const loaded = loadConfig(cfgPath);
      expect(loaded.config.project).toBe('agencebulles-website');
      expect(loaded.config.database.driver).toBe('turso');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
