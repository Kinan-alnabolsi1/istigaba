// Shared Leaflet frame for every map in the console: themed basemap, credits, zoom at the bottom corner
// (clear of overlays) and a localized notice when tiles fail. Markers are passed as children.
import 'leaflet/dist/leaflet.css';
import { Button, LoadingSkeleton } from '@istigaba/web-ui';
import type { LatLngBounds, Map as LeafletMap } from 'leaflet';
import { Map, MapPinned, Scan } from 'lucide-react';
import { type ReactNode, type Ref, useEffect, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import { useThemeStore } from '../../stores/theme.store';
import { DARK_TILES, LIGHT_TILES, STREET_TILES, HAS_CUSTOM_TILES } from './tiles';

const WORLD: [[number, number], [number, number]] = [
  [-85.05112878, -180],
  [85.05112878, 180],
];
const SYRIA: [[number, number], [number, number]] = [
  [32.28, 35.65],
  [37.35, 42.42],
];
const overview = { padding: [16, 16] as [number, number], animate: false };
// Reuse the last tiles during a pinch. Only fetch the settled level, including labels.
const tileOptions = { noWrap: true, updateWhenZooming: false, maxZoom: 19 };

/** Leaflet measures its box once; re-measure whenever the layout resizes it (grid, sidebar, viewport). */
function FitContainer() {
  const map = useMap();
  useEffect(() => {
    const resize = () => {
      map.invalidateSize({ animate: false });
      // Even on a wall display a single Mercator world must cover the viewport.
      const { x, y } = map.getSize();
      map.setMinZoom(Math.max(4, Math.ceil(Math.log2(Math.max(x, y, 1) / 256))));
      map.panInsideBounds(WORLD, { animate: false });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export interface BaseMapProps {
  /** Wait for the initial marker data as well as the basemap. */
  dataReady?: boolean;
  simple?: boolean;
  initialBounds?: LatLngBounds;
  mapRef?: Ref<LeafletMap | null>;
  center?: [number, number] | undefined;
  fitPoints?: [number, number][];
  zoom?: number;
  label: string;
  interactive?: boolean;
  className?: string;
  overlay?: ReactNode;
  children?: ReactNode;
}

export function BaseMap({
  dataReady = true,
  simple = false,
  initialBounds,
  mapRef,
  center,
  fitPoints,
  zoom = 12,
  label,
  interactive = true,
  className,
  overlay,
  children,
}: BaseMapProps) {
  const { t, i18n } = useTranslation();
  const scheme = useThemeStore((s) => s.resolved);
  const [map, setMap] = useState<LeafletMap | null>(null);
  useImperativeHandle<LeafletMap | null, LeafletMap | null>(mapRef, () => map, [map]);
  const [streetChoice, setStreetChoice] = useState<boolean>();
  const streets = !HAS_CUSTOM_TILES && (streetChoice ?? (!simple && scheme === 'light'));
  const tiles = streets ? STREET_TILES : scheme === 'dark' ? DARK_TILES : LIGHT_TILES;
  const [failedSource, setFailedSource] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [baseLoaded, setBaseLoaded] = useState<string>();
  const [labelsLoaded, setLabelsLoaded] = useState<string>();
  const [revealed, setRevealed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const tilesFailed = failedSource === tiles.base;
  const loaded = baseLoaded === tiles.base && (!tiles.labels || labelsLoaded === tiles.labels);

  // Leaflet's layer load fires after the full viewport settles. Keep the frame mounted
  // and measurable, then reveal it once. Panning and zooming retain the previous tiles.
  useEffect(() => {
    if (revealed || tilesFailed || !loaded || !dataReady) return;
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, [revealed, tilesFailed, loaded, dataReady]);

  useEffect(() => {
    if (revealed || loaded || tilesFailed) return;
    const timer = window.setTimeout(() => setTimedOut(true), 12000);
    return () => window.clearTimeout(timer);
  }, [revealed, loaded, tilesFailed, attempt, tiles.base]);

  const retry = () => {
    setFailedSource(undefined);
    setBaseLoaded(undefined);
    setLabelsLoaded(undefined);
    setTimedOut(false);
    setAttempt((n) => n + 1);
  };
  const stalled = tilesFailed || (timedOut && !loaded);
  const streetLabel = t(streets ? 'web:ops.map.simple' : 'web:ops.map.streets');

  return (
    <div
      aria-busy={!revealed && !stalled}
      className={`ist-map relative isolate overflow-hidden rounded-lg border border-border ${className ?? ''}`}
    >
      {!revealed &&
        (stalled ? (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-auto bg-card p-4 text-center text-sm"
          >
            <p>{t('web:ops.map.tilesError')}</p>
            <Button size="sm" variant="outline" onClick={retry}>
              <MapPinned aria-hidden />
              {t('common:retry')}
            </Button>
          </div>
        ) : (
          <LoadingSkeleton
            label={t('common:loading')}
            layout="map"
            className="absolute inset-0 p-1"
          />
        ))}
      <div inert={!revealed} className={revealed ? 'h-full' : 'invisible h-full'}>
        {overlay}
        {interactive && (
          <div className="absolute bottom-8 start-3 z-[500] flex flex-col gap-1 rounded-lg border border-border bg-surface-raised p-1 shadow-sm">
            <button
              type="button"
              className="grid size-11 md:size-9 place-items-center rounded-md hover:bg-muted"
              aria-label={t('web:ops.map.syria')}
              title={t('web:ops.map.syria')}
              onClick={() => map?.fitBounds(SYRIA, overview)}
            >
              <MapPinned aria-hidden size={19} />
            </button>
            {fitPoints && (
              <button
                type="button"
                className="grid size-11 md:size-9 place-items-center rounded-md hover:bg-muted disabled:opacity-50"
                title={t('web:ops.map.fit')}
                aria-label={t('web:ops.map.fit')}
                disabled={!fitPoints.length}
                onClick={() =>
                  map?.fitBounds(fitPoints, { padding: [48, 48], maxZoom: 15, animate: false })
                }
              >
                <Scan size={19} aria-hidden />
              </button>
            )}
            {!HAS_CUSTOM_TILES && (
              <button
                type="button"
                className="grid size-11 md:size-9 place-items-center rounded-md hover:bg-muted"
                aria-label={streetLabel}
                title={streetLabel}
                onClick={() => {
                  setFailedSource(undefined);
                  setStreetChoice(!streets);
                }}
              >
                <Map aria-hidden size={19} />
              </button>
            )}
          </div>
        )}
        {revealed && tilesFailed ? (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-3 top-16 z-[500] rounded-md border border-border bg-surface-raised p-2 text-sm shadow-sm"
          >
            {t('web:ops.map.tilesError')}
          </p>
        ) : null}
        <MapContainer
          ref={setMap}
          minZoom={4}
          maxZoom={19}
          maxBounds={WORLD}
          maxBoundsViscosity={1}
          {...(center
            ? { center, zoom }
            : {
                bounds: initialBounds ?? SYRIA,
                boundsOptions: initialBounds
                  ? { padding: [36, 36], maxZoom: 14, animate: false }
                  : overview,
                zoomSnap: 0.25,
              })}
          fadeAnimation={false}
          wheelDebounceTime={80}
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
            key={tiles.base + attempt}
            {...tileOptions}
            referrerPolicy="strict-origin-when-cross-origin"
            url={tiles.base}
            attribution={tiles.attribution}
            maxNativeZoom={tiles.maxNativeZoom}
            eventHandlers={{
              tileerror: () => setFailedSource(tiles.base),
              load: () => setBaseLoaded(tiles.base),
              tileload: () => {
                if (revealed && tilesFailed) setFailedSource(undefined);
              },
            }}
          />
          {tiles.labels ? (
            <TileLayer
              key={tiles.labels + attempt}
              {...tileOptions}
              url={tiles.labels}
              eventHandlers={{
                load: () => setLabelsLoaded(tiles.labels ?? undefined),
                tileerror: () => setFailedSource(tiles.base),
              }}
              maxNativeZoom={tiles.maxNativeZoom}
            />
          ) : null}
          {children}
        </MapContainer>
      </div>
    </div>
  );
}
