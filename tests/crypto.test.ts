import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  decryptBuffer,
  decryptFileToFile,
  encryptBuffer,
  encryptStreamToFile,
  generateEncryptionKey,
  parseEncryptionKey
} from '../src/core/crypto.js';

describe('core/crypto (AES-256-GCM ABK1)', () => {
  it('génère une clé hexadécimale de 64 caractères (32 octets)', () => {
    const key = generateEncryptionKey();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(parseEncryptionKey(key)).toHaveLength(32);
  });

  it('rejette une clé invalide', () => {
    expect(() => parseEncryptionKey('abc')).toThrow();
    expect(() => parseEncryptionKey('z'.repeat(64))).toThrow();
  });

  it('chiffre puis déchiffre un buffer à l’identique', () => {
    const key = generateEncryptionKey();
    const plain = Buffer.from('données sensibles bulles-vault 🚀', 'utf8');
    const encrypted = encryptBuffer(plain, key);

    expect(encrypted.subarray(0, 4).toString('utf8')).toBe('ABK1');
    expect(encrypted.equals(plain)).toBe(false);

    const decrypted = decryptBuffer(encrypted, key);
    expect(decrypted.equals(plain)).toBe(true);
  });

  it('échoue si la clé est incorrecte ou le payload altéré', () => {
    const key1 = generateEncryptionKey();
    const key2 = generateEncryptionKey();
    const encrypted = encryptBuffer(Buffer.from('secret'), key1);

    expect(() => decryptBuffer(encrypted, key2)).toThrow();

    const tampered = Buffer.from(encrypted);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decryptBuffer(tampered, key1)).toThrow();
    expect(() => decryptBuffer(Buffer.from('INVALID'), key1)).toThrow();
  });
});

describe('core/crypto (streaming ABK1 compatible)', () => {
  it('encryptStreamToFile est lisible par decryptBuffer (compatibilité rétro)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-crypto-'));
    try {
      const key = generateEncryptionKey();
      const plain = Buffer.from('données streamées '.repeat(100), 'utf8');
      const out = path.join(dir, 'stream.enc');
      await encryptStreamToFile(Readable.from([plain]), out, key);

      expect(fs.readFileSync(out).subarray(0, 4).toString('utf8')).toBe('ABK1');
      expect(decryptBuffer(fs.readFileSync(out), key).equals(plain)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('decryptFileToFile lit une archive chiffrée par encryptBuffer', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-crypto-'));
    try {
      const key = generateEncryptionKey();
      const plain = Buffer.from('archive buffer classique', 'utf8');
      const inPath = path.join(dir, 'buffer.enc');
      const outPath = path.join(dir, 'plain.txt');
      fs.writeFileSync(inPath, encryptBuffer(plain, key));

      await decryptFileToFile(inPath, outPath, key);
      expect(fs.readFileSync(outPath).equals(plain)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('gère gzip streaming et un gros fichier sans buffer complet', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-crypto-'));
    try {
      const key = generateEncryptionKey();
      const plain = Buffer.alloc(1024 * 1024, 0x41);
      const encPath = path.join(dir, 'big.enc');
      const outPath = path.join(dir, 'big.gz.out');

      await encryptStreamToFile(Readable.from([plain]), encPath, key, { gzipLevel: 6 });
      expect(fs.statSync(encPath).size).toBeLessThan(plain.length);

      await decryptFileToFile(encPath, outPath, key, { gunzip: true });
      expect(fs.statSync(outPath).size).toBe(plain.length);
      expect(fs.readFileSync(outPath).equals(plain)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejette un flux altéré et supprime la sortie partielle', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-crypto-'));
    try {
      const key = generateEncryptionKey();
      const encPath = path.join(dir, 'tampered.enc');
      await encryptStreamToFile(Readable.from([Buffer.from('secret')]), encPath, key);
      const blob = fs.readFileSync(encPath);
      blob[blob.length - 1] ^= 0xff;
      fs.writeFileSync(encPath, blob);

      const outPath = path.join(dir, 'out.txt');
      await expect(decryptFileToFile(encPath, outPath, key)).rejects.toThrow();
      expect(fs.existsSync(outPath)).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
