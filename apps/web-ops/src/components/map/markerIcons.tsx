// Map markers (DESIGN_TOKENS §10.2, §10.3). The icon tells the report category, the fill tells the
// severity, and the selected state is an outline ring, so the three never get confused. Field units are
// rounded squares with a car icon, coloured by availability, so they never look like reports.
import L from 'leaflet';
import {
  Wind,
  Waves,
  Building2,
  CarFront,
  Search,
  ShieldAlert,
  Stethoscope,
  Car,
  CircleAlert,
  Flame,
  HeartPulse,
  Shield,
  Siren,
  type LucideIcon,
} from 'lucide-react';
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
  return Object.hasOwn(CATEGORY_ICON, category) ? CATEGORY_ICON[category]! : CircleAlert;
}

// Only the seeded type names get more specific artwork. Never interpolate API text into HTML.
const TYPE_ICON = new Map<string, LucideIcon>([
  ['تسرب غاز', Wind],
  ['انهيار', Building2],
  ['فيضان', Waves],
  ['حادث مروري', CarFront],
  ['مفقود', Search],
  ['نشاط مشبوه', ShieldAlert],
  ['خطر صحي', Stethoscope],
]);
function svg(Icon: LucideIcon, size = 16): string {
  return renderToStaticMarkup(
    <Icon size={size} strokeWidth={2.35} aria-hidden="true" focusable="false" />,
  );
}

// DivIcon creates a separate DOM node per marker. Reuse only the finite artwork
// variants so React Leaflet doesn't replace unchanged marker contents on zoom.
// No report data, coordinates, API strings or group counts are cached.
const reportIcons = new Map<LucideIcon, Map<string, L.DivIcon>>();
const unitIcons = new Map<UnitAvailability, L.DivIcon>();

export function reportMarkerIcon(
  category: string,
  severity: MarkerSeverity | null,
  selected: boolean,
  typeName?: string,
  total = 1,
): L.DivIcon {
  const size = severity === 'critical' ? 34 : 30;
  const symbol = TYPE_ICON.get(typeName ?? '') ?? categoryIcon(category);
  const className = `ist-marker ist-marker--${severity ?? 'none'}${selected ? ' is-selected' : ''}`;
  const variants = reportIcons.get(symbol) ?? new Map<string, L.DivIcon>();
  const existing = variants.get(className);
  if (total === 1 && existing) return existing;
  const icon = L.divIcon({
    className,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html:
      svg(symbol, size - 12) +
      (total > 1
        ? renderToStaticMarkup(
            <span className="ist-report-count" aria-hidden="true">
              {total}
            </span>,
          )
        : ''),
  });
  if (total === 1) {
    variants.set(className, icon);
    reportIcons.set(symbol, variants);
  }
  return icon;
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
  return 500;
}

export function unitMarkerIcon(availability: UnitAvailability): L.DivIcon {
  const existing = unitIcons.get(availability);
  if (existing) return existing;
  const icon = L.divIcon({
    className: `ist-unit ist-unit--${availability}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: svg(Car),
  });
  unitIcons.set(availability, icon);
  return icon;
}

/** Leaflet renders the marker element itself as role="button"; give it the spoken label (§10.2). */
export function labelMarker(marker: L.Marker | null, label: string, selected?: boolean): void {
  const el = marker?.getElement();
  if (!el) return;
  el.setAttribute('aria-label', label);
  if (selected !== undefined) el.setAttribute('aria-pressed', String(selected));
}
