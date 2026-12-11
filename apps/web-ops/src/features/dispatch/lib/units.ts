// Unit picking helpers for the dispatch dialog (design p06, S7-D17). Pure functions, unit-tested.

/** "ال" + each word: `دفاع مدني` → `الدفاع المدني`, `إسعاف` → `الإسعاف`. */
function definite(type: string): string {
  return type
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.startsWith('ال') ? word : `ال${word}`))
    .join(' ');
}

/**
 * Unit types that serve a report type's suggested authority (FR-008, `report_types.responsible_authority`): the
 * type's name, or its definite form, appears in the authority text. `الشرطة` → `شرطة`; `المرور والإسعاف` →
 * `مرور`, `إسعاف`; `الإسعاف / الصحة` → `إسعاف`. Comparison ignores case for Latin names.
 */
export function suggestedUnitTypes(
  authority: string | null | undefined,
  unitTypes: readonly string[],
): string[] {
  if (!authority) return [];
  const text = authority.toLowerCase();
  return [...new Set(unitTypes)].filter((type) => {
    const name = type.trim().toLowerCase();
    return name !== '' && (text.includes(name) || text.includes(definite(name)));
  });
}

interface Point {
  latitude: number;
  longitude: number;
}

/** Great-circle distance in kilometres (haversine), from the unit's last sent location. */
export function distanceKm(a: Point, b: Point): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Same locales as the reports feature: Arabic digits in Arabic (ar-SY), 24 h English (en-GB). */
function locale(language: string): string {
  return language === 'ar' ? 'ar-SY' : 'en-GB';
}

export function formatKm(km: number, language: string): string {
  return new Intl.NumberFormat(locale(language), {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }).format(km);
}

export function formatClock(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), { hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
}
