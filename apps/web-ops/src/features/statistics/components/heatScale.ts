import type { Schema } from '@istigaba/api-types';
import { latLng, latLngBounds } from 'leaflet';
import { groupNearby } from '../../../components/map/groupNearby';

export type Cell = Schema<'HeatmapCell'>;
export function heatLevel(count: number, peak: number) {
  return Math.max(1, Math.ceil((5 * count) / Math.max(1, peak)));
}

export function position({ center }: Cell) {
  return latLng(center.latitude, center.longitude);
}

// Match the API's latitude bands, including their adjusted width at each latitude.
export function cellBounds(cell: Cell, size: number) {
  const { lat, lng } = position(cell);
  const dy = 90 / Math.ceil((180 * 111195) / size);
  const dx = 180 / Math.max(1, Math.ceil((360 * 111195 * Math.cos((lat * Math.PI) / 180)) / size));
  return latLngBounds([lat - dy, lng - dx], [lat + dy, lng + dx]);
}

// Overview circles only. Each contributing grid cell belongs to exactly one group.
// Keep the bucket origin fixed in projected pixels so that panning never shifts totals.
export function groupCells(cells: Cell[], zoom: number) {
  return groupNearby(cells, zoom, 42, position).map((members) => ({
    cells: members,
    count: members.reduce((sum, cell) => sum + cell.count, 0),
  }));
}
