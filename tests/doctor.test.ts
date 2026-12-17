import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StorageAdapter, StoredObject } from '../src/adapters/storage/types.js';
import { buildDoctorReport } from '../src/cli/commands/doctor.js';
import { isoStamp } from '../src/core/rotation.js';

const VALID_KEY = 'a'.repeat(64);

function fakeStorage(objects: StoredObject[]): StorageAdapter {
  return {
    async putObject() {},
    async getObject() {
      return Buffer.alloc(0);
    },
    async listObjects() {
      return objects;
    },
    async deleteObject() {},
    async copyObject() {},
    async uploadFile() {},
    async downloadToFile() {}
  };
}

function writeConfig(dir: string, config: Record<string, unknown>): string {
  const p = path.join(dir, 'vault.config.json');
  fs.writeFileSync(p, JSON.stringify(config));
  return p;
}

const baseConfig = {
  project: 'demo-doctor',
  files: { enabled: false },
  storage: { prefix: 'backups/' },
  retention: { daily: 7, weekly: 4, monthly: 3 },
  encryption: { keyEnv: 'VAULT_ENCRYPTION_KEY' }
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('cli/doctor', () => {
  it('retourne ok quand config, clé, S3 et base sont sains', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-doctor-'));
    try {
      const dbFile = path.join(dir, 'local.db');
      fs.writeFileSync(dbFile, '');
      const cfg = writeConfig(dir, {
        ...baseConfig,
        database: { driver: 'sqlite', urlEnv: 'DATABASE_URL' }
      });
      vi.stubEnv('DATABASE_URL', `file:${dbFile}`);
      vi.stubEnv('VAULT_ENCRYPTION_KEY', VALID_KEY);
      vi.stubEnv('S3_ENDPOINT', 'https://example.r2.cloudflarestorage.com');
      vi.stubEnv('S3_BUCKET', 'bucket');
      vi.stubEnv('S3_ACCESS_KEY_ID', 'key');
      vi.stubEnv('S3_SECRET_ACCESS_KEY', 'secret');

      const recentKey = `backups/demo-doctor/database/daily/db-${isoStamp()}.sqlite.gz.enc`;
      const report = await buildDoctorReport(cfg, {
        storage: fakeStorage([{ key: recentKey, size: 10 }])
      });

      expect(report.ok).toBe(true);
      const ids = report.checks.map((c) => c.id);
      expect(ids).toContain('config');
      expect(ids).toContain('encryption');
      expect(ids).toContain('storage');
      expect(ids).toContain('backup:database');
      expect(report.checks.find((c) => c.id === 'backup:database')?.status).toBe('ok');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('échoue si la clé est absente ou invalide', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-doctor-'));
    try {
      const cfg = writeConfig(dir, {
        ...baseConfig,
        database: { driver: 'none' }
      });
      vi.stubEnv('VAULT_ENCRYPTION_KEY', '');
      vi.stubEnv('BACKUP_ENCRYPTION_KEY', '');
      vi.stubEnv('S3_ENDPOINT', 'https://example.r2.cloudflarestorage.com');
      vi.stubEnv('S3_BUCKET', 'bucket');
      vi.stubEnv('S3_ACCESS_KEY_ID', 'key');
      vi.stubEnv('S3_SECRET_ACCESS_KEY', 'secret');

      const report = await buildDoctorReport(cfg, { storage: fakeStorage([]) });
      expect(report.ok).toBe(false);
      expect(report.checks.find((c) => c.id === 'encryption')?.status).toBe('fail');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('signale une sauvegarde trop ancienne (fail) et une absence (fail)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-doctor-'));
    try {
      const dbFile = path.join(dir, 'local.db');
      fs.writeFileSync(dbFile, '');
      const cfg = writeConfig(dir, {
        ...baseConfig,
        database: { driver: 'sqlite', urlEnv: 'DATABASE_URL' }
      });
      vi.stubEnv('DATABASE_URL', `file:${dbFile}`);
      vi.stubEnv('VAULT_ENCRYPTION_KEY', VALID_KEY);
      vi.stubEnv('S3_ENDPOINT', 'https://example.r2.cloudflarestorage.com');
      vi.stubEnv('S3_BUCKET', 'bucket');
      vi.stubEnv('S3_ACCESS_KEY_ID', 'key');
      vi.stubEnv('S3_SECRET_ACCESS_KEY', 'secret');

      const oldStamp = isoStamp(new Date(Date.now() - 10 * 24 * 3600 * 1000));
      const oldKey = `backups/demo-doctor/database/daily/db-${oldStamp}.sqlite.gz.enc`;

      const stale = await buildDoctorReport(cfg, { storage: fakeStorage([{ key: oldKey, size: 10 }]) });
      expect(stale.ok).toBe(false);
      expect(stale.checks.find((c) => c.id === 'backup:database')?.status).toBe('fail');

      const missing = await buildDoctorReport(cfg, { storage: fakeStorage([]) });
      expect(missing.ok).toBe(false);
      expect(missing.checks.find((c) => c.id === 'backup:database')?.details).toContain('No remote database backup');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
