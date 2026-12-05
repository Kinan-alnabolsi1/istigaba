// S3 P4: pure helpers of the my-reports feature (FR-010).
import { serializeQuery } from '../src/features/my-reports/api/myReports.api';
import {
  forwardStatuses,
  formatDay,
  formatTime,
  isSameDay,
  shortId,
  sortTimeline,
} from '../src/features/my-reports/format';

describe('FR-010 my reports helpers', () => {
  it('FR-010 the status filter is sent comma-separated (style form, explode false)', () => {
    expect(
      serializeQuery({
        status: ['received', 'closed'],
        sort: '-created_at',
        page: 2,
        per_page: 20,
      }),
    ).toBe('status=received,closed&sort=-created_at&page=2&per_page=20');
    expect(serializeQuery({ page: 1, status: undefined })).toBe('page=1');
  });

  it('FR-010 the short id is the first 8 characters of the UUID in upper case', () => {
    expect(shortId('0b9f2c4a-1111-4222-8333-444455556666')).toBe('0B9F2C4A');
  });

  it('FR-010 dates use Latin digits in both languages, times are 24 h', () => {
    const iso = '2026-11-12T10:05:00Z';
    const local = new Date(iso);
    const hh = String(local.getHours()).padStart(2, '0');
    const mm = String(local.getMinutes()).padStart(2, '0');

    expect(formatTime(iso, 'en')).toBe(`${hh}:${mm}`);
    expect(formatTime(iso, 'ar')).toBe(`${hh}:${mm}`);
    expect(formatDay(iso, 'en', new Date('2026-12-06T12:00:00Z'))).toMatch(/^\d{1,2} Nov$/);
    expect(formatDay(iso, 'ar', new Date('2026-12-06T12:00:00Z'))).toMatch(/^\d{1,2} \D+$/);
    // Another year adds the year.
    expect(formatDay(iso, 'en', new Date('2027-01-02T12:00:00Z'))).toMatch(/^\d{1,2} Nov 2026$/);
    expect(isSameDay(new Date(iso), new Date(iso))).toBe(true);
  });

  it('FR-010 the timeline is ordered by time and the forward states follow the current one', () => {
    expect(
      sortTimeline([
        { status: 'assigned', changed_at: '2026-11-16T10:45:00Z' },
        { status: 'received', changed_at: '2026-11-16T10:42:00Z' },
      ]).map((e) => e.status),
    ).toEqual(['received', 'assigned']);
    expect(forwardStatuses('on_site')).toEqual(['mission_completed', 'closed']);
    expect(forwardStatuses('closed')).toEqual([]);
  });
});
