import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it } from 'vitest';
import { S3StorageAdapter } from '../src/adapters/storage/s3.js';
import { runBackup, uploadToTiers } from '../src/cli/commands/backup.js';
import { runRestore } from '../src/cli/commands/restore.js';
import { runVerify } from '../src/cli/commands/verify.js';
import { loadConfig } from '../src/core/config.js';

const endpoint = process.env.VAULT_IT_S3_ENDPOINT;
const bucket = process.env.VAULT_IT_S3_BUCKET ?? 'vault-test';
const accessKeyId = process.env.VAULT_IT_S3_ACCESS_KEY_ID ?? 'minioadmin';
const secretAccessKey = process.env.VAULT_IT_S3_SECRET_ACCESS_KEY ?? 'minioadmin';
const KEY_HEX = 'b'.repeat(64);

async function waitForBucket(client: S3Client): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
      return;
    } catch (err) {
      const name = (err as { name?: string }).name ?? '';
      if (name === 'BucketAlreadyOwnedByYou' || name === 'BucketAlreadyExists') return;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error(`MinIO indisponible sur ${endpoint}`);
}

describe.skipIf(!endpoint)('intégration MinIO (S3 réel)', () => {
  it('backup → verify → restore → copyObject → delete via un stockage S3 réel', async () => {
    const client = new S3Client({
      region: 'us-east-1',
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey }
    });
    await waitForBucket(client);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-minio-'));
    const previousCwd = process.cwd();
    const savedEnv = {
      S3_ENDPOINT: process.env.S3_ENDPOINT,
      S3_BUCKET: process.env.S3_BUCKET,
      S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
      S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
      VAULT_ENCRYPTION_KEY: process.env.VAULT_ENCRYPTION_KEY
    };
    const project = `it-minio-${Date.now()}`;

    try {
      fs.mkdirSync(path.join(tmpDir, 'data'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'data', 'hello.txt'), 'hello minio', 'utf8');

      const configPath = path.join(tmpDir, 'vault.config.json');
      fs.writeFileSync(
        configPath,
        JSON.stringify({
          project,
          database: { driver: 'none' },
          files: { enabled: true, include: ['data'], exclude: [] },
          storage: { driver: 's3', prefix: 'it-backups/' },
          retention: { daily: 7, weekly: 4, monthly: 3 },
          encryption: { keyEnv: 'VAULT_ENCRYPTION_KEY' }
        })
      );

      process.env.S3_ENDPOINT = endpoint!;
      process.env.S3_BUCKET = bucket;
      process.env.S3_ACCESS_KEY_ID = accessKeyId;
      process.env.S3_SECRET_ACCESS_KEY = secretAccessKey;
      process.env.VAULT_ENCRYPTION_KEY = KEY_HEX;
      process.chdir(tmpDir);

      // 1. backup fichiers via la commande CLI
      await runBackup(['--config', configPath, '--files-only', '--ci']);
      expect(fs.existsSync(path.join(tmpDir, '.backups'))).toBe(true);

      // 2. verify (téléchargement + déchiffrement + validation tar)
      await runVerify(['--config', configPath, '--tier', 'daily']);

      // 3. restore (extraction sûre + journal d'audit)
      const restoreOut = path.join(tmpDir, 'restored');
      await runRestore([
        '--config',
        configPath,
        '--tier',
        'daily',
        '--skip-db',
        '--out-dir',
        restoreOut,
        '--audit-log',
        path.join(restoreOut, 'audit.jsonl')
      ]);
      const restoreDirs = fs.readdirSync(restoreOut, { withFileTypes: true }).filter((d) => d.isDirectory());
      expect(restoreDirs).toHaveLength(1);
      const restoredFile = path.join(restoreOut, restoreDirs[0].name, 'site', 'data', 'hello.txt');
      expect(fs.readFileSync(restoredFile, 'utf8')).toBe('hello minio');

      const auditLines = fs.readFileSync(path.join(restoreOut, 'audit.jsonl'), 'utf8').trim().split('\n');
      expect(auditLines).toHaveLength(1);
      expect(JSON.parse(auditLines[0])).toMatchObject({ project, tier: 'daily', apply: false });

      // 4. copyObject serveur-side via uploadToTiers (dates weekly/monthly)
      const { config } = loadConfig(configPath);
      const adapter = new S3StorageAdapter({
        endpoint: endpoint!,
        bucket,
        accessKeyId,
        secretAccessKey,
        region: 'auto',
        forcePathStyle: true
      });
      const payloadPath = path.join(tmpDir, 'payload.enc');
      fs.writeFileSync(payloadPath, 'payload');
      await uploadToTiers(
        adapter,
        config,
        'database',
        payloadPath,
        new Date('2026-12-06T03:00:00Z'),
        '20261206-0300',
        'sqlite'
      );

      const dbKeys = (await adapter.listObjects(`it-backups/${project}/database/`)).map((o) => o.key);
      expect(dbKeys).toHaveLength(3);
      const weekly = dbKeys.find((k) => k.includes('/weekly/'));
      expect(weekly).toBeDefined();
      expect((await adapter.getObject(weekly!)).toString('utf8')).toBe('payload');

      // 5. uploadFile multipart (> 5 Mo) + downloadToFile streaming
      const bigSource = path.join(tmpDir, 'big.bin');
      const bigDest = path.join(tmpDir, 'big-downloaded.bin');
      const big = Buffer.alloc(6 * 1024 * 1024, 7);
      fs.writeFileSync(bigSource, big);
      const bigKey = `it-backups/${project}/big.bin`;
      await adapter.uploadFile(bigKey, bigSource);
      await adapter.downloadToFile(bigKey, bigDest);
      expect(fs.statSync(bigDest).size).toBe(big.length);
      expect(fs.readFileSync(bigDest).equals(big)).toBe(true);

      // 6. delete
      await adapter.deleteObject(weekly!);
      const afterDelete = (await adapter.listObjects(`it-backups/${project}/database/`)).map((o) => o.key);
      expect(afterDelete).toHaveLength(2);

      // 7. nettoyage du préfixe de test
      const all = await adapter.listObjects(`it-backups/${project}/`);
      for (const obj of all) {
        await adapter.deleteObject(obj.key);
      }
      expect(await adapter.listObjects(`it-backups/${project}/`)).toHaveLength(0);
    } finally {
      process.chdir(previousCwd);
      for (const [key, value] of Object.entries(savedEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 60_000);
});
