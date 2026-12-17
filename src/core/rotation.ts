/**
 * Rotation GFS (Grandfather-Father-Son) configurable et nommage des clés S3/R2.
 * Format : `<prefix><project>/<kind>/{daily|weekly|monthly}/<db|site>-YYYYMMDD-HHMM.<ext>.enc`.
 */

export type BackupTier = 'daily' | 'weekly' | 'monthly';
export type BackupKind = 'database' | 'site';

export interface RetentionLimits {
  daily: number;
  weekly: number;
  monthly: number;
}

export interface BackupRef {
  key: string;
  project: string;
  kind: BackupKind;
  tier: BackupTier;
  /** Date au format YYYYMMDD (UTC). */
  date: string;
  /** Horodatage complet YYYYMMDD-HHMM (UTC). */
  stamp: string;
  /** Extension de l'archive décompressée (ex. sqlite, dump, sql, tar). */
  ext: string;
}

export const DEFAULT_RETENTION: RetentionLimits = {
  daily: 7,
  weekly: 4,
  monthly: 3
};

/** Normalise un préfixe S3 (vide ou terminé par `/`). */
export function normalizePrefix(prefix = 'backups/'): string {
  const clean = prefix.replace(/^\/+/, '').replace(/\/+$/, '');
  return clean ? `${clean}/` : '';
}

/** Horodatage UTC `YYYYMMDD-HHMM`. */
export function isoStamp(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}-${p(now.getUTCHours())}${p(now.getUTCMinutes())}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Parse une clé d'objet S3 appartenant au projet et au type donnés. */
export function parseBackupObjectKey(
  key: string,
  project: string,
  kind?: BackupKind,
  prefix = 'backups/'
): BackupRef | null {
  const normPrefix = normalizePrefix(prefix);
  const kindPattern = kind ? escapeRegex(kind) : '(database|site)';
  const re = new RegExp(
    `^${escapeRegex(normPrefix)}${escapeRegex(project)}/${kindPattern}/(daily|weekly|monthly)/(db|site)-(\\d{8}-\\d{4})\\.([a-z0-9]+)\\.gz\\.enc$`
  );
  const m = key.match(re);
  if (!m) return null;

  const parsedKind = (kind ?? m[1]) as BackupKind;
  const tier = (kind ? m[1] : m[2]) as BackupTier;
  const filePrefix = kind ? m[2] : m[3];
  const stamp = kind ? m[3] : m[4];
  const ext = kind ? m[4] : m[5];

  if ((parsedKind === 'database' && filePrefix !== 'db') || (parsedKind === 'site' && filePrefix !== 'site')) {
    return null;
  }

  return {
    key,
    project,
    kind: parsedKind,
    tier,
    date: stamp.slice(0, 8),
    stamp,
    ext
  };
}

/**
 * Calcule les clés cibles pour une sauvegarde :
 * - `daily` systématique
 * - `weekly` le dimanche (UTC)
 * - `monthly` le 1er dimanche du mois (UTC)
 */
export function tierKeysFor(
  date: Date,
  stamp: string,
  project: string,
  kind: BackupKind,
  dbExt = 'sqlite',
  prefix = 'backups/'
): { daily: string; weekly?: string; monthly?: string } {
  const normPrefix = normalizePrefix(prefix);
  const filePrefix = kind === 'site' ? 'site' : 'db';
  const ext = kind === 'site' ? 'tar.gz.enc' : `${dbExt}.gz.enc`;
  const base = `${normPrefix}${project}/${kind}`;

  const daily = `${base}/daily/${filePrefix}-${stamp}.${ext}`;
  if (date.getUTCDay() !== 0) return { daily };

  const weekly = `${base}/weekly/${filePrefix}-${stamp}.${ext}`;
  const firstSunday = date.getUTCDate() <= 7;
  if (!firstSunday) return { daily, weekly };

  return {
    daily,
    weekly,
    monthly: `${base}/monthly/${filePrefix}-${stamp}.${ext}`
  };
}

/**
 * Retourne les objets à supprimer selon les limites GFS :
 * les plus récents par palier sont conservés.
 */
export function planRotation(
  keys: string[],
  project: string,
  kind: BackupKind,
  limits: RetentionLimits = DEFAULT_RETENTION,
  prefix = 'backups/'
): BackupRef[] {
  const byTier: Record<BackupTier, BackupRef[]> = { daily: [], weekly: [], monthly: [] };

  for (const key of keys) {
    const ref = parseBackupObjectKey(key, project, kind, prefix);
    if (ref) byTier[ref.tier].push(ref);
  }

  const deletions: BackupRef[] = [];
  for (const tier of ['daily', 'weekly', 'monthly'] as BackupTier[]) {
    const sorted = byTier[tier].sort((a, b) => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0));
    deletions.push(...sorted.slice(limits[tier]));
  }
  return deletions;
}
