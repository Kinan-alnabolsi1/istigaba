// Display helpers. Numbers and times stay in the user's language via Intl.

/** "mm:ss" under an hour, "h:mm:ss" above (design p02/p03). */
export function formatWaiting(seconds: number | undefined): string | null {
  if (seconds === undefined || seconds < 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

export function formatTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-SY' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-SY' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function formatScore(score: number | null | undefined, language: string): string | null {
  if (score === null || score === undefined) return null;
  return new Intl.NumberFormat(language === 'ar' ? 'ar-SY' : 'en-GB', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(score);
}

/** Short reference shown under the type (design p03: "#5E2A91C7"). */
export function shortRef(id: string): string {
  return `#${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}
