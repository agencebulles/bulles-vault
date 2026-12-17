/**
 * Adaptateur MySQL / MariaDB via `mysqldump --single-transaction` et `mysql`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseAdapter, DumpResult, RestoreOptions, VerifyResult } from './types.js';

function parseMysqlUrl(urlStr: string): {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
} {
  const url = new URL(urlStr);
  return {
    host: url.hostname || 'localhost',
    port: url.port || '3306',
    user: decodeURIComponent(url.username || 'root'),
    password: decodeURIComponent(url.password || ''),
    database: url.pathname.replace(/^\//, '')
  };
}

export class MysqlAdapter implements DatabaseAdapter {
  readonly driver = 'mysql';
  readonly extension = 'sql';

  constructor(private readonly sourceUrl: string) {}

  async exportDump(outPath: string): Promise<DumpResult> {
    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    if (fs.existsSync(resolvedOut)) {
      throw new Error(`Le fichier de sortie existe déjà : ${resolvedOut}`);
    }

    const conn = parseMysqlUrl(this.sourceUrl);
    if (!conn.database) {
      throw new Error('Nom de base manquant dans DATABASE_URL MySQL');
    }

    const sql = execFileSync(
      'mysqldump',
      [
        '--single-transaction',
        '--routines',
        '--triggers',
        `-h${conn.host}`,
        `-P${conn.port}`,
        `-u${conn.user}`,
        conn.database
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, MYSQL_PWD: conn.password },
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );

    fs.writeFileSync(resolvedOut, sql, 'utf8');
    const verify = await this.verifyDump(resolvedOut);
    if (!verify.ok) {
      throw new Error(verify.details);
    }

    return {
      filePath: resolvedOut,
      sizeBytes: fs.statSync(resolvedOut).size
    };
  }

  async verifyDump(filePath: string): Promise<VerifyResult> {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      return { ok: false, details: `Fichier SQL introuvable : ${resolved}` };
    }
    const content = fs.readFileSync(resolved, 'utf8');
    if (content.trim().length === 0) {
      return { ok: false, details: 'Dump MySQL vide' };
    }
    const hasSqlStatements = /\b(CREATE\s+TABLE|INSERT\s+INTO|SET\s+@)/i.test(content);
    if (!hasSqlStatements) {
      return { ok: false, details: 'Dump MySQL sans instruction SQL valide' };
    }
    return {
      ok: true,
      details: `Dump MySQL valide (${(Buffer.byteLength(content) / 1024).toFixed(1)} Ko)`
    };
  }

  async restoreDump(filePath: string, opts: RestoreOptions): Promise<void> {
    const verify = await this.verifyDump(filePath);
    if (!verify.ok) {
      throw new Error(`Restauration refusée — archive invalide : ${verify.details}`);
    }

    const host = new URL(opts.targetUrl).host;
    if (opts.confirmHost !== host) {
      throw new Error(`Confirmation hôte requise pour restaurer vers ${host} (--confirm-host ${host})`);
    }

    const conn = parseMysqlUrl(opts.targetUrl);
    const sqlBuffer = fs.readFileSync(path.resolve(filePath));

    execFileSync('mysql', [`-h${conn.host}`, `-P${conn.port}`, `-u${conn.user}`, conn.database], {
      input: sqlBuffer,
      env: { ...process.env, MYSQL_PWD: conn.password },
      stdio: ['pipe', 'pipe', 'pipe']
    });
  }
}
