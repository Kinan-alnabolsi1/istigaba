// S10 P0: area alerts strings (plan P0-10). Arabic and English carry the same keys under
// mobile.areaAlerts and mobile.tabs.alerts, every string is non-empty, placeholders match, and the
// home card copy is the design 01 copy.
import { resources } from '@istigaba/i18n';

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((all, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string'
      ? { ...all, [path]: value }
      : { ...all, ...leaves(value, path) };
  }, {});
}

const placeholders = (text: string) => (text.match(/\{\{\s*\w+\s*\}\}/g) ?? []).sort();

const KEYS = [
  'homeTitle',
  'homeBody',
  'homeUnread_zero',
  'homeUnread_one',
  'homeUnread_two',
  'homeUnread_few',
  'homeUnread_many',
  'homeUnread_other',
  'badgeMax',
  'title',
  'kind',
  'cardLabel',
  'cardHint',
  'detailTitle',
  'sentAt',
  'radius',
  'radiusM',
  'radiusKm',
  'whyNote',
  'loading',
  'loadingMore',
  'emptyTitle',
  'emptyBody',
  'loadError',
  'refreshError',
  'moreError',
  'notFound',
  'backToList',
  'consentOff',
  'turnOn',
  'permissionNeeded',
  'allow',
  'permissionBlocked',
] as const;

const ar = leaves(resources.ar.mobile.areaAlerts as unknown as Tree);
const en = leaves(resources.en.mobile.areaAlerts as unknown as Tree);

describe('S10 area alerts strings', () => {
  it('FR-012 NFR-022 every area alerts string exists and is non-empty in Arabic and English', () => {
    for (const strings of [ar, en]) {
      for (const key of KEYS) {
        expect([key, typeof strings[key]]).toEqual([key, 'string']);
        expect(strings[key]?.trim()).not.toBe('');
      }
    }
  });

  it('FR-012 NFR-022 Arabic and English have the same keys (no extra, no missing)', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort());
    expect(Object.keys(ar).sort()).toEqual([...KEYS].sort());
  });

  it('FR-012 NFR-022 both languages use the same placeholders', () => {
    // Arabic zero/one/two plural forms name the number in words ("تنبيه واحد", "تنبيهان"), as the
    // bell does (mobile.notifications.bell_*), so they are checked separately below.
    const wordForms = /_(zero|one|two)$/;
    for (const key of Object.keys(ar).filter((k) => !wordForms.test(k))) {
      expect([key, placeholders(en[key] ?? '')]).toEqual([key, placeholders(ar[key] ?? '')]);
    }
  });

  it('FR-005 NFR-022 the unread plural forms: number forms carry {{count}}, Arabic word forms none', () => {
    for (const form of ['few', 'many', 'other'] as const) {
      expect(ar[`homeUnread_${form}`]).toContain('{{count}}');
      expect(en[`homeUnread_${form}`]).toContain('{{count}}');
    }
    for (const form of ['zero', 'one', 'two'] as const) {
      expect(placeholders(ar[`homeUnread_${form}`] ?? '')).toEqual([]);
    }
    expect(en.homeUnread_one).toContain('{{count}}');
  });

  it('FR-012 NFR-022 the Alerts tab label exists in both languages (owner Q10)', () => {
    expect(resources.ar.mobile.tabs.alerts).toBe('التنبيهات');
    expect(resources.en.mobile.tabs.alerts).toBe('Alerts');
  });

  it('FR-005 NFR-022 the home card uses the design 01 copy', () => {
    expect(ar.homeTitle).toBe('تنبيهات منطقتي');
    expect(ar.homeBody).toBe('مخاطر قريبة من موقعك');
    expect(en.homeTitle).toBe('My area alerts');
    expect(en.homeBody).toBe('Hazards near your location');
  });

  it('FR-012 the radius and card strings take the values the screens pass', () => {
    for (const strings of [ar, en]) {
      expect(strings.radiusM).toContain('{{value}}');
      expect(strings.radiusKm).toContain('{{value}}');
      expect(strings.radius).toContain('{{radius}}');
      expect(placeholders(strings.cardLabel ?? '')).toEqual(['{{time}}', '{{title}}']);
    }
  });
});
