import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';

type ReportStatus = Schema<'ReportStatus'>;
type ReportSource = Schema<'ReportSource'>;

// `satisfies Record<…>` makes tsc fail when the contract adds or renames a status or source.
const STATUSES = {
  received: true,
  under_review: true,
  assigned: true,
  en_route: true,
  on_site: true,
  mission_completed: true,
  closed: true,
} satisfies Record<ReportStatus, true>;
const SOURCES = { sos: true, manual: true, ai_bot: true } satisfies Record<ReportSource, true>;

// SRS FR-010 / section 7 wording.
const SRS_ARABIC: Record<ReportStatus, string> = {
  received: 'استُلم',
  under_review: 'قيد المراجعة',
  assigned: 'حُوّل إلى وحدة',
  en_route: 'الوحدة في الطريق',
  on_site: 'في الموقع',
  mission_completed: 'اكتملت المهمة',
  closed: 'أُغلق',
};

type Tree = { [key: string]: string | Tree };
function at(tree: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node as Tree | undefined)?.[key], tree);
}

describe('S3 report strings', () => {
  it('FR-010 NFR-022 every report status has a shared label in Arabic and English', () => {
    for (const status of Object.keys(STATUSES) as ReportStatus[]) {
      expect(at(resources.ar, `reports.status.${status}`)).toBe(SRS_ARABIC[status]);
      const en = at(resources.en, `reports.status.${status}`);
      expect(typeof en).toBe('string');
      expect((en as string).trim()).not.toBe('');
    }
  });

  it('FR-010 NFR-022 every report source has a mobile label in Arabic and English', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const source of Object.keys(SOURCES)) {
        expect(typeof at(resources[lang], `mobile.reports.source.${source}`)).toBe('string');
      }
    }
  });

  it('FR-007 NFR-022 permission explanations exist for location, media and microphone', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const kind of ['location', 'media', 'microphone']) {
        expect(typeof at(resources[lang], `mobile.permissions.${kind}.title`)).toBe('string');
        expect(typeof at(resources[lang], `mobile.permissions.${kind}.body`)).toBe('string');
        expect(typeof at(resources[lang], `mobile.permissions.${kind}.denied`)).toBe('string');
      }
    }
  });

  it('FR-009 NFR-022 the anonymous note says the GPS point is the incident location', () => {
    expect(at(resources.en, 'mobile.reports.form.anonymousLocationNote')).toMatch(
      /incident location/i,
    );
    expect(at(resources.ar, 'mobile.reports.form.anonymousLocationNote')).toMatch(/موقع الحادثة/);
  });
});
