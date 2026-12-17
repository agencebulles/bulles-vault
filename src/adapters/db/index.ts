/**
 * Factory d'adaptateurs de base de données selon `vault.config.json`.
 */
import type { VaultConfig } from '../../core/config.js';
import { MysqlAdapter } from './mysql.js';
import { PostgresAdapter } from './postgres.js';
import { SqliteAdapter } from './sqlite.js';
import { TursoAdapter } from './turso.js';
import type { DatabaseAdapter } from './types.js';

export type { DatabaseAdapter, DumpResult, RestoreOptions, VerifyResult } from './types.js';
export { MysqlAdapter } from './mysql.js';
export { PostgresAdapter } from './postgres.js';
export { SqliteAdapter, verifySqliteDatabase } from './sqlite.js';
export { TursoAdapter } from './turso.js';

/** Résout l'adaptateur DB depuis la config et les variables d'environnement. Retourne `null` si `driver === 'none'`. */
export function createDatabaseAdapter(dbConfig: VaultConfig['database']): DatabaseAdapter | null {
  if (dbConfig.driver === 'none') {
    return null;
  }

  const url = process.env[dbConfig.urlEnv];
  if (!url) {
    throw new Error(`Variable d'environnement ${dbConfig.urlEnv} absente pour le driver "${dbConfig.driver}"`);
  }

  switch (dbConfig.driver) {
    case 'turso': {
      const token = dbConfig.tokenEnv ? process.env[dbConfig.tokenEnv] : process.env.TURSO_AUTH_TOKEN;
      return new TursoAdapter(url, token);
    }
    case 'sqlite':
      return new SqliteAdapter(url);
    case 'postgres':
      return new PostgresAdapter(url);
    case 'mysql':
      return new MysqlAdapter(url);
    case 'mongodb':
      throw new Error('Adaptateur "mongodb" prévu en v0.3+ (voir docs/ROADMAP.md)');
    default:
      throw new Error(`Driver de base de données non supporté : ${String(dbConfig.driver)}`);
  }
}
