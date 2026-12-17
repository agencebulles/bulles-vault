import { describe, expect, it } from 'vitest';
import type { S3Client } from '@aws-sdk/client-s3';
import { S3StorageAdapter } from '../src/adapters/storage/s3.js';

describe('adapters/storage/s3', () => {
  it('délègue putObject, getObject, listObjects et deleteObject au S3Client', async () => {
    const store = new Map<string, Buffer>();

    const mockClient = {
      send: async (cmd: { constructor: { name: string }; input: Record<string, unknown> }) => {
        const name = cmd.constructor.name;
        if (name === 'PutObjectCommand') {
          store.set(String(cmd.input.Key), cmd.input.Body as Buffer);
          return {};
        }
        if (name === 'GetObjectCommand') {
          const buf = store.get(String(cmd.input.Key));
          return { Body: buf ? { transformToByteArray: async () => new Uint8Array(buf) } : undefined };
        }
        if (name === 'ListObjectsV2Command') {
          const prefix = String(cmd.input.Prefix ?? '');
          const contents = [...store.entries()]
            .filter(([k]) => k.startsWith(prefix))
            .map(([k, v]) => ({ Key: k, Size: v.length, LastModified: new Date() }));
          return { Contents: contents, IsTruncated: false };
        }
        if (name === 'DeleteObjectCommand') {
          store.delete(String(cmd.input.Key));
          return {};
        }
        if (name === 'CopyObjectCommand') {
          const source = decodeURIComponent(String(cmd.input.CopySource));
          const sourceKey = source.replace(/^test-bucket\//, '');
          const buf = store.get(sourceKey);
          if (!buf) throw new Error(`Source introuvable : ${sourceKey}`);
          store.set(String(cmd.input.Key), buf);
          return {};
        }
        throw new Error(`Commande inattendue : ${name}`);
      }
    } as unknown as S3Client;

    const s3 = new S3StorageAdapter({
      endpoint: 'https://example.r2.cloudflarestorage.com',
      bucket: 'test-bucket',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      client: mockClient
    });

    await s3.putObject('backups/demo/daily/db.enc', Buffer.from('payload'));
    const list = await s3.listObjects('backups/demo/');
    expect(list).toHaveLength(1);
    expect(list[0].size).toBe(7);

    const downloaded = await s3.getObject('backups/demo/daily/db.enc');
    expect(downloaded.toString('utf8')).toBe('payload');

    await s3.copyObject('backups/demo/daily/db.enc', 'backups/demo/weekly/db.enc');
    expect((await s3.listObjects('backups/demo/')).map((o) => o.key)).toContain('backups/demo/weekly/db.enc');
    expect((await s3.getObject('backups/demo/weekly/db.enc')).toString('utf8')).toBe('payload');

    await s3.deleteObject('backups/demo/daily/db.enc');
    await s3.deleteObject('backups/demo/weekly/db.enc');
    expect(await s3.listObjects('backups/demo/')).toHaveLength(0);
  });
});
