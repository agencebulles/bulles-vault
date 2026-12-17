/**
 * Adaptateur SQLite local via `@libsql/client` (zéro dépendance native C++).
 * Export à chaud via `VACUUM INTO`, vérification via `PRAGMA integrity_check`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { t } from '../../i18n.js';
import type { DatabaseAdapter, DumpResult, RestoreOptions, VerifyResult } from './types.js';

function normalizeFilePath(urlOrPath: string): string {
  return urlOrPath.startsWith('file:') ? urlOrPath.slice('file:'.length) : urlOrPath;
}

export async function verifySqliteDatabase(filePath: string): Promise<VerifyResult> {
  const client = createClient({ url: `file:${path.resolve(filePath)}` });
  try {
    const check = await client.execute('PRAGMA integrity_check');
    const verdict = String(check.rows[0]?.integrity_check ?? '');
    if (verdict !== 'ok') {
      return { ok: false, details: t('common.sqliteIntegrityFailed', { verdict }) };
    }

    const tbls = await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    let rows = 0;
    for (const row of tbls.rows) {
      const name = String(row.name).replace(/"/g, '""');
      const cnt = await client.execute(`SELECT COUNT(*) AS c FROM "${name}"`);
      rows += Number(cnt.rows[0]?.c ?? 0);
    }

    return {
      ok: true,
      tables: tbls.rows.length,
      rows,
      details: t('common.sqliteDetails', { tables: tbls.rows.length, rows })
    };
  } finally {
    client.close();
  }
}

export class SqliteAdapter implements DatabaseAdapter {
  readonly driver = 'sqlite';
  readonly extension = 'sqlite';

  constructor(private readonly sourceUrl: string) {}

  async exportDump(outPath: string): Promise<DumpResult> {
    const sourcePath = path.resolve(normalizeFilePath(this.sourceUrl));
    if (!fs.existsSync(sourcePath)) {
      throw new Error(t('common.sqliteSourceMissing', { path: sourcePath }));
    }

    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    if (fs.existsSync(resolvedOut)) {
      throw new Error(t('common.errOutputExists', { path: resolvedOut }));
    }

    const client = createClient({ url: `file:${sourcePath}` });
    try {
      const escaped = resolvedOut.replace(/'/g, "''");
      await client.execute(`VACUUM INTO '${escaped}'`);
    } finally {
      client.close();
    }

    const verify = await verifySqliteDatabase(resolvedOut);
    if (!verify.ok) {
      throw new Error(verify.details);
    }

    return {
      filePath: resolvedOut,
      tables: verify.tables,
      rows: verify.rows,
      sizeBytes: fs.statSync(resolvedOut).size
    };
  }

  async verifyDump(filePath: string): Promise<VerifyResult> {
    return verifySqliteDatabase(filePath);
  }

  async restoreDump(filePath: string, opts: RestoreOptions): Promise<void> {
    const verify = await verifySqliteDatabase(filePath);
    if (!verify.ok) {
      throw new Error(t('common.errRestoreInvalid', { details: verify.details }));
    }

    const targetPath = path.resolve(normalizeFilePath(opts.targetUrl));
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });

    // Snapshot de sécurité préalable si la cible existe
    if (fs.existsSync(targetPath)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(targetPath, `${targetPath}.pre-restore-${stamp}`);
    }

    fs.copyFileSync(path.resolve(filePath), targetPath);
    // Supprimer d'éventuels fichiers WAL/SHM obsolètes
    fs.rmSync(`${targetPath}-wal`, { force: true });
    fs.rmSync(`${targetPath}-shm`, { force: true });
  }
}
