// S9 P0: chat strings (plan §7 P0). Arabic and English carry the same keys under mobile.chat, every
// string is non-empty, both languages use the same placeholders, and the error messages the chat
// shows come from the shared `errors` namespace (no copy under mobile.chat).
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

const CHAT_KEYS = [
  'open',
  'title',
  'typeReport',
  'anonymityBanner',
  'today',
  'yesterday',
  'placeholder',
  'send',
  'sending',
  'fromOperations',
  'fromYou',
  'counter',
  'newMessages',
  'loading',
  'loadingOlder',
  'empty',
  'loadError',
  'retry',
  'notFound',
  'invalidLink',
  'closed',
  'uncertain',
  // P3: older page and catch-up failures.
  'olderError',
  'refreshError',
] as const;

const ar = leaves(resources.ar.mobile.chat as unknown as Tree);
const en = leaves(resources.en.mobile.chat as unknown as Tree);

describe('S9 chat strings', () => {
  it('FR-025 NFR-022 every chat string exists and is non-empty in Arabic and English', () => {
    for (const strings of [ar, en]) {
      for (const key of CHAT_KEYS) {
        expect(typeof strings[key]).toBe('string');
        expect(strings[key]?.trim()).not.toBe('');
      }
    }
  });

  it('FR-025 NFR-022 Arabic and English have the same chat keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort());
  });

  it('FR-025 NFR-022 both languages use the same placeholders', () => {
    for (const key of Object.keys(ar)) {
      expect([key, placeholders(en[key] ?? '')]).toEqual([key, placeholders(ar[key] ?? '')]);
    }
  });

  it('FR-025 Q8 the header type line takes the report type name', () => {
    expect(ar.typeReport).toContain('{{type}}');
    expect(en.typeReport).toContain('{{type}}');
  });

  it('FR-025 FR-009 the anonymity banner names the reporter as the operations room sees it', () => {
    expect(ar.anonymityBanner).toContain('مبلّغ مجهول');
    expect(en.anonymityBanner).toContain('Anonymous Reporter');
  });

  it('FR-025 D-18 the closed-report and rate-limit messages the chat uses are in the errors namespace', () => {
    for (const lang of ['ar', 'en'] as const) {
      expect(resources[lang].errors.report_closed.trim()).not.toBe('');
      expect(resources[lang].errors.rate_limited.trim()).not.toBe('');
      expect(resources[lang].mobile.errors.rateLimitedRetry).toContain('{{seconds}}');
    }
  });
});
