import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../translations';

function collectStrings(obj: unknown, prefix = ''): Array<{ key: string; value: string }> {
  const out: Array<{ key: string; value: string }> = [];
  if (typeof obj === 'string') {
    out.push({ key: prefix, value: obj });
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const nextPrefix = prefix ? `${prefix}.${k}` : k;
      out.push(...collectStrings(v, nextPrefix));
    }
  }
  return out;
}

function collectKeyShape(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [prefix];
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextPrefix = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') {
      keys.push(...collectKeyShape(v, nextPrefix));
    } else {
      keys.push(nextPrefix);
    }
  }
  return keys.sort();
}

describe('translations', () => {
  it('keeps identical key structure in es and en bundles', () => {
    expect(collectKeyShape(TRANSLATIONS.en)).toEqual(collectKeyShape(TRANSLATIONS.es));
  });

  it('has no empty strings and no explicit KDP / Kawai brand references', () => {
    for (const lang of ['es', 'en'] as const) {
      const entries = collectStrings(TRANSLATIONS[lang]);
      expect(entries.length).toBeGreaterThan(50);
      for (const { key, value } of entries) {
        expect(value.trim().length, `empty string at ${lang}.${key}`).toBeGreaterThan(0);
        expect(value, `unexpected brand mention at ${lang}.${key}`).not.toMatch(/kawai|kdp/i);
      }
    }
  });
});
