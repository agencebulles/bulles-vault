import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StorageAdapter, StoredObject } from '../src/adapters/storage/types.js';
import { applyRotation, planUploadTargets, uploadToTiers } from '../src/cli/commands/backup.js';
import { VaultConfigSchema } from '../src/core/config.js';

const config = VaultConfigSchema.parse({
  project: 'demo-backup',
  database: { driver: 'none' },
  files: { enabled: false },
  storage: { prefix: 'backups/' },
  retention: { daily: 2, weekly: 4, monthly: 3 }
});

function fakeStorage(objects: StoredObject[] = []) {
  const calls = { put: [] as string[], copy: [] as Array<[string, string]>, deleted: [] as string[], list: 0 };
  const storage: StorageAdapter = {
    async putObject(key) {
      calls.put.push(key);
    },
    async getObject() {
      return Buffer.alloc(0);
    },
    async listObjects() {
      calls.list++;
      return objects;
    },
    async deleteObject(key) {
      calls.deleted.push(key);
    },
    async copyObject(src, dest) {
      calls.copy.push([src, dest]);
    },
    async uploadFile(key) {
      calls.put.push(key);
    },
    async downloadToFile() {}
  };
  return { storage, calls };
}

describe('cli/backup (upload unique + copies serveur-side + rotation)', () => {
  it('planifie un PUT daily et des copies weekly/monthly le 1er dimanche', () => {
    const now = new Date('2026-12-06T03:00:00Z');
    const plan = planUploadTargets(now, '20261206-0300', config, 'database', 'sqlite');
    expect(plan.primary).toBe('backups/demo-backup/database/daily/db-20261206-0300.sqlite.gz.enc');
    expect(plan.copies).toEqual([
      'backups/demo-backup/database/weekly/db-20261206-0300.sqlite.gz.enc',
      'backups/demo-backup/database/monthly/db-20261206-0300.sqlite.gz.enc'
    ]);
  });

  it('un seul PUT puis copyObject pour chaque palier supérieur', async () => {
    const { storage, calls } = fakeStorage();
    const now = new Date('2026-12-06T03:00:00Z');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-backup-'));
    const payloadPath = path.join(tmpDir, 'payload.enc');
    fs.writeFileSync(payloadPath, 'payload');
    try {
      await uploadToTiers(storage, config, 'database', payloadPath, now, '20261206-0300', 'sqlite');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    expect(calls.put).toHaveLength(1);
    expect(calls.copy).toHaveLength(2);
    expect(calls.copy[0][0]).toBe(calls.put[0]);
    expect(calls.copy.map(([, dest]) => dest)).toEqual([
      'backups/demo-backup/database/weekly/db-20261206-0300.sqlite.gz.enc',
      'backups/demo-backup/database/monthly/db-20261206-0300.sqlite.gz.enc'
    ]);
  });

  it('rotation : un seul listing pour les deux kinds et suppression des plus anciens', async () => {
    const objects: StoredObject[] = [
      { key: 'backups/demo-backup/database/daily/db-20261201-0300.sqlite.gz.enc', size: 1 },
      { key: 'backups/demo-backup/database/daily/db-20261202-0300.sqlite.gz.enc', size: 1 },
      { key: 'backups/demo-backup/database/daily/db-20261203-0300.sqlite.gz.enc', size: 1 },
      { key: 'backups/demo-backup/site/daily/site-20261201-0300.tar.gz.enc', size: 1 }
    ];
    const { storage, calls } = fakeStorage(objects);
    await applyRotation(storage, config, ['database', 'site'], false);

    expect(calls.list).toBe(1);
    expect(calls.deleted).toEqual(['backups/demo-backup/database/daily/db-20261201-0300.sqlite.gz.enc']);
  });

  it('skipRotation n’appelle ni listing ni suppression', async () => {
    const { storage, calls } = fakeStorage();
    await applyRotation(storage, config, ['database'], true);
    expect(calls.list).toBe(0);
    expect(calls.deleted).toHaveLength(0);
  });
});
