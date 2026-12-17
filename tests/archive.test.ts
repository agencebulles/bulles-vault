import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendAuditLog } from '../src/cli/audit.js';
import {
  assertSafeTarGz,
  createTarGz,
  DEFAULT_GZIP_LEVEL,
  extractTarGz,
  getGzipLevel,
  verifyTarGz
} from '../src/core/archive.js';

function tarHeader(name: string, size: number, typeflag = '0', linkname = ''): Buffer {
  const buf = Buffer.alloc(512);
  buf.write(name, 0, 100, 'utf8');
  buf.write('0000644\0', 100, 8);
  buf.write('0000000\0', 108, 8);
  buf.write('0000000\0', 116, 8);
  buf.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12);
  buf.write('00000000000\0', 136, 12);
  buf.write('        ', 148, 8);
  buf.write(typeflag, 156, 1);
  buf.write(linkname, 157, 100);
  buf.write('ustar\0', 257, 6);
  buf.write('00', 263, 2);
  let sum = 0;
  for (const b of buf) sum += b;
  buf.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8);
  return buf;
}

function makeTarGz(entries: Array<{ name: string; content?: string; type?: string; linkname?: string }>): Buffer {
  const chunks: Buffer[] = [];
  for (const entry of entries) {
    const content = Buffer.from(entry.content ?? '', 'utf8');
    chunks.push(tarHeader(entry.name, content.length, entry.type ?? '0', entry.linkname ?? ''));
    if (content.length > 0) {
      chunks.push(content);
      const pad = (512 - (content.length % 512)) % 512;
      if (pad > 0) chunks.push(Buffer.alloc(pad));
    }
  }
  chunks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(chunks));
}

let tmpDir: string;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-archive-'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('core/archive (sûreté tar.gz)', () => {
  it('accepte et extrait une archive saine', () => {
    const tarPath = path.join(tmpDir, 'ok.tar.gz');
    fs.writeFileSync(tarPath, makeTarGz([{ name: 'site/index.html', content: '<h1>ok</h1>' }]));
    expect(verifyTarGz(tarPath)).toBe(1);
    const dest = path.join(tmpDir, 'out');
    extractTarGz(tarPath, dest);
    expect(fs.readFileSync(path.join(dest, 'site/index.html'), 'utf8')).toBe('<h1>ok</h1>');
  });

  it('accepte une archive tar.gz créée par createTarGz', () => {
    const src = path.join(tmpDir, 'src');
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(path.join(src, 'a.txt'), 'hello');
    const tarPath = path.join(tmpDir, 'created.tar.gz');
    createTarGz(tarPath, ['.'], ['node_modules'], src);
    expect(assertSafeTarGz(tarPath).length).toBeGreaterThan(0);
  });

  it('refuse une traversée de chemin (..)', () => {
    const tarPath = path.join(tmpDir, 'evil.tar.gz');
    fs.writeFileSync(tarPath, makeTarGz([{ name: '../evil.txt', content: 'pwn' }]));
    expect(() => assertSafeTarGz(tarPath)).toThrow(/path traversal/);
    expect(() => extractTarGz(tarPath, path.join(tmpDir, 'out'))).toThrow(/path traversal/);
    expect(fs.existsSync(path.join(tmpDir, 'evil.txt'))).toBe(false);
  });

  it('refuse un chemin absolu', () => {
    const tarPath = path.join(tmpDir, 'abs.tar.gz');
    fs.writeFileSync(tarPath, makeTarGz([{ name: '/etc/passwd', content: 'x' }]));
    expect(() => assertSafeTarGz(tarPath)).toThrow(/absolute path/);
  });

  it('refuse un lien symbolique sortant ou remontant', () => {
    const rel = path.join(tmpDir, 'link-rel.tar.gz');
    fs.writeFileSync(rel, makeTarGz([{ name: 'link', type: '2', linkname: '../outside' }]));
    expect(() => assertSafeTarGz(rel)).toThrow(/link pointing outside/);

    const abs = path.join(tmpDir, 'link-abs.tar.gz');
    fs.writeFileSync(abs, makeTarGz([{ name: 'link', type: '2', linkname: '/etc/passwd' }]));
    expect(() => assertSafeTarGz(abs)).toThrow(/absolute or outgoing link/);
  });
});

describe('cli/audit (journal JSONL)', () => {
  it('ajoute des lignes JSON valides et crée le dossier parent', () => {
    const logPath = path.join(tmpDir, 'nested', 'audit.jsonl');
    appendAuditLog(logPath, {
      timestamp: '2026-12-17T10:00:00.000Z',
      project: 'demo',
      tier: 'daily',
      date: '20261217',
      apply: false,
      restoreDir: '/tmp/restore',
      entries: ['db=20261217-0300 (ok)']
    });
    appendAuditLog(logPath, {
      timestamp: '2026-12-17T11:00:00.000Z',
      project: 'demo',
      tier: 'weekly',
      date: null,
      apply: true,
      restoreDir: '/tmp/restore2',
      entries: []
    });
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]).tier).toBe('daily');
    expect(JSON.parse(lines[1]).apply).toBe(true);
  });
});

describe('core/archive (niveau gzip configurable)', () => {
  it('utilise 6 par défaut et accepte 1-9', () => {
    vi.stubEnv('VAULT_GZIP_LEVEL', '');
    expect(getGzipLevel()).toBe(DEFAULT_GZIP_LEVEL);
    vi.stubEnv('VAULT_GZIP_LEVEL', '9');
    expect(getGzipLevel()).toBe(9);
    vi.stubEnv('VAULT_GZIP_LEVEL', '1');
    expect(getGzipLevel()).toBe(1);
  });

  it('rejette une valeur invalide', () => {
    vi.stubEnv('VAULT_GZIP_LEVEL', '0');
    expect(() => getGzipLevel()).toThrow(/Invalid VAULT_GZIP_LEVEL/);
    vi.stubEnv('VAULT_GZIP_LEVEL', 'abc');
    expect(() => getGzipLevel()).toThrow(/Invalid VAULT_GZIP_LEVEL/);
  });
});
