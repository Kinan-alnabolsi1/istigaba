// S5 P1: SOS strings (docs/plans/S5-mobile.md §E). Arabic and English carry the same keys, plural
// "seconds" has every Arabic plural form, and the countdown length is never written into the copy.
import { namespaces, resources } from '@istigaba/i18n';
import i18n from 'i18next';

type Tree = { [key: string]: string | Tree };
function at(tree: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node as Tree | undefined)?.[key], tree);
}

const SOS_KEYS = [
  'home.title',
  'home.hint',
  'countdown.label',
  'countdown.heading',
  'countdown.note',
  'countdown.cancel',
  'countdown.cancelNote',
  'countdown.sending',
  'countdown.a11yStart',
  'location.locating',
  'location.found',
  'location.off',
  'location.unavailable',
  'location.withoutLocation',
  'sent.header',
  'sent.title',
  'sent.body',
  'sent.locationSent',
  'sent.noLocation',
  'sent.track',
  'errors.offline',
  'errors.failed',
  'errors.retry',
  'errors.backHome',
] as const;

const PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;

describe('S5 SOS strings', () => {
  it('FR-006 NFR-022 every SOS string exists and is non-empty in Arabic and English', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const key of SOS_KEYS) {
        const value = at(resources[lang], `mobile.sos.${key}`);
        expect(typeof value).toBe('string');
        expect((value as string).trim()).not.toBe('');
      }
    }
  });

  it('NFR-022 "seconds" has every Arabic plural form in both languages', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const form of PLURAL_FORMS) {
        expect(typeof at(resources[lang], `mobile.sos.countdown.seconds_${form}`)).toBe('string');
      }
    }
  });

  it('FR-006 FR-036 the countdown length comes from the setting, never fixed in the copy', async () => {
    const t = await i18n
      .createInstance()
      .init({ resources, ns: namespaces, lng: 'en', fallbackLng: 'ar' });
    expect(t('mobile:sos.home.body', { count: 12 })).toContain('12');
    for (const lang of ['ar', 'en'] as const) {
      for (const form of PLURAL_FORMS) {
        const body = at(resources[lang], `mobile.sos.home.body_${form}`) as string;
        expect(body).toContain('{{count}}');
        expect(body).not.toMatch(/[0-9٠-٩]/);
      }
    }
  });

  it('FR-006 NFR-011 the 429 message carries the retry time in every plural form', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const form of PLURAL_FORMS) {
        expect(at(resources[lang], `mobile.sos.errors.rateLimited_${form}`)).toContain('{{count}}');
      }
    }
  });

  it('FR-010 NFR-022 an SOS report shows "location attached" or "no location" in both languages', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const key of ['attached', 'none']) {
        expect(typeof at(resources[lang], `mobile.reports.location.${key}`)).toBe('string');
      }
    }
  });
});
