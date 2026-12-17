/**
 * Chiffrement AES-256-GCM côté client (Zero-Knowledge Cloud).
 * Format binaire : `ABK1` (4 octets) | IV (12 octets) | AuthTag (16 octets) | Ciphertext.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import fs, { createReadStream, createWriteStream } from 'node:fs';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';

const MAGIC = Buffer.from('ABK1');
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = MAGIC.length + IV_LEN + TAG_LEN;

/** Génère une clé AES-256 aléatoire (64 caractères hexadécimaux). */
export function generateEncryptionKey(): string {
  return randomBytes(32).toString('hex');
}

/** Valide et décode une clé hexadécimale de 256 bits (64 caractères). */
export function parseEncryptionKey(hex: string): Buffer {
  const clean = hex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error(
      'Clé de chiffrement invalide : 64 caractères hexadécimaux requis (32 octets, ex. openssl rand -hex 32)'
    );
  }
  return Buffer.from(clean, 'hex');
}

/** Chiffre un buffer avec AES-256-GCM et préfixe l'en-tête ABK1. */
export function encryptBuffer(plain: Buffer, keyHex: string): Buffer {
  const key = parseEncryptionKey(keyHex);
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

/** Déchiffre un buffer au format ABK1 avec vérification d'authenticité GCM. */
export function decryptBuffer(blob: Buffer, keyHex: string): Buffer {
  if (blob.length < HEADER_LEN || !blob.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Archive non reconnue ou corrompue (en-tête ABK1 absent)');
  }
  const key = parseEncryptionKey(keyHex);
  const iv = blob.subarray(MAGIC.length, MAGIC.length + IV_LEN);
  const tag = blob.subarray(MAGIC.length + IV_LEN, HEADER_LEN);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(blob.subarray(HEADER_LEN)), decipher.final()]);
}

export interface EncryptStreamOptions {
  /** Active la compression gzip en streaming avant chiffrement (niveau 1-9). */
  gzipLevel?: number;
}

export interface DecryptFileOptions {
  /** Décompresse le flux gzip après déchiffrement. */
  gunzip?: boolean;
}

/**
 * Chiffre un flux vers un fichier au format `ABK1` (compatible `decryptBuffer`).
 * L'en-tête est écrit avec un AuthTag provisoire puis complété à l'offset 16 en fin de flux.
 */
export async function encryptStreamToFile(
  source: Readable,
  outPath: string,
  keyHex: string,
  options: EncryptStreamOptions = {}
): Promise<void> {
  const key = parseEncryptionKey(keyHex);
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const header = Buffer.concat([MAGIC, iv, Buffer.alloc(TAG_LEN, 0)]);
  const out = createWriteStream(outPath);

  try {
    out.write(header);
    if (options.gzipLevel !== undefined) {
      await pipeline(source, createGzip({ level: options.gzipLevel }), cipher, out);
    } else {
      await pipeline(source, cipher, out);
    }
    const fd = fs.openSync(outPath, 'r+');
    try {
      fs.writeSync(fd, cipher.getAuthTag(), 0, TAG_LEN, MAGIC.length + IV_LEN);
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    fs.rmSync(outPath, { force: true });
    throw err;
  }
}

/**
 * Déchiffre un fichier `ABK1` en streaming vers `outputPath` (option gzip).
 * Supprime la sortie partielle en cas d'échec d'authentification ou de décompression.
 */
export async function decryptFileToFile(
  inputPath: string,
  outputPath: string,
  keyHex: string,
  options: DecryptFileOptions = {}
): Promise<void> {
  const header = Buffer.alloc(HEADER_LEN);
  const fd = fs.openSync(inputPath, 'r');
  let read = 0;
  try {
    read = fs.readSync(fd, header, 0, HEADER_LEN, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (read < HEADER_LEN || !header.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Archive non reconnue ou corrompue (en-tête ABK1 absent)');
  }

  const key = parseEncryptionKey(keyHex);
  const iv = header.subarray(MAGIC.length, MAGIC.length + IV_LEN);
  const tag = header.subarray(MAGIC.length + IV_LEN, HEADER_LEN);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  const source = createReadStream(inputPath, { start: HEADER_LEN });
  const dest = createWriteStream(outputPath);
  try {
    if (options.gunzip) {
      await pipeline(source, decipher, createGunzip(), dest);
    } else {
      await pipeline(source, decipher, dest);
    }
  } catch (err) {
    fs.rmSync(outputPath, { force: true });
    throw err;
  }
}
