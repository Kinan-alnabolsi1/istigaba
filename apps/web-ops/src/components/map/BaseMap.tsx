// Shared Leaflet frame for every map in the console: themed basemap, credits, zoom at the bottom corner
// (clear of overlays) and a localized notice when tiles fail. Markers are passed as children.
import 'leaflet/dist/leaflet.css';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import { useThemeStore } from '../../stores/theme.store';
import { DARK_TILES, DEFAULT_CENTER, LIGHT_TILES } from './tiles';

/** Leaflet measures its box once; re-measure whenever the layout resizes it (grid, sidebar, viewport). */
function FitContainer() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export interface BaseMapProps {
  center?: [number, number] | undefined;
  zoom?: number;
  label: string;
  interactive?: boolean;
  className?: string;
  overlay?: ReactNode;
  children?: ReactNode;
}

export function BaseMap({
  center,
  zoom = 12,
  label,
  interactive = true,
  className,
  overlay,
  children,
}: BaseMapProps) {
  const { t, i18n } = useTranslation();
  const scheme = useThemeStore((s) => s.resolved);
  const [tilesFailed, setTilesFailed] = useState(false);
  const tiles = scheme === 'dark' ? DARK_TILES : LIGHT_TILES;

  return (
    <div
      className={`ist-map relative isolate overflow-hidden rounded-lg border border-border ${className ?? ''}`}
    >
      {overlay}
      {tilesFailed ? (
        <p
          role="status"
          className="absolute inset-x-3 top-3 z-[500] rounded-md border border-border bg-surface-raised p-2 text-sm shadow-sm"
        >
          {t('web:ops.map.tilesError')}
        </p>
      ) : null}
      <MapContainer
        center={center ?? DEFAULT_CENTER}
        zoom={zoom}
        zoomControl={false}
        dragging={interactive}
        scrollWheelZoom={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        keyboard={interactive}
        className="h-full w-full"
        aria-label={label}
      >
        <FitContainer />
        {interactive ? (
          <ZoomControl position={i18n.dir() === 'rtl' ? 'bottomleft' : 'bottomright'} />
        ) : null}
        <TileLayer
          key={`base-${scheme}`}
          url={tiles.base}
          attribution={tiles.attribution}
          maxNativeZoom={tiles.maxNativeZoom}
          maxZoom={19}
          eventHandlers={{ tileerror: () => setTilesFailed(true) }}
        />
        {tiles.labels ? (
          <TileLayer
            key={`labels-${scheme}`}
            url={tiles.labels}
            maxNativeZoom={tiles.maxNativeZoom}
            maxZoom={19}
          />
        ) : null}
        {children}
      </MapContainer>
    </div>
  );
}
