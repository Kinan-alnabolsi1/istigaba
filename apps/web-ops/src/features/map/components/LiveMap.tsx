// Live map (design p02, FR-019, FR-021). Leaflet with theme-aware tiles from VITE_MAP_TILE_URL(_DARK).
// Markers are div icons styled with the semantic marker tokens; each carries a text label for screen
// readers and a severity icon shape, so meaning never depends on colour alone.
import type { Schema } from '@istigaba/api-types';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, Marker, Popup, TileLayer, ZoomControl } from 'react-leaflet';
import { Link } from 'react-router';
import { useThemeStore } from '../../../stores/theme.store';

type Point = Schema<'MapReportPoint'>;
type Unit = Schema<'FieldUnit'>;

const DAMASCUS: [number, number] = [33.5138, 36.2765];
const LIGHT_TILES =
  import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const DARK_TILES = import.meta.env.VITE_MAP_TILE_URL_DARK || LIGHT_TILES;
const GLYPH = { critical: '!', high: '▲', medium: '●', low: '▼', none: '○' } as const;

function reportIcon(point: Point, label: string, selected: boolean): L.DivIcon {
  const tone = point.severity ?? 'none';
  return L.divIcon({
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<span role="img" aria-label="${label.replace(/"/g, '&quot;')}" class="map-marker map-marker--${tone}${selected ? ' map-marker--selected' : ''}">${GLYPH[tone]}</span>`,
  });
}

function unitIcon(unit: Unit, label: string): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<span role="img" aria-label="${label.replace(/"/g, '&quot;')}" class="unit-marker unit-marker--${unit.availability}">■</span>`,
  });
}

export interface LiveMapProps {
  points: Point[];
  units: Unit[];
  showUnits: boolean;
  selectedId?: string | undefined;
}

export function LiveMap({ points, units, showUnits, selectedId }: LiveMapProps) {
  const { t, i18n } = useTranslation();
  const resolved = useThemeStore((s) => s.resolved);
  const [tilesFailed, setTilesFailed] = useState(false);
  // Two independent layer toggles, both on by default (design p02).
  const [layers, setLayers] = useState({ reports: true, units: true });
  const showReports = layers.reports || !showUnits;
  const center = useMemo<[number, number]>(
    () => (points[0] ? [points[0].location.latitude, points[0].location.longitude] : DAMASCUS),
    [points],
  );

  return (
    <div className="relative h-full min-h-[420px] overflow-hidden rounded-lg border border-border">
      {showUnits ? (
        <div
          role="group"
          aria-label={t('web:ops.map.layersLabel')}
          className="absolute end-3 top-3 z-[500] flex gap-1 rounded-md bg-card p-1 shadow"
        >
          {(['reports', 'units'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={layers[key]}
              onClick={() => setLayers((l) => ({ ...l, [key]: !l[key] }))}
              className={`h-9 rounded px-3 text-sm font-bold ${layers[key] ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            >
              {t(`web:ops.map.${key}`)}
            </button>
          ))}
        </div>
      ) : null}
      {tilesFailed ? (
        <p
          role="status"
          className="absolute inset-x-3 bottom-3 z-[500] rounded-md bg-card p-2 text-sm shadow"
        >
          {t('web:ops.map.tilesError')}
        </p>
      ) : null}
      <MapContainer
        center={center}
        zoom={12}
        zoomControl={false}
        className="h-full w-full"
        aria-label={t('web:ops.map.label')}
      >
        {/* Zoom sits at the bottom so it never collides with the layer toggle in either direction. */}
        <ZoomControl position={i18n.dir() === 'rtl' ? 'bottomleft' : 'bottomright'} />
        <TileLayer
          key={resolved}
          url={resolved === 'dark' ? DARK_TILES : LIGHT_TILES}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          eventHandlers={{ tileerror: () => setTilesFailed(true) }}
        />
        {showReports
          ? points.map((p) => {
              const label = `${p.report_type.name} · ${t(p.severity ? `reports:severity.${p.severity}` : 'reports:severity.unclassified')} · ${t(`reports:status.${p.status}`)}`;
              return (
                <Marker
                  key={p.id}
                  position={[p.location.latitude, p.location.longitude]}
                  icon={reportIcon(p, label, p.id === selectedId)}
                  title={label}
                >
                  <Popup>
                    <div className="flex flex-col gap-2 text-start">
                      <strong>{p.report_type.name}</strong>
                      <span>{label}</span>
                      <Link to={`/reports/${p.id}`} className="font-bold text-primary underline">
                        {t('web:ops.map.openReport')}
                      </Link>
                    </div>
                  </Popup>
                </Marker>
              );
            })
          : null}
        {showUnits && layers.units
          ? units
              .filter((u) => u.location)
              .map((u) => {
                const label = `${t('web:ops.map.unit', { name: u.name, type: u.unit_type })} · ${t(`web:ops.availability.${u.availability}`)}`;
                return (
                  <Marker
                    key={u.id}
                    position={[u.location!.latitude, u.location!.longitude]}
                    icon={unitIcon(u, label)}
                    title={label}
                  >
                    <Popup>{label}</Popup>
                  </Marker>
                );
              })
          : null}
      </MapContainer>
    </div>
  );
}
