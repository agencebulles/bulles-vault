/**
 * Adaptateur S3 universel (Cloudflare R2, AWS S3, Backblaze B2, Scaleway, MinIO).
 */

import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import type { VaultConfig } from '../../core/config.js';
import { t } from '../../i18n.js';
import type { StorageAdapter, StoredObject } from './types.js';

export interface S3AdapterOptions {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  forcePathStyle?: boolean;
  client?: S3Client;
}

export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: S3AdapterOptions) {
    this.bucket = options.bucket;
    this.client =
      options.client ??
      new S3Client({
        region: options.region ?? 'auto',
        endpoint: options.endpoint,
        forcePathStyle: options.forcePathStyle ?? false,
        credentials: {
          accessKeyId: options.accessKeyId,
          secretAccessKey: options.secretAccessKey
        }
      });
  }

  async putObject(key: string, body: Buffer): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: 'application/octet-stream'
      })
    );
  }

  async getObject(key: string): Promise<Buffer> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) {
      throw new Error(t('common.s3ObjectMissing', { key }));
    }
    return Buffer.from(bytes);
  }

  async listObjects(prefix: string): Promise<StoredObject[]> {
    const items: StoredObject[] = [];
    let continuationToken: string | undefined;

    do {
      const res = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken
        })
      );
      for (const obj of res.Contents ?? []) {
        if (obj.Key) {
          items.push({
            key: obj.Key,
            size: obj.Size ?? 0,
            lastModified: obj.LastModified
          });
        }
      }
      continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (continuationToken);

    return items;
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async copyObject(sourceKey: string, destKey: string): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: encodeURIComponent(`${this.bucket}/${sourceKey}`),
        Key: destKey
      })
    );
  }

  async uploadFile(key: string, filePath: string): Promise<void> {
    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: fs.createReadStream(filePath),
        ContentType: 'application/octet-stream'
      },
      queueSize: 4,
      partSize: 5 * 1024 * 1024
    });
    await upload.done();
  }

  async downloadToFile(key: string, filePath: string): Promise<void> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!res.Body) {
      throw new Error(t('common.s3ObjectMissing', { key }));
    }
    const web = res.Body.transformToWebStream();
    await pipeline(
      Readable.fromWeb(web as unknown as import('node:stream/web').ReadableStream<Uint8Array>),
      fs.createWriteStream(filePath)
    );
  }
}

function isLocalEndpoint(endpoint: string): boolean {
  try {
    const host = new URL(endpoint).hostname;
    return (
      host === 'localhost' || host === '127.0.0.1' || host === 'host.docker.internal' || host.endsWith('.localhost')
    );
  } catch {
    return false;
  }
}

/** Construit un S3StorageAdapter à partir des variables d'environnement configurées. */
export function createS3AdapterFromEnv(storage: VaultConfig['storage']): S3StorageAdapter {
  const endpoint = process.env[storage.endpointEnv] || process.env.R2_BACKUP_ENDPOINT;
  const bucket = process.env[storage.bucketEnv] || process.env.R2_BACKUP_BUCKET;
  const accessKeyId = process.env[storage.accessKeyEnv] || process.env.R2_BACKUP_ACCESS_KEY_ID;
  const secretAccessKey = process.env[storage.secretKeyEnv] || process.env.R2_BACKUP_SECRET_ACCESS_KEY;

  const missing: string[] = [];
  if (!endpoint) missing.push(storage.endpointEnv);
  if (!bucket) missing.push(storage.bucketEnv);
  if (!accessKeyId) missing.push(storage.accessKeyEnv);
  if (!secretAccessKey) missing.push(storage.secretKeyEnv);

  if (missing.length > 0) {
    throw new Error(t('common.s3VarsMissing', { vars: missing.join(', ') }));
  }

  const forcePathStyle =
    process.env.S3_FORCE_PATH_STYLE === 'true' || process.env.S3_FORCE_PATH_STYLE === '1' || isLocalEndpoint(endpoint!);

  return new S3StorageAdapter({
    endpoint: endpoint!,
    bucket: bucket!,
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
    region: storage.region,
    forcePathStyle
  });
}
