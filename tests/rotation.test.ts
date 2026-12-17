import { describe, expect, it } from 'vitest';
import { isoStamp, parseBackupObjectKey, planRotation, tierKeysFor } from '../src/core/rotation.js';

describe('core/rotation (GFS & multi-projets)', () => {
  it('formate un horodatage UTC YYYYMMDD-HHMM', () => {
    const d = new Date('2026-12-16T03:05:00Z');
    expect(isoStamp(d)).toBe('20261216-0305');
  });

  it('génère daily seul en semaine', () => {
    // 2026-12-16 est un mercredi
    const d = new Date('2026-12-16T03:00:00Z');
    const keys = tierKeysFor(d, '20261216-0300', 'mon-saas', 'database', 'dump');
    expect(keys).toEqual({
      daily: 'backups/mon-saas/database/daily/db-20261216-0300.dump.gz.enc'
    });
  });

  it('génère daily + weekly le dimanche', () => {
    // 2026-12-13 est le 2e dimanche de décembre
    const d = new Date('2026-12-13T03:00:00Z');
    const keys = tierKeysFor(d, '20261213-0300', 'mon-saas', 'site', 'tar');
    expect(keys).toEqual({
      daily: 'backups/mon-saas/site/daily/site-20261213-0300.tar.gz.enc',
      weekly: 'backups/mon-saas/site/weekly/site-20261213-0300.tar.gz.enc'
    });
  });

  it('génère daily + weekly + monthly le 1er dimanche du mois', () => {
    // 2026-12-06 est le 1er dimanche de décembre
    const d = new Date('2026-12-06T03:00:00Z');
    const keys = tierKeysFor(d, '20261206-0300', 'mon-saas', 'database', 'sqlite');
    expect(keys.monthly).toBe('backups/mon-saas/database/monthly/db-20261206-0300.sqlite.gz.enc');
  });

  it('parse et planifie la rotation GFS en conservant les plus récents', () => {
    const keys = [
      'backups/mon-saas/database/daily/db-20261201-0300.sqlite.gz.enc',
      'backups/mon-saas/database/daily/db-20261202-0300.sqlite.gz.enc',
      'backups/mon-saas/database/daily/db-20261203-0300.sqlite.gz.enc',
      'backups/mon-saas/database/daily/db-20261204-0300.sqlite.gz.enc',
      'backups/autre-projet/database/daily/db-20261201-0300.sqlite.gz.enc'
    ];

    expect(parseBackupObjectKey(keys[0], 'mon-saas', 'database')).not.toBeNull();
    expect(parseBackupObjectKey(keys[4], 'mon-saas', 'database')).toBeNull();

    const deletions = planRotation(keys, 'mon-saas', 'database', { daily: 2, weekly: 4, monthly: 3 });
    expect(deletions.map((d) => d.stamp)).toEqual(['20261202-0300', '20261201-0300']);
  });
});
