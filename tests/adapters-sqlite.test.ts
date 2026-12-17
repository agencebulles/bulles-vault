import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { describe, expect, it } from 'vitest';
import { SqliteAdapter } from '../src/adapters/db/sqlite.js';

describe('adapters/db/sqlite (intégration locale)', () => {
  it('exporte via VACUUM INTO, vérifie PRAGMA integrity_check et restaure', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-sqlite-'));
    const srcDb = path.join(tmpDir, 'source.db');
    const dumpDb = path.join(tmpDir, 'dump.sqlite');
    const restoredDb = path.join(tmpDir, 'restored.db');

    try {
      const client = createClient({ url: `file:${srcDb}` });
      await client.execute('CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
      await client.execute({ sql: 'INSERT INTO items (name) VALUES (?)', args: ['alpha'] });
      await client.execute({ sql: 'INSERT INTO items (name) VALUES (?)', args: ['beta'] });
      client.close();

      const adapter = new SqliteAdapter(`file:${srcDb}`);
      const dump = await adapter.exportDump(dumpDb);
      expect(dump.tables).toBe(1);
      expect(dump.rows).toBe(2);

      const verify = await adapter.verifyDump(dumpDb);
      expect(verify.ok).toBe(true);
      expect(verify.rows).toBe(2);

      await adapter.restoreDump(dumpDb, { targetUrl: `file:${restoredDb}` });
      const checkClient = createClient({ url: `file:${restoredDb}` });
      const res = await checkClient.execute('SELECT name FROM items ORDER BY id');
      checkClient.close();
      expect(res.rows.map((r) => r.name)).toEqual(['alpha', 'beta']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
