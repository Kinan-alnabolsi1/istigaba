// Basemap (DESIGN_TOKENS §10.1). Raster tiles cannot be recoloured, so light and dark use two tile
// sources and swap on theme change; never a CSS filter. Local development defaults to Esri World Light
// Gray / Dark Gray Canvas (no key; pale like the design) with their label layers on top. The production
// provider is a separate decision (S3 gate G-06), set per deployment through VITE_MAP_TILE_URL(_DARK);
// a custom URL replaces the base and drops the default label layer.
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

export const LIGHT_TILES = source(
  import.meta.env.VITE_MAP_TILE_URL,
  'World_Light_Gray_Base',
  'World_Light_Gray_Reference',
);
export const DARK_TILES = source(
  import.meta.env.VITE_MAP_TILE_URL_DARK,
  'World_Dark_Gray_Base',
  'World_Dark_Gray_Reference',
);

/** Damascus, used only when there is nothing to centre on. */
export const DEFAULT_CENTER: [number, number] = [33.5138, 36.2765];
