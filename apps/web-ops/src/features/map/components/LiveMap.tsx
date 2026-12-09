// Live map (design p02, FR-019, FR-021). Report markers carry the category icon and severity fill; unit
// markers are availability-coloured squares. Clicking a marker selects it (ring) and opens a popup card;
// the queue and the map share one selection. Live updates arrive in S6.
import type { Schema } from '@istigaba/api-types';
import { Badge, buttonVariants, cn } from '@istigaba/web-ui';
import type L from 'leaflet';
import { Clock, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker, Popup, useMap } from 'react-leaflet';
import { Link } from 'react-router';
import {
  BaseMap,
  labelMarker,
  reportMarkerIcon,
  reportMarkerZIndex,
  unitMarkerIcon,
} from '../../../components/map';
import {
  ReporterLabel,
  type ReportSummary,
  SeverityBadge,
  StatusBadge,
  formatWaiting,
} from '../../reports';

type Point = Schema<'MapReportPoint'>;
type Unit = Schema<'FieldUnit'>;

/** Opens on the reports and units (design p02 is zoomed to the incidents), once, so it never fights panning. */
function FitToData({ coords }: { coords: [number, number][] }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || coords.length === 0) return;
    done.current = true;
    map.fitBounds(coords, { padding: [72, 72], maxZoom: 15 });
  }, [coords, map]);
  return null;
}

export interface LiveMapProps {
  points: Point[];
  units: Unit[];
  /** Queue rows by id, used to enrich the popup (waiting time, reporter, place). */
  details: ReadonlyMap<string, ReportSummary>;
  showUnits: boolean;
  selectedId?: string | undefined;
  onSelect: (id: string) => void;
}

export function LiveMap({ points, units, details, showUnits, selectedId, onSelect }: LiveMapProps) {
  const { t } = useTranslation();
  // Two independent layer toggles, both on by default (design p02).
  const [layers, setLayers] = useState({ reports: true, units: true });
  // The icon swaps in place on selection (no remount, so an open popup stays open); keep aria-pressed in step.
  const markers = useRef(new Map<string, L.Marker>());
  useEffect(() => {
    markers.current.forEach((marker, id) =>
      marker.getElement()?.setAttribute('aria-pressed', String(id === selectedId)),
    );
  }, [selectedId]);
  const center = points[0]
    ? ([points[0].location.latitude, points[0].location.longitude] as [number, number])
    : undefined;

  const coords: [number, number][] = [
    ...points.map((p): [number, number] => [p.location.latitude, p.location.longitude]),
    ...units.flatMap((u): [number, number][] =>
      u.location ? [[u.location.latitude, u.location.longitude]] : [],
    ),
  ];

  const severityLabel = (p: Point) =>
    t(p.severity ? `reports:severity.${p.severity}` : 'reports:severity.unclassified');

  const toggles = (
    <div
      role="group"
      aria-label={t('web:ops.map.layersLabel')}
      className="absolute end-3 top-3 z-[500] flex gap-1 rounded-lg border border-border bg-surface-raised p-1 shadow-sm"
    >
      {(['reports', 'units'] as const)
        .filter((key) => key === 'reports' || showUnits)
        .map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={layers[key]}
            onClick={() => setLayers((l) => ({ ...l, [key]: !l[key] }))}
            className={cn(
              'h-9 rounded-md px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
              layers[key] ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted',
            )}
          >
            {t(`web:ops.map.${key}`)}
          </button>
        ))}
    </div>
  );

  return (
    <BaseMap
      center={center}
      label={t('web:ops.map.label')}
      className="h-full min-h-[420px]"
      overlay={toggles}
    >
      <FitToData coords={coords} />
      {layers.reports
        ? points.map((p) => {
            const row = details.get(p.id);
            const selected = p.id === selectedId;
            const label = `${p.report_type.name}${row?.location_text ? `، ${row.location_text}` : ''} · ${severityLabel(p)}`;
            const waiting = formatWaiting(row?.waiting_seconds);
            return (
              <Marker
                key={p.id}
                position={[p.location.latitude, p.location.longitude]}
                icon={reportMarkerIcon(p.report_type.category, p.severity, selected)}
                title={label}
                zIndexOffset={reportMarkerZIndex(p.severity, selected)}
                eventHandlers={{
                  add: (e) => {
                    markers.current.set(p.id, e.target as L.Marker);
                    labelMarker(e.target as L.Marker, label, selected);
                  },
                  remove: () => markers.current.delete(p.id),
                  click: () => onSelect(p.id),
                }}
              >
                <Popup>
                  <div className="flex flex-col gap-3 text-start">
                    <div className="flex items-start justify-between gap-3">
                      <strong className="text-base">
                        <bdi>{p.report_type.name}</bdi>
                      </strong>
                      <SeverityBadge severity={p.severity} />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                      <StatusBadge status={p.status} />
                      {waiting ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-4" aria-hidden />
                          {t('web:ops.queue.waiting', { time: waiting })}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-col gap-1.5 text-sm">
                      {row ? <ReporterLabel reporter={row.reporter} /> : null}
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="size-4 shrink-0" aria-hidden />
                        {row?.location_text ? (
                          <>
                            <bdi>{row.location_text}</bdi> ·{' '}
                          </>
                        ) : null}
                        <bdi dir="ltr" className="tabular-nums">
                          {p.location.latitude.toFixed(4)}, {p.location.longitude.toFixed(4)}
                        </bdi>
                      </span>
                    </div>
                    <Link
                      to={`/reports/${p.id}`}
                      className={cn(buttonVariants(), 'w-full !text-primary-foreground')}
                    >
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
              const label = `${u.name} · ${t(`web:ops.availability.${u.availability}`)}`;
              return (
                <Marker
                  key={`unit-${u.id}`}
                  position={[u.location!.latitude, u.location!.longitude]}
                  icon={unitMarkerIcon(u.availability)}
                  title={label}
                  eventHandlers={{ add: (e) => labelMarker(e.target as L.Marker, label) }}
                >
                  <Popup>
                    <div className="flex flex-col gap-2 text-start">
                      <strong className="text-base">
                        <bdi>{u.name}</bdi>
                      </strong>
                      <span className="text-sm text-muted-foreground">
                        <bdi>{u.unit_type}</bdi>
                      </span>
                      <Badge tone={`avail-${u.availability}`} className="w-fit">
                        <span className="size-1.5 rounded-full bg-current" aria-hidden />
                        {t(`web:ops.availability.${u.availability}`)}
                      </Badge>
                    </div>
                  </Popup>
                </Marker>
              );
            })
        : null}
    </BaseMap>
  );
}
