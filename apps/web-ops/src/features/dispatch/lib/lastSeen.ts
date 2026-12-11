// "Location updated" for a field unit (FR-021, design p06/p09): just now, N minutes ago, today at HH:mm,
// yesterday at HH:mm, or the date and time. Local wall time, the console's locales (ar-SY Arabic digits,
// en-GB 24 h), plural forms from @istigaba/i18n. Pure: `now` is a parameter so tests pin the clock.
import type { TFunction } from 'i18next';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function locale(language: string): string {
  return language === 'ar' ? 'ar-SY' : 'en-GB';
}

function clock(date: Date, language: string): string {
  return new Intl.DateTimeFormat(locale(language), { hour: '2-digit', minute: '2-digit' }).format(
    date,
  );
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatLastSeen(
  iso: string | null | undefined,
  t: TFunction,
  language: string,
  now: Date = new Date(),
): string {
  const seen = iso ? new Date(iso) : null;
  if (!seen || Number.isNaN(seen.getTime())) return t('web:ops.lastSeen.never');

  const elapsed = now.getTime() - seen.getTime();
  // Under a minute, or a unit clock slightly ahead of ours.
  if (elapsed < MINUTE) return t('web:ops.lastSeen.justNow');
  if (elapsed < HOUR) {
    const minutes = Math.floor(elapsed / MINUTE);
    return t('web:ops.lastSeen.minutesAgo', {
      count: minutes,
      n: new Intl.NumberFormat(locale(language)).format(minutes),
    });
  }

  const today = startOfDay(now);
  const day = startOfDay(seen);
  if (day === today) return t('web:ops.lastSeen.today', { time: clock(seen, language) });
  if (day === startOfDay(new Date(today - 1))) {
    return t('web:ops.lastSeen.yesterday', { time: clock(seen, language) });
  }
  return new Intl.DateTimeFormat(locale(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(seen);
}
