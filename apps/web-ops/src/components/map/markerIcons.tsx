// Map markers (DESIGN_TOKENS §10.2, §10.3). The icon tells the report category, the fill tells the
// severity, and the selected state is an outline ring, so the three never get confused. Field units are
// rounded squares with a car icon, coloured by availability, so they never look like reports.
import L from 'leaflet';
import { Car, CircleAlert, Flame, HeartPulse, Shield, Siren, type LucideIcon } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

export type MarkerSeverity = 'critical' | 'high' | 'medium' | 'low';
export type UnitAvailability = 'available' | 'busy' | 'offline';

// Keyed by the seeded report-type categories (docs/seed-proposal.md). An unknown or renamed category
// falls back to a neutral alert icon instead of guessing.
const CATEGORY_ICON: Record<string, LucideIcon> = {
  'الطوارئ المدنية': Flame,
  'الحوادث المرورية': Car,
  'البلاغات الأمنية': Shield,
  'المخاطر الصحية': HeartPulse,
  'طوارئ عامة': Siren,
};

export function categoryIcon(category: string): LucideIcon {
  return CATEGORY_ICON[category] ?? CircleAlert;
}

function svg(Icon: LucideIcon): string {
  return renderToStaticMarkup(
    <Icon size={14} strokeWidth={2.4} aria-hidden="true" focusable="false" />,
  );
}

export function reportMarkerIcon(
  category: string,
  severity: MarkerSeverity | null,
  selected: boolean,
): L.DivIcon {
  const size = severity === 'critical' ? 34 : 30;
  return L.divIcon({
    className: `ist-marker ist-marker--${severity ?? 'none'}${selected ? ' is-selected' : ''}`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: svg(categoryIcon(category)),
  });
}

/**
 * Leaflet `zIndexOffset` for a report marker. Where markers overlap (zoomed out, or a unit parked at the
 * incident), a critical report such as an SOS is drawn above high, other reports and units (offset 0);
 * the selected marker stays on top of everything.
 */
export function reportMarkerZIndex(severity: MarkerSeverity | null, selected: boolean): number {
  if (selected) return 3000;
  if (severity === 'critical') return 2000;
  if (severity === 'high') return 1000;
  return 0;
}

export function unitMarkerIcon(availability: UnitAvailability): L.DivIcon {
  return L.divIcon({
    className: `ist-unit ist-unit--${availability}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: svg(Car),
  });
}

/** Leaflet renders the marker element itself as role="button"; give it the spoken label (§10.2). */
export function labelMarker(marker: L.Marker | null, label: string, selected?: boolean): void {
  const el = marker?.getElement();
  if (!el) return;
  el.setAttribute('aria-label', label);
  if (selected !== undefined) el.setAttribute('aria-pressed', String(selected));
}
