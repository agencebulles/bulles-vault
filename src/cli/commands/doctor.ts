/**
 * Commande `vault doctor` : diagnostic de bout en bout (config, clé, S3, DB, ancienneté des sauvegardes).
 * Codes de sortie : 0 si aucun contrôle en échec, 1 sinon (les avertissements restent en 0).
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { createS3AdapterFromEnv } from '../../adapters/storage/s3.js';
import type { StorageAdapter, StoredObject } from '../../adapters/storage/types.js';
import { loadConfig, type VaultConfig } from '../../core/config.js';
import { parseEncryptionKey } from '../../core/crypto.js';
import { type BackupKind, normalizePrefix, parseBackupObjectKey } from '../../core/rotation.js';
import { t } from '../../i18n.js';
import { getBoolFlag, getStringFlag, parseCommandArgs } from '../args.js';
import { CliError } from '../errors.js';
import { C } from '../ui.js';

export type CheckStatus = 'ok' | 'warn' | 'fail';

export interface DoctorCheck {
  id: string;
  status: CheckStatus;
  details: string;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
}

export interface DoctorDeps {
  storage?: StorageAdapter;
}

const STALE_WARN_HOURS = 48;
const STALE_FAIL_HOURS = 168;

function check(id: string, status: CheckStatus, details: string): DoctorCheck {
  return { id, status, details };
}

function stampToDate(stamp: string): Date {
  return new Date(
    `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(9, 11)}:${stamp.slice(11, 13)}:00Z`
  );
}

function readEnvWithLegacy(
  config: VaultConfig,
  key: 'endpoint' | 'bucket' | 'accessKey' | 'secretKey'
): string | undefined {
  const storage = config.storage;
  switch (key) {
    case 'endpoint':
      return process.env[storage.endpointEnv] || process.env.R2_BACKUP_ENDPOINT;
    case 'bucket':
      return process.env[storage.bucketEnv] || process.env.R2_BACKUP_BUCKET;
    case 'accessKey':
      return process.env[storage.accessKeyEnv] || process.env.R2_BACKUP_ACCESS_KEY_ID;
    case 'secretKey':
      return process.env[storage.secretKeyEnv] || process.env.R2_BACKUP_SECRET_ACCESS_KEY;
  }
}

async function checkDatabase(config: VaultConfig): Promise<DoctorCheck> {
  const db = config.database;
  if (db.driver === 'none') {
    return check('database', 'ok', t('doctor.noDb'));
  }

  const url = process.env[db.urlEnv];
  if (!url) {
    return check('database', 'fail', t('doctor.envMissing', { env: db.urlEnv }));
  }

  switch (db.driver) {
    case 'sqlite': {
      const filePath = path.resolve(url.startsWith('file:') ? url.slice('file:'.length) : url);
      if (!fs.existsSync(filePath)) {
        return check('database', 'fail', t('doctor.sqliteMissing', { path: filePath }));
      }
      return check('database', 'ok', t('doctor.dbOkSqlite', { path: filePath }));
    }
    case 'turso': {
      const token = db.tokenEnv ? process.env[db.tokenEnv] : process.env.TURSO_AUTH_TOKEN;
      if (!token) {
        return check('database', 'fail', t('doctor.tokenMissing', { env: db.tokenEnv ?? 'TURSO_AUTH_TOKEN' }));
      }
      const client = createClient({ url, authToken: token });
      try {
        await client.execute('SELECT 1');
        return check('database', 'ok', t('doctor.dbOkTurso', { host: new URL(url).host }));
      } catch (err) {
        return check(
          'database',
          'fail',
          t('doctor.tursoUnreachable', { message: err instanceof Error ? err.message : String(err) })
        );
      } finally {
        client.close();
      }
    }
    case 'postgres':
    case 'mysql': {
      const binary = db.driver === 'postgres' ? 'pg_dump' : 'mysqldump';
      const bin = spawnSync(binary, ['--version'], { encoding: 'utf8' });
      if (bin.status !== 0) {
        return check('database', 'fail', t('doctor.binaryMissing', { binary }));
      }
      try {
        new URL(url);
      } catch {
        return check('database', 'fail', t('doctor.invalidUrl', { env: db.urlEnv }));
      }
      return check(
        'database',
        'ok',
        t('doctor.dbOkUrlOnly', {
          binary,
          version: bin.stdout.trim() || t('doctor.unknownVersion'),
          driver: db.driver
        })
      );
    }
    case 'mongodb':
      return check('database', 'fail', t('common.errMongodbPlanned'));
  }
}

function checkEncryptionKey(config: VaultConfig): DoctorCheck {
  const raw = process.env[config.encryption.keyEnv] || process.env.BACKUP_ENCRYPTION_KEY;
  if (!raw) {
    return check('encryption', 'fail', t('doctor.keyMissing', { env: config.encryption.keyEnv }));
  }
  try {
    parseEncryptionKey(raw);
    return check('encryption', 'ok', t('doctor.keyOk', { env: config.encryption.keyEnv }));
  } catch (err) {
    return check(
      'encryption',
      'fail',
      t('doctor.invalidKey', { message: err instanceof Error ? err.message : String(err) })
    );
  }
}

function checkBackups(config: VaultConfig, objects: StoredObject[], kinds: BackupKind[]): DoctorCheck[] {
  const checks: DoctorCheck[] = [];
  const now = Date.now();

  for (const kind of kinds) {
    const refs = objects
      .map((o) => parseBackupObjectKey(o.key, config.project, kind, config.storage.prefix))
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0));

    const latest = refs[0];
    if (!latest) {
      checks.push(check(`backup:${kind}`, 'fail', t('doctor.noBackup', { kind })));
      continue;
    }

    const ageHours = Math.max(0, (now - stampToDate(latest.stamp).getTime()) / 3_600_000);
    const rounded = Math.round(ageHours);
    const status: CheckStatus = ageHours > STALE_FAIL_HOURS ? 'fail' : ageHours > STALE_WARN_HOURS ? 'warn' : 'ok';
    const key = status === 'ok' ? 'doctor.backupFresh' : status === 'warn' ? 'doctor.backupWarn' : 'doctor.backupFail';
    checks.push(
      check(`backup:${kind}`, status, t(key, { kind, stamp: latest.stamp, tier: latest.tier, age: rounded }))
    );
  }

  return checks;
}

/** Construit le rapport de diagnostic (exporté pour les tests). */
export async function buildDoctorReport(configPath?: string, deps: DoctorDeps = {}): Promise<DoctorReport> {
  const checks: DoctorCheck[] = [];

  let config: VaultConfig;
  let resolvedConfigPath: string;
  try {
    const loaded = loadConfig(configPath);
    config = loaded.config;
    resolvedConfigPath = loaded.path;
  } catch (err) {
    return {
      ok: false,
      checks: [check('config', 'fail', err instanceof Error ? err.message : String(err))]
    };
  }

  checks.push(check('config', 'ok', t('doctor.configOk', { project: config.project, path: resolvedConfigPath })));
  checks.push(checkEncryptionKey(config));

  const requiredKinds: BackupKind[] = [];
  if (config.database.driver !== 'none') requiredKinds.push('database');
  if (config.files.enabled) requiredKinds.push('site');

  checks.push(await checkDatabase(config));

  const storage = config.storage;
  const missing: string[] = [];
  if (!readEnvWithLegacy(config, 'endpoint')) missing.push(storage.endpointEnv);
  if (!readEnvWithLegacy(config, 'bucket')) missing.push(storage.bucketEnv);
  if (!readEnvWithLegacy(config, 'accessKey')) missing.push(storage.accessKeyEnv);
  if (!readEnvWithLegacy(config, 'secretKey')) missing.push(storage.secretKeyEnv);

  if (missing.length > 0) {
    checks.push(check('storage', 'fail', t('doctor.storageMissing', { vars: missing.join(', ') })));
    for (const kind of requiredKinds) {
      checks.push(check(`backup:${kind}`, 'fail', t('doctor.notVerifiable')));
    }
  } else {
    try {
      const s3 = deps.storage ?? createS3AdapterFromEnv(storage);
      const prefix = `${normalizePrefix(storage.prefix)}${config.project}/`;
      const objects = await s3.listObjects(prefix);
      checks.push(check('storage', 'ok', t('doctor.storageOk', { count: objects.length, prefix })));
      checks.push(...checkBackups(config, objects, requiredKinds));
    } catch (err) {
      checks.push(
        check('storage', 'fail', t('doctor.storageFail', { message: err instanceof Error ? err.message : String(err) }))
      );
      for (const kind of requiredKinds) {
        checks.push(check(`backup:${kind}`, 'fail', t('doctor.notVerifiable')));
      }
    }
  }

  return { ok: checks.every((c) => c.status !== 'fail'), checks };
}

