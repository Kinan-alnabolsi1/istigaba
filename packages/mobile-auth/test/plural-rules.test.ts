// Intl.PluralRules fallback for Hermes (S5 P2 device finding): Hermes has Intl but no PluralRules,
// so i18next picked the "other" form for every count. Node has full ICU, so the fallback is checked
// against the real rules here.
import { afterEach, describe, expect, it } from 'vitest';
import { FallbackPluralRules, installPluralRules } from '../src/plural-rules';

type IntlWithRules = { PluralRules?: unknown };
const intl = Intl as unknown as IntlWithRules;
const NativePluralRules = Intl.PluralRules;

afterEach(() => {
  intl.PluralRules = NativePluralRules;
});

const COUNTS = [
  ...Array.from({ length: 1201 }, (_, n) => n),
  -1,
  -2,
  -5,
  -11,
  1.5,
  2.5,
  0.5,
  10.25,
];

describe('NFR-022 FR-006 plural rules fallback (ar, en)', () => {
  it.each(['ar', 'en'] as const)(
    'NFR-022 cardinal %s matches the ICU rules for 0..1200, negatives and fractions',
    (locale) => {
      const native = new NativePluralRules(locale);
      const fallback = new FallbackPluralRules(locale);
      for (const n of COUNTS) expect([n, fallback.select(n)]).toEqual([n, native.select(n)]);
    },
  );

  it.each(['ar', 'en'] as const)(
    'NFR-022 ordinal %s matches the ICU rules for 0..1200',
    (locale) => {
      const native = new NativePluralRules(locale, { type: 'ordinal' });
      const fallback = new FallbackPluralRules(locale, { type: 'ordinal' });
      for (let n = 0; n <= 1200; n += 1) {
        expect([n, fallback.select(n)]).toEqual([n, native.select(n)]);
      }
    },
  );

  it.each([
    ['ar', 'cardinal'],
    ['en', 'cardinal'],
    ['ar', 'ordinal'],
    ['en', 'ordinal'],
  ] as const)('NFR-022 %s %s lists the same plural categories as ICU', (locale, type) => {
    const native = new NativePluralRules(locale, { type }).resolvedOptions();
    const fallback = new FallbackPluralRules(locale, { type }).resolvedOptions();
    expect([...fallback.pluralCategories].sort()).toEqual([...native.pluralCategories].sort());
    expect(fallback).toMatchObject({ locale, type });
  });

  it('NFR-022 resolvedOptions returns a fresh categories array (i18next sorts it in place)', () => {
    const rules = new FallbackPluralRules('ar');
    rules.resolvedOptions().pluralCategories.reverse();
    expect(rules.resolvedOptions().pluralCategories).toEqual([
      'zero',
      'one',
      'two',
      'few',
      'many',
      'other',
    ]);
  });

  it('NFR-022 regional codes use their language (ar-SY → ar); unknown languages use English', () => {
    expect(new FallbackPluralRules('ar-SY').select(4)).toBe('few');
    expect(new FallbackPluralRules(['ar_EG']).resolvedOptions().locale).toBe('ar');
    expect(new FallbackPluralRules('fr').resolvedOptions().locale).toBe('en');
    expect(new FallbackPluralRules().select(1)).toBe('one');
    expect(FallbackPluralRules.supportedLocalesOf(['ar-SY', 'fr', 'en'])).toEqual(['ar-SY', 'en']);
  });

  it('NFR-022 installPluralRules adds the fallback only when Intl.PluralRules is missing', () => {
    expect(installPluralRules()).toBe(false);
    expect(Intl.PluralRules).toBe(NativePluralRules);

    delete intl.PluralRules;
    expect(installPluralRules()).toBe(true);
    expect(Intl.PluralRules).toBe(FallbackPluralRules);
    expect(new Intl.PluralRules('ar').select(4)).toBe('few');
    expect(installPluralRules()).toBe(false);
  });
});
