// S5 P2 device finding: Hermes has no Intl.PluralRules, so every count used the "other" form. The
// app's i18n init installs the ar/en fallback before i18next starts (packages/mobile-auth).
import { resources } from '@istigaba/i18n';
import type { i18n as I18n } from 'i18next';
import type * as InitModule from '../src/i18n/init';

type IntlWithRules = { PluralRules?: unknown };
const intl = Intl as unknown as IntlWithRules;
const NativePluralRules = Intl.PluralRules;
const fill = (text: string, count: number) => text.replace('{{count}}', String(count));

afterEach(() => {
  intl.PluralRules = NativePluralRules;
});

/** A fresh i18next and init module, as on a device where Intl.PluralRules does not exist. */
function initWithoutPluralRules(language: 'ar' | 'en') {
  delete intl.PluralRules;
  let i18n: I18n | undefined;
  jest.isolateModules(() => {
    const init = require('../src/i18n/init') as typeof InitModule;
    i18n = init.initI18n(language);
  });
  if (!i18n) throw new Error('i18n not initialised');
  return i18n;
}

describe('NFR-022 plurals without Intl.PluralRules (Hermes)', () => {
  it('NFR-022 Arabic picks the right plural form for each count', () => {
    const i18n = initWithoutPluralRules('ar');
    const t = i18n.getFixedT('ar');
    expect(Intl.PluralRules).toBeDefined();
    expect(t('auth:lockedMinutes', { count: 1 })).toBe(
      fill(resources.ar.auth.lockedMinutes_one, 1),
    );
    expect(t('auth:lockedMinutes', { count: 2 })).toBe(
      fill(resources.ar.auth.lockedMinutes_two, 2),
    );
    expect(t('auth:lockedMinutes', { count: 5 })).toBe(
      fill(resources.ar.auth.lockedMinutes_few, 5),
    );
    expect(t('auth:lockedMinutes', { count: 15 })).toBe(
      fill(resources.ar.auth.lockedMinutes_many, 15),
    );
    expect(t('mobile:sos.countdown.seconds', { count: 4 })).toBe(
      resources.ar.mobile.sos.countdown.seconds_few,
    );
    expect(t('mobile:sos.countdown.seconds', { count: 2 })).toBe(
      resources.ar.mobile.sos.countdown.seconds_two,
    );
    expect(t('mobile:sos.countdown.seconds', { count: 11 })).toBe(
      resources.ar.mobile.sos.countdown.seconds_many,
    );
  });

  it('NFR-022 English picks one and other', () => {
    const i18n = initWithoutPluralRules('en');
    const t = i18n.getFixedT('en');
    expect(t('auth:lockedMinutes', { count: 1 })).toBe(
      fill(resources.en.auth.lockedMinutes_one, 1),
    );
    expect(t('auth:lockedMinutes', { count: 3 })).toBe(
      fill(resources.en.auth.lockedMinutes_other, 3),
    );
    expect(t('mobile:sos.countdown.seconds', { count: 1 })).toBe('second');
  });
});
