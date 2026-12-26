import { latLng } from 'leaflet';
import { groupNearby } from '../../../components/map/groupNearby';
import type { MarkerSeverity } from '../../../components/map';

type Point = { location: { latitude: number; longitude: number }; severity: MarkerSeverity | null };
interface Group<T> {
  lead: T;
  items: T[];
}
const priority = { critical: 4, high: 3, medium: 2, low: 1, none: 0 };
export const MAX_GROUP_ZOOM = 12;

// Measure visible overlap in projected pixels. Fixed world buckets prevent changes on pan.
// Above neighbourhood scale, keep each incident independently selectable.
export function groupReports<T extends Point>(points: readonly T[], zoom: number): Group<T>[] {
  if (zoom > MAX_GROUP_ZOOM) return points.map((p) => ({ lead: p, items: [p] }));

  return groupNearby(points, zoom, 38, (p) =>
    latLng(p.location.latitude, p.location.longitude),
  ).map((items) => ({
    items,
    lead: items.reduce((best, p) =>
      priority[p.severity ?? 'none'] > priority[best.severity ?? 'none'] ? p : best,
    ),
  }));
}
