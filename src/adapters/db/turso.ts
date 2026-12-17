/**
 * Adaptateur Turso / libSQL :
 * - Export logique lecture seule (schéma + pagination 500 lignes + vérification des volumes) vers SQLite local.
 * - Vérification via `PRAGMA integrity_check`.
 * - Restauration : vers fichier local ou base distante (avec garde-fou `--confirm-host`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type InValue } from '@libsql/client';
import { verifySqliteDatabase } from './sqlite.js';
import type { DatabaseAdapter, DumpResult, RestoreOptions, VerifyResult } from './types.js';

const quoteIdent = (ident: string) => `"${ident.replace(/"/g, '""')}"`;

export class TursoAdapter implements DatabaseAdapter {
  readonly driver = 'turso';
  readonly extension = 'sqlite';

  constructor(
    private readonly sourceUrl: string,
    private readonly authToken?: string
  ) {}

  async exportDump(outPath: string): Promise<DumpResult> {
    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    if (fs.existsSync(resolvedOut)) {
      throw new Error(`Le fichier de sortie existe déjà : ${resolvedOut}`);
    }

    const isFile = this.sourceUrl.startsWith('file:');
    if (!isFile && !this.authToken) {
      throw new Error(`Jeton Turso absent pour ${this.sourceUrl}`);
    }

    const source = createClient({
      url: this.sourceUrl,
      authToken: isFile ? undefined : this.authToken
    });
    const local = createClient({ url: `file:${resolvedOut}` });

    const readOnly = async (sql: string) => {
      if (!/^\s*(select|pragma)\b/i.test(sql)) {
        throw new Error('Écriture refusée par le garde-fou lecture seule');
      }
      return (await source.execute(sql)).rows;
    };

    try {
      await local.execute('PRAGMA journal_mode = DELETE');
      await local.execute('PRAGMA foreign_keys = OFF');

      const objects = await readOnly(
        "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'libsql_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name"
      );
      const tables = objects.filter((o) => o.type === 'table').map((o) => String(o.name));

      for (const obj of objects) {
        await local.execute(String(obj.sql));
      }

      let totalRows = 0;
      const PAGE = 500;
      for (const table of tables) {
        const countRes = await readOnly(`SELECT count(*) AS n FROM ${quoteIdent(table)}`);
        const expected = Number(countRes[0]?.n ?? 0);
        const cols = (await readOnly(`PRAGMA table_info(${quoteIdent(table)})`)).map((c) => String(c.name));
        const placeholders = cols.map(() => '?').join(',');
        const insertSql = `INSERT INTO ${quoteIdent(table)} (${cols.map(quoteIdent).join(',')}) VALUES (${placeholders})`;

        for (let offset = 0; offset < expected; offset += PAGE) {
          const rows = await readOnly(`SELECT * FROM ${quoteIdent(table)} LIMIT ${PAGE} OFFSET ${offset}`);
          if (rows.length > 0) {
            await local.batch(
              rows.map((r) => ({
                sql: insertSql,
                args: cols.map((c) => {
                  const val = r[c];
                  if (val === undefined || val === null) return null;
                  if (typeof val === 'bigint') return Number(val);
                  return val as InValue;
                })
              })),
              'write'
            );
          }
        }

        const localCountRes = await local.execute(`SELECT count(*) AS n FROM ${quoteIdent(table)}`);
        const actual = Number(localCountRes.rows[0]?.n ?? 0);
        if (actual !== expected) {
          throw new Error(`Divergence de volume sur ${table} : source=${expected}, export=${actual}`);
        }
        totalRows += actual;
      }

      return {
        filePath: resolvedOut,
        tables: tables.length,
        rows: totalRows,
        sizeBytes: fs.statSync(resolvedOut).size
      };
    } finally {
      source.close();
      local.close();
    }
  }

  async verifyDump(filePath: string): Promise<VerifyResult> {
    return verifySqliteDatabase(filePath);
  }

  async restoreDump(filePath: string, opts: RestoreOptions): Promise<void> {
    const verify = await verifySqliteDatabase(filePath);
    if (!verify.ok) {
      throw new Error(`Restauration refusée — archive invalide : ${verify.details}`);
    }

    if (opts.targetUrl.startsWith('file:')) {
      const targetPath = path.resolve(opts.targetUrl.slice('file:'.length));
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      if (fs.existsSync(targetPath)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        fs.copyFileSync(targetPath, `${targetPath}.pre-restore-${stamp}`);
      }
      fs.copyFileSync(path.resolve(filePath), targetPath);
      return;
    }

    const host = new URL(opts.targetUrl).host;
    if (opts.confirmHost !== host) {
      throw new Error(`Confirmation hôte requise pour restaurer vers ${host} (--confirm-host ${host})`);
    }
    if (!opts.authToken) {
      throw new Error(`Jeton Turso absent pour restaurer vers ${host}`);
    }

    const src = createClient({ url: `file:${path.resolve(filePath)}` });
    const dst = createClient({ url: opts.targetUrl, authToken: opts.authToken });

    try {
      const objects = (
        await src.execute(
          "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name"
        )
      ).rows;
      const tables = objects.filter((o) => o.type === 'table').map((o) => String(o.name));

      await dst.execute('PRAGMA foreign_keys = OFF');
      for (const table of [...tables].reverse()) {
        await dst.execute(`DROP TABLE IF EXISTS ${quoteIdent(table)}`);
      }
      for (const obj of objects) {
        await dst.execute(String(obj.sql));
      }

      const PAGE = 200;
      for (const table of tables) {
        const cols = (await src.execute(`PRAGMA table_info(${quoteIdent(table)})`)).rows.map((c) => String(c.name));
        const count = Number((await src.execute(`SELECT count(*) AS n FROM ${quoteIdent(table)}`)).rows[0]?.n ?? 0);
        const insertSql = `INSERT INTO ${quoteIdent(table)} (${cols.map(quoteIdent).join(',')}) VALUES (${cols.map(() => '?').join(',')})`;

        for (let offset = 0; offset < count; offset += PAGE) {
          const rows = (await src.execute(`SELECT * FROM ${quoteIdent(table)} LIMIT ${PAGE} OFFSET ${offset}`)).rows;
          if (rows.length > 0) {
            await dst.batch(
              rows.map((r) => ({
                sql: insertSql,
                args: cols.map((c) => {
                  const val = r[c];
                  if (val === undefined || val === null) return null;
                  if (typeof val === 'bigint') return Number(val);
                  return val as InValue;
                })
              })),
              'write'
            );
          }
        }
      }
    } finally {
      src.close();
      dst.close();
    }
  }
}
