import { describe, expect, it } from 'vitest';
import { decryptBuffer, encryptBuffer, generateEncryptionKey, parseEncryptionKey } from '../src/core/crypto.js';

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
