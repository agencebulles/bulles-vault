/**
 * Compression gzip niveau 9 et manipulation d'archives tar.gz.
 * Validation systématique des entrées (chemins relatifs sûrs, liens internes uniquement)
 * avant toute extraction.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

export const DEFAULT_GZIP_LEVEL = 6;

/** Niveau gzip configurable via VAULT_GZIP_LEVEL (1-9, défaut 6). */
export function getGzipLevel(): number {
  const raw = process.env.VAULT_GZIP_LEVEL;
  if (raw === undefined || raw.trim() === '') return DEFAULT_GZIP_LEVEL;
  const level = Number(raw);
  if (!Number.isInteger(level) || level < 1 || level > 9) {
    throw new Error(`VAULT_GZIP_LEVEL invalide : "${raw}" (entier entre 1 et 9 attendu)`);
  }
  return level;
}

/** Compresse un buffer en gzip niveau maximal (9). */
export function gzipCompress(input: Buffer): Buffer {
  return gzipSync(input, { level: 9 });
}

/** Décompresse un buffer gzip. */
export function gzipDecompress(input: Buffer): Buffer {
  return gunzipSync(input);
}

/** Crée une archive `.tar.gz` avec exclusions standardisées. */
export function createTarGz(outPath: string, include: string[], exclude: string[], cwd = process.cwd()): void {
  const excludeFlags = exclude.map((pattern) => `--exclude=${pattern}`);
  const targets = include.length > 0 ? include : ['.'];
  execFileSync('tar', ['-czf', outPath, ...excludeFlags, ...targets], {
    cwd,
    stdio: 'pipe'
  });
}

/** Liste les noms d'entrées d'une archive `.tar.gz`. */
export function listTarGzEntries(tarPath: string): string[] {
  const output = execFileSync('tar', ['-tzf', tarPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return output.split('\n').filter((line) => line.length > 0);
}

function assertSafeEntryPath(entry: string): void {
  if (entry.includes('\0')) {
    throw new Error(`Archive refusée — nom d'entrée invalide (octet NUL) : ${JSON.stringify(entry)}`);
  }
  if (entry.startsWith('/') || entry.startsWith('\\') || /^[A-Za-z]:/.test(entry)) {
    throw new Error(`Archive refusée — chemin absolu interdit : ${entry}`);
  }
  if (entry.includes('\\')) {
    throw new Error(`Archive refusée — séparateur Windows interdit : ${entry}`);
  }
  if (entry.split('/').some((segment) => segment === '..')) {
    throw new Error(`Archive refusée — traversée de chemin interdite (..) : ${entry}`);
  }
}

function assertSafeLinkTargets(tarPath: string): void {
  const listing = execFileSync('tar', ['-tvzf', tarPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  for (const line of listing.split('\n')) {
    if (!line) continue;
    const type = line[0];
    if (type !== 'l' && type !== 'h') continue;
    const marker = line.includes(' -> ') ? ' -> ' : line.includes(' link to ') ? ' link to ' : null;
    if (!marker) {
      throw new Error(`Archive refusée — lien non analysable : ${line.trim()}`);
    }
    const target = line.slice(line.indexOf(marker) + marker.length).trim();
    if (!target) {
      throw new Error(`Archive refusée — lien sans cible : ${line.trim()}`);
    }
    if (target.startsWith('/') || /^[A-Za-z]:/.test(target) || target.includes('\\')) {
      throw new Error(`Archive refusée — lien sortant ou absolu interdit : ${target}`);
    }
    if (target.split('/').some((segment) => segment === '..')) {
      throw new Error(`Archive refusée — lien remontant l'arborescence interdit : ${target}`);
    }
  }
}

/**
 * Valide qu'une archive `.tar.gz` ne contient ni chemin absolu, ni `..`,
 * ni lien symbolique/dur sortant. Retourne la liste des entrées.
 */
export function assertSafeTarGz(tarPath: string): string[] {
  const entries = listTarGzEntries(tarPath);
  for (const entry of entries) {
    assertSafeEntryPath(entry);
  }
  assertSafeLinkTargets(tarPath);
  return entries;
}

/** Vérifie l'intégrité et la sûreté d'une archive `.tar.gz`. Returns file count. */
export function verifyTarGz(tarPath: string): number {
  return assertSafeTarGz(tarPath).filter((line) => line.trim().length > 0).length;
}

/** Extrait une archive `.tar.gz` dans `destDir` après validation de sûreté. */
export function extractTarGz(tarPath: string, destDir: string): void {
  assertSafeTarGz(tarPath);
  fs.mkdirSync(destDir, { recursive: true });
  execFileSync('tar', ['-xzf', tarPath, '-C', destDir], { stdio: 'pipe' });
}
