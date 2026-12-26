import { CRS, type LatLng } from 'leaflet';

// Project into fixed world pixels so that panning never changes membership.
// Comparing the adjacent buckets also catches overlap across bucket edges.
export function groupNearby<T>(
  items: readonly T[],
  zoom: number,
  size: number,
  position: (item: T) => LatLng,
) {
  type Bucket = { x: number; y: number; items: T[] };
  const buckets = new Map<string, Bucket>();
  for (const item of items) {
    const { x, y } = CRS.EPSG3857.latLngToPoint(position(item), zoom);
    const col = Math.floor(x / size),
      row = Math.floor(y / size);
    let match: Bucket | undefined;
    for (let i = col - 1; i <= col + 1 && !match; i++) {
      for (let j = row - 1; j <= row + 1; j++) {
        const entry = buckets.get(i + ',' + j);
        if (entry && Math.abs(x - entry.x) < size && Math.abs(y - entry.y) < size) {
          match = entry;
          break;
        }
      }
    }
    if (match) match.items.push(item);
    else buckets.set(col + ',' + row, { x, y, items: [item] });
  }
  return [...buckets.values()].map((bucket) => bucket.items);
}
