/**
 * Compression gzip niveau 9 et manipulation d'archives tar.gz.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

/** Compresse un buffer en gzip niveau maximal (9). */
export function gzipCompress(input: Buffer): Buffer {
  return gzipSync(input, { level: 9 });
}

/** Décompresse un buffer gzip. */
export function gzipDecompress(input: Buffer): Buffer {
  return gunzipSync(input);
}

/** Crée une archive `.tar.gz` avec exclusions standardisées. */
export function createTarGz(
  outPath: string,
  include: string[],
  exclude: string[],
  cwd = process.cwd()
): void {
  const excludeFlags = exclude.map((pattern) => `--exclude=${pattern}`);
  const targets = include.length > 0 ? include : ['.'];
  execFileSync('tar', ['-czf', outPath, ...excludeFlags, ...targets], {
    cwd,
    stdio: 'pipe'
  });
}

/** Vérifie l'intégrité d'une archive `.tar.gz` via `tar -tzf`. Returns file count. */
export function verifyTarGz(tarPath: string): number {
  const output = execFileSync('tar', ['-tzf', tarPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return output.split('\n').filter((line) => line.trim().length > 0).length;
}

/** Extrait une archive `.tar.gz` dans `destDir`. */
export function extractTarGz(tarPath: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  execFileSync('tar', ['-xzf', tarPath, '-C', destDir], { stdio: 'pipe' });
}
