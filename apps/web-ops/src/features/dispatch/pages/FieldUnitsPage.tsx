// Field units (design p09, FR-021): counts by availability, filters, table and map. Availability and
// location are set by each unit's representative (D-21); this page only reads and stays live through
// `field_unit.updated`. Availability is a labelled badge plus a coloured square, never colour alone.
import {
  Alert,
  Badge,
  Button,
  Card,
  Label,
  NativeSelect,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@istigaba/web-ui';
import type L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker, useMap } from 'react-leaflet';
import { BaseMap, labelMarker, unitMarkerIcon } from '../../../components/map';
import { type UnitAvailability, useFieldUnitsList } from '../api/dispatch.api';
import { useMinuteClock } from '../hooks/useMinuteClock';
import { formatLastSeen } from '../lib/lastSeen';

const AVAILABILITIES: readonly UnitAvailability[] = ['available', 'busy', 'offline'];

function FitUnits({ coords }: { coords: [number, number][] }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || coords.length === 0) return;
    done.current = true;
    map.fitBounds(coords, { padding: [48, 48], maxZoom: 15 });
  }, [coords, map]);
  return null;
}

export function FieldUnitsPage() {
  const { t, i18n } = useTranslation();
  const units = useFieldUnitsList();
  const now = useMinuteClock();
  const [availability, setAvailability] = useState<'' | UnitAvailability>('');
  const [unitType, setUnitType] = useState('');
  const all = useMemo(() => units.data ?? [], [units.data]);
  const types = useMemo(
    () =>
      [...new Set(all.map((u) => u.unit_type))].sort((a, b) => a.localeCompare(b, i18n.language)),
    [all, i18n.language],
  );
  const rows = all
    .filter((u) => availability === '' || u.availability === availability)
    .filter((u) => unitType === '' || u.unit_type === unitType)
    .sort(
      (a, b) =>
        a.unit_type.localeCompare(b.unit_type, i18n.language) ||
        a.name.localeCompare(b.name, i18n.language),
    );
  const coords = rows
    .filter((u) => u.location)
    .map((u): [number, number] => [u.location!.latitude, u.location!.longitude]);

  if (units.isError) {
    return (
      <Alert tone="danger" role="alert" className="flex items-center justify-between gap-3">
        {t('web:ops.fieldUnits.loadError')}
        <Button variant="outline" onClick={() => void units.refetch()}>
          {t('web:ops.fieldUnits.retry')}
        </Button>
      </Alert>
    );
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
      <div className="flex min-w-0 flex-col gap-4">
        <ul aria-label={t('web:ops.fieldUnits.summaryLabel')} className="grid gap-4 sm:grid-cols-3">
          {AVAILABILITIES.map((a) => (
            <li key={a}>
              <Card className="flex flex-row items-center gap-3 p-4">
                <span className={`ist-unit--${a} size-4 shrink-0 rounded-sm`} aria-hidden />
                <span className="flex flex-col">
                  <span className="text-2xl font-bold tabular-nums">
                    {units.isSuccess ? all.filter((u) => u.availability === a).length : '—'}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t(`web:ops.availability.${a}`)}
                  </span>
                </span>
              </Card>
            </li>
          ))}
        </ul>
        <Card className="p-4">
          <form
            aria-label={t('web:ops.fieldUnits.filtersLabel')}
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => e.preventDefault()}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="u-availability">{t('web:ops.fieldUnits.availability')}</Label>
              <NativeSelect
                id="u-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value as '' | UnitAvailability)}
              >
                <option value="">{t('web:ops.fieldUnits.all')}</option>
                {AVAILABILITIES.map((a) => (
                  <option key={a} value={a}>
                    {t(`web:ops.availability.${a}`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="u-type">{t('web:ops.fieldUnits.unitType')}</Label>
              <NativeSelect
                id="u-type"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
              >
                <option value="">{t('web:ops.fieldUnits.allTypes')}</option>
                {types.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </form>
        </Card>
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('web:ops.fieldUnits.colUnit')}</TableHead>
                <TableHead>{t('web:ops.fieldUnits.colType')}</TableHead>
                <TableHead>{t('web:ops.fieldUnits.colAvailability')}</TableHead>
                <TableHead>{t('web:ops.fieldUnits.colUpdated')}</TableHead>
                <TableHead>{t('web:ops.fieldUnits.colCoordinates')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {units.isSuccess && rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    {t('web:ops.fieldUnits.empty')}
                  </TableCell>
                </TableRow>
              ) : null}
              {rows.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-bold">
                    <bdi>{u.name}</bdi>
                  </TableCell>
                  <TableCell>
                    <bdi>{u.unit_type}</bdi>
                  </TableCell>
                  <TableCell>
                    <Badge tone={`avail-${u.availability}`}>
                      <span className="size-1.5 rounded-full bg-current" aria-hidden />
                      {t(`web:ops.availability.${u.availability}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {u.location_updated_at ? (
                      <time dateTime={u.location_updated_at}>
                        {formatLastSeen(u.location_updated_at, t, i18n.language, now)}
                      </time>
                    ) : (
                      t('web:ops.fieldUnits.never')
                    )}
                  </TableCell>
                  <TableCell>
                    {u.location ? (
                      <bdi dir="ltr" className="tabular-nums">
                        {u.location.latitude.toFixed(4)}, {u.location.longitude.toFixed(4)}
                      </bdi>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
      <div className="flex flex-col gap-2 xl:sticky xl:top-4">
        <BaseMap
          label={t('web:ops.fieldUnits.mapLabel')}
          className="h-[28rem] xl:h-[calc(100vh-9rem)]"
          overlay={
            <div className="absolute bottom-3 start-3 z-[500] flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface-raised px-3 py-2 text-sm shadow-sm">
              <span className="font-bold">{t('web:ops.fieldUnits.legendUnits')}</span>
              {AVAILABILITIES.map((a) => (
                <span key={a} className="inline-flex items-center gap-1.5">
                  <span className={`ist-unit--${a} size-3 rounded-sm`} aria-hidden />
                  {t(`web:ops.availability.${a}`)}
                </span>
              ))}
            </div>
          }
        >
          <FitUnits coords={coords} />
          {rows
            .filter((u) => u.location)
            .map((u) => {
              const label = `${u.name} · ${t(`web:ops.availability.${u.availability}`)}`;
              return (
                <Marker
                  key={u.id}
                  position={[u.location!.latitude, u.location!.longitude]}
                  icon={unitMarkerIcon(u.availability)}
                  title={label}
                  eventHandlers={{ add: (e) => labelMarker(e.target as L.Marker, label) }}
                />
              );
            })}
        </BaseMap>
      </div>
    </div>
  );
}
