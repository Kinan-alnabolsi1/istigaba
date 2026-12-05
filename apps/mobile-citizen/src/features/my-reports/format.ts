// Date, id and lifecycle helpers for the my-reports screens. Dates use Latin digits and a 24-hour
// clock in both languages, as in the design pages.
import type { ReportStatus, TimelineEntry } from './api/myReports.api';

export type Lang = 'ar' | 'en';

/** Report lifecycle in order (STATE_TRANSITIONS.md, ReportStatus enum). */
export const REPORT_STATUSES: readonly ReportStatus[] = [
  'received',
  'under_review',
  'assigned',
  'en_route',
  'on_site',
  'mission_completed',
  'closed',
];

/** Every state except `closed`: the "In progress" filter and the home active report. */
export const OPEN_STATUSES: ReportStatus[] = REPORT_STATUSES.filter((s) => s !== 'closed');

const LOCALE: Record<Lang, string> = { ar: 'ar-SY-u-nu-latn', en: 'en-GB' };

export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "22:42". */
export function formatTime(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** "12 Nov", with the year when it is not the current one. */
export function formatDay(iso: string, lang: Lang, now: Date = new Date()): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date);
}

/** Entries ordered by time (stable for equal times). */
export function sortTimeline(timeline: readonly TimelineEntry[]): TimelineEntry[] {
  return [...timeline].sort(
    (a, b) => new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime(),
  );
}

/** States still ahead of `current`; none after `closed`. */
export function forwardStatuses(current: ReportStatus): ReportStatus[] {
  return REPORT_STATUSES.slice(REPORT_STATUSES.indexOf(current) + 1);
}
