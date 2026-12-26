// Assign / reassign a report to a field unit (design p06, FR-021, FR-026, D-01, S7-D17). Unit type filter
// defaults to the report type's suggested authority; distance comes from each unit's last sent location;
// offline units (and, when reassigning, the current unit) cannot be chosen. The server decides everything
// else (status, one active assignment, D-21) and answers 409 with a localized code.
import {
  LoadingSkeleton,
  Alert,
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  NativeSelect,
  cn,
} from '@istigaba/web-ui';
import type L from 'leaflet';
import { Car, Check, Info } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker } from 'react-leaflet';
import {
  BaseMap,
  type MarkerSeverity,
  labelMarker,
  reportMarkerIcon,
  unitMarkerIcon,
} from '../../../components/map';
import {
  type FieldUnit,
  type UnitAvailability,
  useAssignReport,
  useFieldUnitsList,
  useReassignReport,
} from '../api/dispatch.api';
import { dispatchErrorMessage } from '../lib/errors';
import { useMinuteClock } from '../hooks/useMinuteClock';
import { formatLastSeen } from '../lib/lastSeen';
import { distanceKm, formatKm, suggestedUnitTypes } from '../lib/units';

export const MAX_REASSIGN_NOTE = 1000;
const SUGGESTED = '__suggested';
const AVAILABILITIES: readonly UnitAvailability[] = ['available', 'busy', 'offline'];

export interface DispatchReport {
  id: string;
  reference: string;
  typeName: string;
  category: string;
  severity: MarkerSeverity | null;
  area: string | null;
  location: { latitude: number; longitude: number } | null;
}

export interface AssignUnitDialogProps {
  report: DispatchReport;
  /** The report type's suggested authority (`responsible_authority`), when known. */
  authority: string | null;
  mode: 'assign' | 'reassign';
  /** Unit of the active assignment, when reassigning. */
  currentUnitId?: number | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (unitName: string) => void;
}

interface Row {
  unit: FieldUnit;
  km: number | null;
  disabled: boolean;
  current: boolean;
}

