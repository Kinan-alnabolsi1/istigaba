import { resources } from '@istigaba/i18n';
import i18next, { type TFunction } from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { formatLastSeen } from '../src/features/dispatch/lib/lastSeen';

// FR-021: when a unit last sent its location (design p06/p09 "location updated"). Local wall time.
const NOW = new Date(2026, 11, 11, 16, 7, 0); // 11 Dec 2026, 16:07 local
const at = (d: number, h: number, m: number, s = 0) => new Date(2026, 11, d, h, m, s).toISOString();

let ar: TFunction;
let en: TFunction;
beforeAll(async () => {
  const make = async (lng: 'ar' | 'en') => {
    const instance = i18next.createInstance();
    await instance.init({
      resources,
      lng,
      defaultNS: 'common',
      interpolation: { escapeValue: false },
    });
    return instance.t;
  };
  ar = await make('ar');
  en = await make('en');
});

describe('FR-021 last-seen display of a unit location', () => {
  it('FR-021 under a minute (and clock skew into the future) is "just now"', () => {
    expect(formatLastSeen(at(11, 16, 6, 30), en, 'en', NOW)).toBe('Just now');
    expect(formatLastSeen(at(11, 16, 8), en, 'en', NOW)).toBe('Just now');
    expect(formatLastSeen(at(11, 16, 6, 30), ar, 'ar', NOW)).toBe('الآن');
  });

  it('FR-021 NFR-022 a few minutes ago uses the plural forms of each language', () => {
    expect(formatLastSeen(at(11, 16, 6), en, 'en', NOW)).toBe('1 minute ago');
    expect(formatLastSeen(at(11, 16, 2), en, 'en', NOW)).toBe('5 minutes ago');
    expect(formatLastSeen(at(11, 16, 6), ar, 'ar', NOW)).toBe('منذ دقيقة');
    expect(formatLastSeen(at(11, 16, 5), ar, 'ar', NOW)).toBe('منذ دقيقتين');
    expect(formatLastSeen(at(11, 16, 2), ar, 'ar', NOW)).toBe('منذ ٥ دقائق');
    expect(formatLastSeen(at(11, 15, 52), ar, 'ar', NOW)).toBe('منذ ١٥ دقيقة');
    expect(formatLastSeen(at(11, 15, 8), en, 'en', NOW)).toBe('59 minutes ago');
  });

  it('FR-021 an hour or more earlier today shows today at HH:mm', () => {
    expect(formatLastSeen(at(11, 9, 5), en, 'en', NOW)).toBe('Today at 09:05');
    expect(formatLastSeen(at(11, 9, 5), ar, 'ar', NOW)).toBe('اليوم ٠٩:٠٥ ص');
  });

  it('FR-021 the previous calendar day shows yesterday at HH:mm, also just after midnight', () => {
    expect(formatLastSeen(at(10, 20, 19), en, 'en', NOW)).toBe('Yesterday at 20:19');
    expect(formatLastSeen(at(10, 20, 19), ar, 'ar', NOW)).toBe('أمس ٠٨:١٩ م');
    const justAfterMidnight = new Date(2026, 11, 11, 0, 30);
    expect(formatLastSeen(at(10, 23, 50), en, 'en', justAfterMidnight)).toBe('40 minutes ago');
    expect(formatLastSeen(at(10, 22, 0), en, 'en', justAfterMidnight)).toBe('Yesterday at 22:00');
  });

  it('FR-021 older times show the date and the time', () => {
    expect(formatLastSeen(at(7, 17, 19), en, 'en', NOW)).toBe('7 Dec 2026, 17:19');
    const arabic = formatLastSeen(at(7, 17, 19), ar, 'ar', NOW);
    expect(arabic).toContain('٢٠٢٦');
    expect(arabic).toContain('٥:١٩');
    expect(arabic).not.toMatch(/[0-9]/);
  });

  it('FR-021 a missing or invalid time reads as never', () => {
    expect(formatLastSeen(null, en, 'en', NOW)).toBe('Never');
    expect(formatLastSeen('not a date', ar, 'ar', NOW)).toBe('لم يُرسل');
  });
});
