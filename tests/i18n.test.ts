import { describe, expect, it } from 'vitest';
import { applyLangFlag, getLocale, initLocaleFromEnv, parseLocale, setLocale, t } from '../src/i18n.js';

describe('i18n (catalogue EN/FR)', () => {
  it('détecte les locales valides', () => {
    expect(parseLocale('en')).toBe('en');
    expect(parseLocale('FR')).toBe('fr');
    expect(parseLocale(' fr ')).toBe('fr');
    expect(parseLocale('de')).toBeNull();
    expect(parseLocale(undefined)).toBeNull();
  });

  it('interpole les variables et bascule en français', () => {
    setLocale('en');
    expect(t('backup.planTitle', { project: 'demo', stamp: '20261217-0300' })).toBe(
      'Backup plan (dry-run) [demo] → 20261217-0300'
    );
    setLocale('fr');
    expect(t('backup.planTitle', { project: 'demo', stamp: '20261217-0300' })).toBe(
      'Plan de sauvegarde (dry-run) [demo] → 20261217-0300'
    );
    setLocale('en');
  });

  it('extrait --lang et retire le drapeau des arguments', () => {
    expect(applyLangFlag(['backup', '--lang', 'fr', '--ci'])).toEqual(['backup', '--ci']);
    expect(getLocale()).toBe('fr');
    expect(applyLangFlag(['--lang=en', 'list'])).toEqual(['list']);
    expect(getLocale()).toBe('en');
  });

  it('lit VAULT_LANG sans écraser une locale déjà définie par --lang', () => {
    setLocale('en');
    process.env.VAULT_LANG = 'fr';
    try {
      initLocaleFromEnv();
      expect(getLocale()).toBe('fr');
    } finally {
      delete process.env.VAULT_LANG;
      setLocale('en');
    }
  });
});
