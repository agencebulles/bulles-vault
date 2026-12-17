/**
 * Adaptateur PostgreSQL via `pg_dump --format=custom` et `pg_restore`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseAdapter, DumpResult, RestoreOptions, VerifyResult } from './types.js';

export class PostgresAdapter implements DatabaseAdapter {
  readonly driver = 'postgres';
  readonly extension = 'dump';

  constructor(private readonly sourceUrl: string) {}

  async exportDump(outPath: string): Promise<DumpResult> {
    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    if (fs.existsSync(resolvedOut)) {
      throw new Error(`Le fichier de sortie existe déjà : ${resolvedOut}`);
    }

    execFileSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', `--file=${resolvedOut}`, this.sourceUrl], {
      stdio: 'pipe'
    });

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
    const listOutput = execFileSync('pg_restore', ['--list', resolved], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const entries = listOutput
      .split('\n')
      .filter((line) => line.trim() && !line.startsWith(';')).length;
    if (entries === 0) {
      return { ok: false, details: 'Archive PostgreSQL vide (aucune entrée pg_restore --list)' };
    }
    return {
      ok: true,
      details: `pg_restore --list OK (${entries} objets)`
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

    execFileSync(
      'pg_restore',
      ['--clean', '--if-exists', '--no-owner', '--no-acl', `--dbname=${opts.targetUrl}`, path.resolve(filePath)],
      { stdio: 'pipe' }
    );
  }
}
