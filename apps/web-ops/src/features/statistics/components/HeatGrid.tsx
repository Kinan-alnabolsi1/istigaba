import type { Schema } from '@istigaba/api-types';
import { Button, Card, CardTitle, cn } from '@istigaba/web-ui';
import { latLngBounds, type Map as LeafletMap } from 'leaflet';
import { LocateFixed, MapPin, Scan, Layers } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, Rectangle, Tooltip, useMap, useMapEvent } from 'react-leaflet';
import { BaseMap } from '../../../components/map';
import { cellBounds, groupCells, heatLevel, position, type Cell } from './heatScale';

function shade(level: number) {
  return { backgroundColor: `var(--heat-${level})`, color: `var(--heat-${level}-fg)` };
}

function Grid({
  cells,
  size,
  peak,
  selected,
  focus,
  onOverview,
}: {
  cells: Cell[];
  size: number;
  peak: number;
  selected: Cell | null;
  focus: (cell: Cell | null) => void;
  onOverview: (overview: boolean) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvent('zoomend', () => setZoom(map.getZoom()));
  // A count must fit inside its cell. At small scales neutral circles represent sums,
  // never an interpolated heat value or a location of an individual report.
  const overview = (size * 256 * 2 ** zoom) / (360 * 111195) < 32;
  useEffect(() => onOverview(overview), [overview, onOverview]);
  const groups = useMemo(() => (overview ? groupCells(cells, zoom) : []), [cells, zoom, overview]);
  if (overview)
    return groups.map(({ cells: members, count }) => {
      const bounds = latLngBounds(members.map(position));
      return (
        <CircleMarker
          key={bounds.toBBoxString()}
          center={bounds.getCenter()}
          radius={19}
          pathOptions={{
            color: 'var(--background)',
            weight: 2,
            fillColor: 'var(--primary)',
            fillOpacity: 1,
          }}
          eventHandlers={{
            click: () => {
              if (members.length === 1) focus(members[0]!);
              else map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16, animate: false });
            },
          }}
        >
          <Tooltip permanent direction="center" className="ist-cell-label">
            <span className="text-primary-foreground">{count}</span>
          </Tooltip>
        </CircleMarker>
      );
    });
  return cells.map((cell) => {
    const level = heatLevel(cell.count, peak);
    const active = selected === cell;
    return (
      <Rectangle
        key={position(cell).toString()}
        bounds={cellBounds(cell, size)}
        pathOptions={{
          fillColor: `var(--heat-${level})`,
          fillOpacity: active ? 1 : 0.87,
          color: active ? 'var(--foreground)' : 'var(--background)',
          weight: active ? 3 : 1.5,
        }}
        eventHandlers={{ click: () => focus(cell) }}
      >
        <Tooltip permanent direction="center" className="ist-cell-label">
          <span className="rounded-sm px-1" style={shade(level)}>
            {cell.count}
          </span>
        </Tooltip>
      </Rectangle>
    );
  });
}

export function HeatGrid({
  data: { cells, cell_size_m: size = 500 },
}: {
  data: Schema<'Heatmap'>;
}) {
  const { t } = useTranslation();
  const mapRef = useRef<LeafletMap | null>(null);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [overview, setOverview] = useState(false);
  const ranked = useMemo(() => [...cells].sort((a, b) => b.count - a.count), [cells]);
  const bounds = useMemo(() => latLngBounds(cells.map(position)), [cells]);
  const peak = ranked[0]?.count ?? 1;
  const total = cells.reduce((sum, c) => sum + c.count, 0);
  function focus(cell: Cell | null) {
    setSelected(cell);
    if (cell)
      mapRef.current?.fitBounds(cellBounds(cell, size), {
        maxZoom: 15,
        padding: [40, 40],
        animate: false,
      });
    else mapRef.current?.fitBounds(bounds, { maxZoom: 14, padding: [36, 36], animate: false });
  }
  return (
    <Card className="min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="flex items-center gap-2">
            <Layers aria-hidden className="size-5" />
            {t('web:ops.stats.heat')}
          </CardTitle>
          {!!cells.length && (
            <span className="text-sm font-medium tabular-nums text-muted-foreground">
              {t('web:ops.stats.mapped', { total })}
            </span>
          )}
        </div>
        {!!cells.length && (
          <Button variant="outline" onClick={() => focus(null)}>
            <Scan aria-hidden className="size-4" />
            {t('web:ops.stats.allCells')}
          </Button>
        )}
      </div>
      {!cells.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t('web:ops.stats.emptyMap')}
        </p>
      ) : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(285px,28%)]">
          <div className="min-w-0 space-y-3">
            <BaseMap
              simple
              initialBounds={bounds}
              mapRef={mapRef}
              label={t('web:ops.stats.heat')}
              className="h-[clamp(340px,44dvh,510px)]"
            >
              <Grid
                cells={cells}
                size={size}
                peak={peak}
                selected={selected}
                focus={focus}
                onOverview={setOverview}
              />
            </BaseMap>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{t(overview ? 'web:ops.stats.grouped' : 'web:ops.stats.density')}</span>
              {!overview && (
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span>{t('web:ops.stats.less')}</span>
                  <div className="flex overflow-hidden rounded-sm">
                    {[1, 2, 3, 4, 5].map((level) => {
                      const min = Math.floor(((level - 1) * peak) / 5) + 1,
                        max = Math.floor((level * peak) / 5);
                      return (
                        <bdi
                          key={level}
                          dir="ltr"
                          className="min-w-7 px-1 py-1 text-center tabular-nums"
                          style={shade(level)}
                        >
                          {max < min ? '–' : min === max ? min : min + '–' + max}
                        </bdi>
                      );
                    })}
                  </div>
                  <span>{t('web:ops.stats.more')}</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">{t('web:ops.stats.table')}</h3>
              <span className="text-sm text-muted-foreground">{ranked.length}</span>
            </div>
            <div className="flex justify-between gap-2 text-xs font-semibold text-muted-foreground">
              <span>{t('web:ops.stats.center')}</span>
              <span>{t('web:ops.stats.count')}</span>
            </div>
            <ol className="max-h-72 divide-y divide-border overflow-y-auto overscroll-contain pe-1 xl:h-0 xl:max-h-none xl:flex-1">
              {ranked.map((cell) => {
                const active = selected === cell;
                const { latitude, longitude } = cell.center;
                const level = heatLevel(cell.count, peak);
                const Icon = active ? LocateFixed : MapPin;
                return (
                  <li key={latitude + ',' + longitude}>
                    <button
                      type="button"
                      className={cn(
                        'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-2 text-start text-sm hover:bg-muted focus-visible:outline-offset-[-2px]',
                        active && 'bg-muted ring-1 ring-inset ring-primary',
                      )}
                      aria-pressed={active}
                      onClick={() => focus(cell)}
                    >
                      <Icon className="size-4 text-muted-foreground" aria-hidden />
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="sr-only">{t('web:ops.stats.focusCell')}</span>
                        <bdi dir="ltr" className="tabular-nums">
                          {latitude.toFixed(4)}, {longitude.toFixed(4)}
                        </bdi>
                        <span className="h-1.5 rounded-full bg-muted" aria-hidden>
                          <span
                            className="block h-full rounded-full"
                            style={{ ...shade(level), width: (cell.count / peak) * 100 + '%' }}
                          />
                        </span>
                      </span>
                      <strong
                        className="min-w-8 rounded-md px-1 py-1 text-center tabular-nums"
                        style={shade(level)}
                      >
                        {cell.count}
                      </strong>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs leading-5 text-muted-foreground">
              {t('web:ops.stats.cells', { size })}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