export function AssignUnitDialog({
  report,
  authority,
  mode,
  currentUnitId,
  open,
  onOpenChange,
  onDone,
}: AssignUnitDialogProps) {
  const { t, i18n } = useTranslation();
  const units = useFieldUnitsList(open);
  const now = useMinuteClock();
  const assign = useAssignReport(report.id);
  const reassign = useReassignReport(report.id);
  const mutation = mode === 'assign' ? assign : reassign;
  const unitTypes = useMemo(() => (units.data ?? []).map((u) => u.unit_type), [units.data]);
  const suggested = useMemo(() => suggestedUnitTypes(authority, unitTypes), [authority, unitTypes]);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [availability, setAvailability] = useState<'' | UnitAvailability>('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const typeId = useId();
  const availabilityId = useId();
  const noteId = useId();
  const listName = useId();

  // Until the dispatcher picks a filter, the suggested authority is the default (design p06).
  const effectiveType = typeFilter ?? (suggested.length > 0 ? SUGGESTED : '');

  const rows: Row[] = useMemo(() => {
    const all = (units.data ?? []).map((unit): Row => {
      const current = mode === 'reassign' && unit.id === currentUnitId;
      return {
        unit,
        km: report.location && unit.location ? distanceKm(report.location, unit.location) : null,
        current,
        disabled: current || unit.availability === 'offline',
      };
    });
    return all
      .filter(({ unit }) =>
        effectiveType === SUGGESTED
          ? suggested.includes(unit.unit_type)
          : effectiveType === '' || unit.unit_type === effectiveType,
      )
      .filter(({ unit }) => availability === '' || unit.availability === availability)
      .sort((a, b) => {
        if (a.km !== null && b.km !== null) return a.km - b.km;
        if (a.km !== null) return -1;
        if (b.km !== null) return 1;
        return a.unit.name.localeCompare(b.unit.name, i18n.language);
      });
  }, [
    units.data,
    mode,
    currentUnitId,
    report.location,
    effectiveType,
    suggested,
    availability,
    i18n.language,
  ]);

  const selected = rows.find((r) => r.unit.id === selectedId && !r.disabled)?.unit ?? null;
  const noteTooLong = [...note.trim()].length > MAX_REASSIGN_NOTE;
  const types = [...new Set(unitTypes)].sort((a, b) => a.localeCompare(b, i18n.language));

  const reset = () => {
    setSelectedId(null);
    setNote('');
    setTypeFilter(null);
    setAvailability('');
    assign.reset();
    reassign.reset();
  };

  const submit = () => {
    if (!selected || noteTooLong) return;
    const done = () => {
      const name = selected.name;
      reset();
      onDone(name);
    };
    if (mode === 'assign') assign.mutate(selected.id, { onSuccess: done });
    else reassign.mutate({ fieldUnitId: selected.id, note }, { onSuccess: done });
  };

  const center: [number, number] | undefined = report.location
    ? [report.location.latitude, report.location.longitude]
    : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent closeLabel={t('web:ops.dispatch.cancel')} className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            {t(mode === 'assign' ? 'web:ops.dispatch.title' : 'web:ops.dispatch.reassignTitle')}
          </DialogTitle>
          <DialogDescription>
            <bdi>{report.typeName}</bdi> · <bdi className="tabular-nums">{report.reference}</bdi>
            {report.area ? (
              <>
                {' · '}
                <bdi>{report.area}</bdi>
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={typeId}>{t('web:ops.dispatch.unitType')}</Label>
                  <NativeSelect
                    aria-busy={units.isLoading}
                    id={typeId}
                    value={effectiveType}
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    {suggested.length > 0 ? (
                      <option value={SUGGESTED}>
                        {t('web:ops.dispatch.suggested', { types: suggested.join('، ') })}
                      </option>
                    ) : null}
                    <option value="">{t('web:ops.dispatch.allTypes')}</option>
                    {types.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={availabilityId}>{t('web:ops.dispatch.availability')}</Label>
                  <NativeSelect
                    id={availabilityId}
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as '' | UnitAvailability)}
                  >
                    <option value="">{t('web:ops.dispatch.all')}</option>
                    {AVAILABILITIES.map((a) => (
                      <option key={a} value={a}>
                        {t(`web:ops.availability.${a}`)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              {units.isLoading ? (
                <LoadingSkeleton label={t('common:loading')} layout="list" rows={3} />
              ) : units.isError ? (
                <Alert tone="danger" role="alert">
                  {t('web:ops.dispatch.loadError')}
                </Alert>
              ) : (
                <fieldset className="flex max-h-[22rem] flex-col gap-2 overflow-y-auto pe-1">
                  <legend className="sr-only">{t('web:ops.dispatch.unitsLabel')}</legend>
                  {units.isSuccess && rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('web:ops.dispatch.empty')}</p>
                  ) : null}
                  {rows.map(({ unit, km, disabled, current }) => {
                    const checked = selected?.id === unit.id;
                    return (
                      <label
                        key={unit.id}
                        className={cn(
                          'flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors',
                          checked ? 'border-2 border-primary' : 'border-border',
                          disabled
                            ? 'cursor-not-allowed bg-muted/60 opacity-70'
                            : 'cursor-pointer hover:bg-state-hover',
                        )}
                      >
                        <input
                          type="radio"
                          name={listName}
                          value={unit.id}
                          checked={checked}
                          disabled={disabled}
                          aria-label={unit.name}
                          onChange={() => setSelectedId(unit.id)}
                          className="size-5 shrink-0 accent-primary"
                        />
                        <span
                          className={cn(
                            'grid size-9 shrink-0 place-items-center rounded-md',
                            `ist-unit--${unit.availability}`,
                          )}
                          aria-hidden
                        >
                          <Car className="size-4" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-base font-bold">
                            <bdi>{unit.name}</bdi>
                          </span>
                          <span className="truncate text-sm text-muted-foreground">
                            <bdi>{unit.unit_type}</bdi> ·{' '}
                            {current
                              ? t('web:ops.dispatch.current')
                              : unit.location_updated_at
                                ? t('web:ops.dispatch.locationUpdated', {
                                    time: formatLastSeen(
                                      unit.location_updated_at,
                                      t,
                                      i18n.language,
                                      now,
                                    ),
                                  })
                                : t('web:ops.dispatch.noLocation')}
                          </span>
                        </span>
                        {km !== null ? (
                          <bdi className="shrink-0 text-sm font-bold tabular-nums">
                            {t('web:ops.dispatch.distance', { km: formatKm(km, i18n.language) })}
                          </bdi>
                        ) : null}
                        <Badge tone={`avail-${unit.availability}`} className="shrink-0">
                          <span className="size-1.5 rounded-full bg-current" aria-hidden />
                          {t(`web:ops.availability.${unit.availability}`)}
                        </Badge>
                      </label>
                    );
                  })}
                </fieldset>
              )}
              <p className="text-sm text-muted-foreground">{t('web:ops.dispatch.offlineHint')}</p>
            </div>
            <div className="flex flex-col gap-2">
              <BaseMap
                dataReady={!units.isLoading}
                center={center}
                zoom={13}
                label={t('web:ops.dispatch.mapLabel')}
                className="h-72 lg:h-[22rem]"
              >
                {report.location ? (
                  <Marker
                    position={[report.location.latitude, report.location.longitude]}
                    icon={reportMarkerIcon(report.category, report.severity, true, report.typeName)}
                    zIndexOffset={3000}
                    eventHandlers={{
                      add: (e) =>
                        labelMarker(e.target as L.Marker, `${report.typeName} ${report.reference}`),
                    }}
                  />
                ) : null}
                {rows
                  .filter((r) => r.unit.location)
                  .map(({ unit, disabled }) => {
                    const label = `${unit.name} · ${t(`web:ops.availability.${unit.availability}`)}`;
                    return (
                      <Marker
                        key={unit.id}
                        position={[unit.location!.latitude, unit.location!.longitude]}
                        icon={unitMarkerIcon(unit.availability)}
                        title={label}
                        eventHandlers={{
                          add: (e) => labelMarker(e.target as L.Marker, label),
                          click: () => {
                            if (!disabled) setSelectedId(unit.id);
                          },
                        }}
                      />
                    );
                  })}
              </BaseMap>
              <p className="text-sm text-muted-foreground">{t('web:ops.dispatch.distanceNote')}</p>
            </div>
          </div>
          {mode === 'reassign' ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={noteId} className="text-sm font-bold">
                {t('web:ops.dispatch.note')}
              </label>
              <textarea
                id={noteId}
                dir="auto"
                rows={2}
                value={note}
                aria-invalid={noteTooLong}
                onChange={(e) => setNote(e.target.value)}
                className="rounded-md border border-input bg-card px-3 py-2 text-base text-start focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-destructive"
              />
              <div className="flex items-start justify-between gap-3 text-sm">
                <p className="text-muted-foreground">{t('web:ops.dispatch.noteHint')}</p>
                <bdi dir="ltr" className="shrink-0 text-muted-foreground tabular-nums">
                  {t('web:ops.dispatch.counter', {
                    count: [...note.trim()].length,
                    max: MAX_REASSIGN_NOTE,
                  })}
                </bdi>
              </div>
              {noteTooLong ? (
                <p className="text-sm font-bold text-danger-text">
                  {t('web:ops.dispatch.noteTooLong', { max: MAX_REASSIGN_NOTE })}
                </p>
              ) : null}
            </div>
          ) : null}
          <Alert tone="info" className="flex gap-3">
            <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>
              {t(mode === 'assign' ? 'web:ops.dispatch.info' : 'web:ops.dispatch.reassignInfo')}
            </span>
          </Alert>
          {mutation.isError ? (
            <Alert tone="danger" role="alert">
              {dispatchErrorMessage(mutation.error, t)}
            </Alert>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('web:ops.dispatch.cancel')}
          </Button>
          <Button onClick={submit} disabled={!selected || noteTooLong || mutation.isPending}>
            <Check aria-hidden />
            {mutation.isPending
              ? t('web:ops.dispatch.submitting')
              : selected
                ? t(
                    mode === 'assign'
                      ? 'web:ops.dispatch.submit'
                      : 'web:ops.dispatch.submitReassign',
                    {
                      unit: selected.name,
                    },
                  )
                : t('web:ops.dispatch.choose')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
