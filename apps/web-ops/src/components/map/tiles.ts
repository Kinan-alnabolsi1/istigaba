// The themed gray basemaps use separate light and dark sources without CSS filters.
// The local street layer uses the standard OSM service for interactive browsing only.
// Keep deployment overrides isolated. Never switch a configured deployment to a public source.
// https://operations.osmfoundation.org/policies/tiles/
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';

export interface TileSource {
  base: string;
  labels: string | null;
  attribution: string;
  maxNativeZoom: number;
}

const ESRI_ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function source(custom: string | undefined, esriBase: string, esriLabels: string): TileSource {
  return custom
    ? {
        base: custom,
        labels: null,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxNativeZoom: 19,
      }
    : {
        base: `${ESRI}/${esriBase}/MapServer/tile/{z}/{y}/{x}`,
        labels: `${ESRI}/${esriLabels}/MapServer/tile/{z}/{y}/{x}`,
        attribution: ESRI_ATTRIBUTION,
        maxNativeZoom: 16,
      };
}

export const STREET_TILES = source('https://tile.openstreetmap.org/{z}/{x}/{y}.png', '', '');
export const HAS_CUSTOM_TILES = Boolean(
  import.meta.env.VITE_MAP_TILE_URL || import.meta.env.VITE_MAP_TILE_URL_DARK,
);
export const LIGHT_TILES = source(
  import.meta.env.VITE_MAP_TILE_URL || import.meta.env.VITE_MAP_TILE_URL_DARK,
  'World_Light_Gray_Base',
  'World_Light_Gray_Reference',
);
export const DARK_TILES = source(
  import.meta.env.VITE_MAP_TILE_URL_DARK || import.meta.env.VITE_MAP_TILE_URL,
  'World_Dark_Gray_Base',
  'World_Dark_Gray_Reference',
);