function badge(status: CheckStatus): string {
  if (status === 'ok') return `${C.green}[OK]  ${C.reset}`;
  if (status === 'warn') return `${C.yellow}[WARN]${C.reset}`;
  return `${C.red}[FAIL]${C.reset}`;
}

export async function runDoctor(argv: string[]): Promise<void> {
  const parsed = parseCommandArgs(argv, 'doctor');
  const jsonMode = getBoolFlag(parsed, 'json');
  const report = await buildDoctorReport(getStringFlag(parsed, 'config'));

  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\n${C.bold}${t('doctor.title')}${C.reset}\n`);
    for (const c of report.checks) {
      console.log(`  ${badge(c.status)} ${c.id.padEnd(16)} ${c.details}`);
    }
    const fails = report.checks.filter((c) => c.status === 'fail').length;
    const warns = report.checks.filter((c) => c.status === 'warn').length;
    console.log(
      `\n${report.ok ? C.green : C.red}${t('doctor.summaryLine', {
        status: t(report.ok ? 'doctor.summaryOk' : 'doctor.summaryFail'),
        fails,
        warns
      })}${C.reset}\n`
    );
  }

  if (!report.ok) {
    const fails = report.checks.filter((c) => c.status === 'fail').length;
    throw new CliError(t('doctor.failThrow', { fails }), 1);
  }
}
