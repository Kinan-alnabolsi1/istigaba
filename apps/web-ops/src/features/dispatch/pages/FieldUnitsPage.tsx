// Field units (design p09, FR-021): counts by availability, filters, table and map. Availability and
// location are set by each unit's representative (D-21); this page only reads and stays live through
// `field_unit.updated`. Availability is a labelled badge plus a coloured square, never colour alone.
import {
  LoadingSkeleton,
  Skeleton,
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
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker } from 'react-leaflet';
import { BaseMap, labelMarker, unitMarkerIcon } from '../../../components/map';
import { type UnitAvailability, useFieldUnitsList } from '../api/dispatch.api';
import { useMinuteClock } from '../hooks/useMinuteClock';
import { formatLastSeen } from '../lib/lastSeen';

const AVAILABILITIES: readonly UnitAvailability[] = ['available', 'busy', 'offline'];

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
        <ul aria-label={t('web:ops.fieldUnits.summaryLabel')} className="grid grid-cols-3 gap-2">
          {AVAILABILITIES.map((a) => (
            <li key={a}>
              <Card className="flex flex-row flex-wrap items-center gap-2 p-2 sm:gap-3 sm:p-4">
                <span className={`ist-unit--${a} size-3 shrink-0 rounded-full`} aria-hidden />
                <span className="flex flex-col">
                  <span className="text-2xl font-bold tabular-nums">
                    {units.isSuccess ? (
                      all.filter((u) => u.availability === a).length
                    ) : (
                      <Skeleton className="h-7 w-8" />
                    )}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground sm:text-sm">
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
                aria-busy={units.isLoading}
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
          {units.isLoading ? (
            <LoadingSkeleton label={t('common:loading')} />
          ) : (
            <Table aria-label={t('web:ops.fieldUnits.title')}>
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
                    <TableCell mobileLabel={t('web:ops.fieldUnits.colUnit')} className="font-bold">
                      <bdi>{u.name}</bdi>
                    </TableCell>
                    <TableCell mobileLabel={t('web:ops.fieldUnits.colType')}>
                      <bdi>{u.unit_type}</bdi>
                    </TableCell>
                    <TableCell mobileLabel={t('web:ops.fieldUnits.colAvailability')}>
                      <Badge tone={`avail-${u.availability}`}>
                        <span className="size-1.5 rounded-full bg-current" aria-hidden />
                        {t(`web:ops.availability.${u.availability}`)}
                      </Badge>
                    </TableCell>
                    <TableCell
                      mobileLabel={t('web:ops.fieldUnits.colUpdated')}
                      className="tabular-nums"
                    >
                      {u.location_updated_at ? (
                        <time dateTime={u.location_updated_at}>
                          {formatLastSeen(u.location_updated_at, t, i18n.language, now)}
                        </time>
                      ) : (
                        t('web:ops.fieldUnits.never')
                      )}
                    </TableCell>
                    <TableCell mobileLabel={t('web:ops.fieldUnits.colCoordinates')}>
                      {u.location ? (
                        <bdi dir="ltr" className="inline-flex flex-col tabular-nums">
                          <span>{u.location.latitude.toFixed(4)},</span>{' '}
                          <span>{u.location.longitude.toFixed(4)}</span>
                        </bdi>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
      <div className="flex min-w-0 flex-col gap-2 max-xl:order-first xl:sticky xl:top-4">
        <BaseMap
          dataReady={!units.isLoading}
          fitPoints={coords}
          label={t('web:ops.fieldUnits.mapLabel')}
          className="h-[clamp(320px,46dvh,480px)] xl:h-[calc(100vh-9rem)]"
        >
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
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-bold">{t('web:ops.fieldUnits.legendUnits')}</span>
          {AVAILABILITIES.map((a) => (
            <span key={a} className="inline-flex items-center gap-1.5">
              <span className={`ist-unit--${a} size-3 rounded-sm`} aria-hidden />
              {t(`web:ops.availability.${a}`)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
