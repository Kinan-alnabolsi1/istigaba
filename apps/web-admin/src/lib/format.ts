// Date and number display for the admin tables (design Admin p02/p07/p08): ISO-like digits in both
// languages, local time. Render inside an element with the `num` class (tabular, LTR-isolated digits).

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 2026-10-02 */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 23:41:07 */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 2026-10-02 11:14 */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${formatDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 2026-11-16 23:41:07 */
export function formatDateTimeSeconds(iso: string): string {
  return `${formatDate(iso)} ${formatTime(iso)}`;
}

/** `<input type="datetime-local">` value (local) → RFC 3339 UTC for the API, or undefined when empty. */
export function localInputToIso(value: string): string | undefined {
  if (value === '') return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** 1,248 (Latin digits, as in the designs). */
export function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}
