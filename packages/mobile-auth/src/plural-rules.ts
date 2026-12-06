// Intl.PluralRules fallback for the two app languages (ar, en). Hermes (React Native's engine) has
// Intl but no Intl.PluralRules, so i18next fell back to one/other and Arabic lost its "two" and
// "few" forms ("4 ثانية" instead of "4 ثوانٍ"). The rules are CLDR's, checked against Node's ICU in
// test/plural-rules.test.ts. Installed only when the engine has no PluralRules of its own.

type Category = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';
type Language = 'ar' | 'en';
type RuleType = 'cardinal' | 'ordinal';

const CATEGORIES: Record<Language, Record<RuleType, readonly Category[]>> = {
  ar: { cardinal: ['zero', 'one', 'two', 'few', 'many', 'other'], ordinal: ['other'] },
  en: { cardinal: ['one', 'other'], ordinal: ['one', 'two', 'few', 'other'] },
};

function arabicCardinal(n: number): Category {
  if (!Number.isInteger(n)) return 'other';
  const mod100 = n % 100;
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  if (mod100 >= 3 && mod100 <= 10) return 'few';
  if (mod100 >= 11 && mod100 <= 99) return 'many';
  return 'other';
}

function englishOrdinal(n: number): Category {
  if (!Number.isInteger(n)) return 'other';
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 === 2 && mod100 !== 12) return 'two';
  if (mod10 === 3 && mod100 !== 13) return 'few';
  return 'other';
}

const RULES: Record<Language, Record<RuleType, (n: number) => Category>> = {
  ar: { cardinal: arabicCardinal, ordinal: () => 'other' },
  en: { cardinal: (n) => (n === 1 ? 'one' : 'other'), ordinal: englishOrdinal },
};

function languageOf(locale: string): Language | null {
  const base = locale.toLowerCase().split(/[-_]/)[0];
  return base === 'ar' || base === 'en' ? base : null;
}

function toList(locales?: string | readonly string[]): readonly string[] {
  if (locales === undefined) return [];
  return typeof locales === 'string' ? [locales] : locales;
}

/** The subset of Intl.PluralRules that i18next uses, for ar and en (anything else uses en). */
export class FallbackPluralRules {
  private readonly language: Language;
  private readonly type: RuleType;

  constructor(locales?: string | readonly string[], options?: { type?: RuleType }) {
    this.language =
      toList(locales)
        .map(languageOf)
        .find((l) => l !== null) ?? 'en';
    this.type = options?.type === 'ordinal' ? 'ordinal' : 'cardinal';
  }

  select(count: number): Category {
    return RULES[this.language][this.type](Math.abs(Number(count)));
  }

  resolvedOptions(): { locale: Language; type: RuleType; pluralCategories: Category[] } {
    return {
      locale: this.language,
      type: this.type,
      // A new array each time: i18next sorts it in place.
      pluralCategories: [...CATEGORIES[this.language][this.type]],
    };
  }

  static supportedLocalesOf(locales?: string | readonly string[]): string[] {
    return toList(locales).filter((locale) => languageOf(locale) !== null);
  }
}

/**
 * Puts `FallbackPluralRules` on `Intl.PluralRules` when the engine has none (Hermes). Call it before
 * i18next is initialised. Returns true when it installed the fallback.
 */
export function installPluralRules(): boolean {
  const intl = (globalThis as { Intl?: { PluralRules?: unknown } }).Intl;
  if (!intl || typeof intl.PluralRules === 'function') return false;
  intl.PluralRules = FallbackPluralRules;
  return true;
}
