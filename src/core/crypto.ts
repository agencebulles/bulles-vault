/**
 * Chiffrement AES-256-GCM côté client (Zero-Knowledge Cloud).
 * Format binaire : `ABK1` (4 octets) | IV (12 octets) | AuthTag (16 octets) | Ciphertext.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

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
