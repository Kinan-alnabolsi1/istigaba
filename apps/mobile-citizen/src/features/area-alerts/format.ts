// Pure helpers for area alerts (plan §5.5): page merge with de-duplication, the next-page rule and
// the radius split into a value and a unit. Display text is built by the components (i18n).
import type { AreaAlert, AreaAlertsPage } from './api/areaAlerts.api';
import { parseAreaAlert } from './schemas/areaAlert.schema';

/** Same rule as the notification list: another page exists while `page * per_page < total`. */
export function nextAlertsPage(last: AreaAlertsPage): number | undefined {
  const { page, per_page, total } = last.meta;
  return page * per_page < total ? page + 1 : undefined;
}

/**
 * The pages flattened in server order (newest first, never re-sorted), rows that break the contract
 * dropped, and each `id` kept once (its first occurrence). Offset pages shift when an alert arrives
 * between two page loads, so the same alert can come back on the next page.
 */
export function mergeAlertPages(pages: readonly (AreaAlertsPage | undefined)[]): AreaAlert[] {
  const seen = new Set<string>();
  const rows: AreaAlert[] = [];
  for (const page of pages) {
    const data: unknown = page?.data;
    if (!Array.isArray(data)) continue;
    for (const value of data) {
      const alert = parseAreaAlert(value);
      if (!alert || seen.has(alert.id)) continue;
      seen.add(alert.id);
      rows.push(alert);
    }
  }
  return rows;
}

/** True when the body has the contract's page shape (`data` array, numeric `meta`). */
export function isAlertsPage(value: unknown): value is AreaAlertsPage {
  if (typeof value !== 'object' || value === null) return false;
  const { data, meta } = value as { data?: unknown; meta?: unknown };
  if (!Array.isArray(data) || typeof meta !== 'object' || meta === null) return false;
  const { page, per_page, total } = meta as Record<string, unknown>;
  return [page, per_page, total].every((n) => typeof n === 'number' && Number.isFinite(n));
}

export interface RadiusParts {
  unit: 'm' | 'km';
  /** Latin digits; km keeps one decimal without a trailing ".0" (2500 → "2.5", 50000 → "50"). */
  value: string;
}

/** "500 m", "2.5 km"; null (line hidden) for 0, negative or non-integer radii. */
export function radiusParts(radiusM: number): RadiusParts | null {
  if (!Number.isInteger(radiusM) || radiusM <= 0) return null;
  if (radiusM < 1000) return { unit: 'm', value: String(radiusM) };
  return { unit: 'km', value: (radiusM / 1000).toFixed(1).replace(/\.0$/, '') };
}

/** The alert with this id among merged rows. */
export const findAlert = (rows: readonly AreaAlert[], id: string): AreaAlert | undefined =>
  rows.find((alert) => alert.id === id);
