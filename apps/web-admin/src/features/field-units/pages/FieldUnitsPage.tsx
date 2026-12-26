// Field units (FR-021 read, D-37 writes; design Admin p07): filters, table, "New field unit" panel and an
// edit dialog. No "Active representatives" column (S2 Q11a: the API has no such field).
import { FIELD_UNIT_TYPES } from '@istigaba/config';
import {
  Alert,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  NativeSelect,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@istigaba/web-ui';
import { errorMessage, fieldErrors } from '@istigaba/web-ui/auth';
import { Truck, MapPin, Check, Pencil, Plus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Empty, LoadError, Loading } from '../../../components/QueryState';
import { formatDate, formatTime } from '../../../lib/format';
import {
  useCreateFieldUnit,
  useFieldUnits,
  useUpdateFieldUnit,
  type FieldUnit,
  type FieldUnitFilters,
  type UnitAvailability,
  type UpdateFieldUnitBody,
} from '../api/fieldUnits.api';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { FieldUnitForm, type FieldUnitErrors } from '../components/FieldUnitForm';
import { fieldUnitSchema, toLocation, type FieldUnitValues } from '../schemas/fieldUnit.schema';

const EMPTY: FieldUnitValues = {
  name: '',
  unit_type: FIELD_UNIT_TYPES[0],
  availability: 'available',
  latitude: '',
  longitude: '',
};

function validate(t: (k: string) => string, values: FieldUnitValues) {
  const parsed = fieldUnitSchema.safeParse(values);
  if (parsed.success) return { data: parsed.data, errors: {} as FieldUnitErrors };
  const errors: FieldUnitErrors = {};
  for (const issue of parsed.error.issues)
    errors[issue.path[0] as keyof FieldUnitValues] = t(issue.message);
  return { data: null, errors };
}

/** Server 422 keys (`location.latitude`) mapped onto the form fields. */
function serverErrors(error: unknown): FieldUnitErrors {
  const out: FieldUnitErrors = {};
  for (const [key, message] of Object.entries(fieldErrors(error))) {
    const field = key.replace(/^location\./, '') as keyof FieldUnitValues;
    out[field] = message;
  }
  return out;
}

function CreatePanel() {
  const { t } = useTranslation();
  const create = useCreateFieldUnit();
  const [values, setValues] = useState<FieldUnitValues>(EMPTY);
  const [errors, setErrors] = useState<FieldUnitErrors>({});
  const [saved, setSaved] = useState(false);

  function submit() {
    setSaved(false);
    const { data, errors: e } = validate(t, values);
    setErrors(e);
    if (!data) return;
    const location = toLocation(data);
    create.mutate(
      {
        name: data.name,
        unit_type: data.unit_type,
        availability: data.availability,
        ...(location ? { location } : {}),
      },
      {
        onSuccess: () => {
          setValues(EMPTY);
          setSaved(true);
        },
        onError: (error) => setErrors(serverErrors(error)),
      },
    );
  }

  const apiError =
    create.isError && Object.keys(fieldErrors(create.error)).length === 0
      ? errorMessage(t, create.error)
      : null;

  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="flex items-center gap-2 border-b border-border pb-3 text-base font-bold">
        <Truck aria-hidden className="size-5" />
        {t('web:admin.fieldUnits.newTitle')}
      </h2>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FieldUnitForm
          values={values}
          errors={errors}
          onChange={setValues}
          availabilityLabel={t('web:admin.fieldUnits.initialAvailability')}
          availabilityAs="radio"
        />
        {apiError ? (
          <Alert tone="danger" role="alert">
            {apiError}
          </Alert>
        ) : null}
        {saved ? (
          <Alert tone="success" role="status">
            {t('web:admin.saved')}
          </Alert>
        ) : null}
        <Button type="submit" disabled={create.isPending}>
          <Plus aria-hidden />
          {t('web:admin.fieldUnits.create')}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">{t('web:admin.fieldUnits.footNote')}</p>
    </Card>
  );
}

function toValues(unit: FieldUnit): FieldUnitValues {
  return {
    name: unit.name,
    unit_type: unit.unit_type,
    availability: unit.availability,
    latitude: unit.location ? String(unit.location.latitude) : '',
    longitude: unit.location ? String(unit.location.longitude) : '',
  };
}

function EditDialog({ unit, onClose }: { unit: FieldUnit | null; onClose: () => void }) {
  const { t } = useTranslation();
  const update = useUpdateFieldUnit();
  const [values, setValues] = useState<FieldUnitValues>(EMPTY);
  const [errors, setErrors] = useState<FieldUnitErrors>({});
  const { reset } = update;

  useEffect(() => {
    if (unit) {
      setValues(toValues(unit));
      setErrors({});
      reset();
    }
  }, [unit, reset]);

  function submit() {
    if (!unit) return;
    const { data, errors: e } = validate(t, values);
    setErrors(e);
    if (!data) return;
    const before = toValues(unit);
    const body: UpdateFieldUnitBody = {};
    if (data.name !== before.name) body.name = data.name;
    if (data.unit_type !== before.unit_type) body.unit_type = data.unit_type;
    if (data.availability !== before.availability) body.availability = data.availability;
    const location = toLocation(data);
    if (location && (data.latitude !== before.latitude || data.longitude !== before.longitude)) {
      body.location = location;
    }
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    update.mutate(
      { id: unit.id, body },
      { onSuccess: onClose, onError: (error) => setErrors(serverErrors(error)) },
    );
  }

  const apiError =
    update.isError && Object.keys(fieldErrors(update.error)).length === 0
      ? errorMessage(t, update.error)
      : null;

  return (
    <Dialog
      open={unit !== null}
      onOpenChange={(open) => (open || update.isPending ? undefined : onClose())}
    >
      <DialogContent closeLabel={t('web:admin.close')} aria-describedby={undefined}>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('web:admin.fieldUnits.editTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <FieldUnitForm
              values={values}
              errors={errors}
              onChange={setValues}
              {...(unit ? { storedType: unit.unit_type } : {})}
              availabilityLabel={t('web:admin.fieldUnits.availabilityField')}
              availabilityAs="select"
            />
            {apiError ? (
              <Alert tone="danger" role="alert">
                {apiError}
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>
              {t('web:admin.cancel')}
            </Button>
            <Button type="submit" disabled={update.isPending}>
              <Check aria-hidden />
              {t('web:admin.fieldUnits.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FieldUnitsPage() {
  const { t } = useTranslation();
  const id = useId();
  const [filters, setFilters] = useState<FieldUnitFilters>({ availability: '', unitType: '' });
  const [editing, setEditing] = useState<FieldUnit | null>(null);
  const units = useFieldUnits(filters);
  const all = useFieldUnits();
  // Type filter: the four seeded types plus any other value stored on a unit (S2 Q13).
  const types = [
    ...new Set([
      ...(FIELD_UNIT_TYPES as readonly string[]),
      ...(all.data ?? []).map((u) => u.unit_type),
    ]),
  ];

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <Card className="min-w-0 gap-0 overflow-hidden p-0">
        <div className="grid grid-cols-1 gap-4 border-b border-border p-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-availability`}>{t('web:admin.fieldUnits.availability')}</Label>
            <NativeSelect
              id={`${id}-availability`}
              value={filters.availability}
              onChange={(e) =>
                setFilters((f) => ({ ...f, availability: e.target.value as UnitAvailability | '' }))
              }
            >
              <option value="">{t('web:admin.fieldUnits.all')}</option>
              {(['available', 'busy', 'offline'] as const).map((a) => (
                <option key={a} value={a}>
                  {t(`web:admin.fieldUnits.availabilityLabels.${a}`)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-type`}>{t('web:admin.fieldUnits.unitType')}</Label>
            <NativeSelect
              id={`${id}-type`}
              aria-busy={all.isLoading}
              value={filters.unitType}
              onChange={(e) => setFilters((f) => ({ ...f, unitType: e.target.value }))}
            >
              <option value="">{t('web:admin.fieldUnits.allTypes')}</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        {units.isLoading ? (
          <Loading />
        ) : units.isError ? (
          <LoadError error={units.error} onRetry={() => void units.refetch()} />
        ) : (units.data ?? []).length === 0 ? (
          <Empty />
        ) : (
          <Table aria-label={t('web:admin.fieldUnits.title')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('web:admin.fieldUnits.colUnit')}</TableHead>
                <TableHead>{t('web:admin.fieldUnits.colType')}</TableHead>
                <TableHead>{t('web:admin.fieldUnits.colAvailability')}</TableHead>
                <TableHead>{t('web:admin.fieldUnits.colLocation')}</TableHead>
                <TableHead>{t('web:admin.fieldUnits.colLocationUpdated')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('web:admin.users.colActions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(units.data ?? []).map((unit) => (
                <TableRow key={unit.id}>
                  <TableCell mobileLabel={t('web:admin.fieldUnits.colUnit')} className="font-bold">
                    <bdi>{unit.name}</bdi>
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.fieldUnits.colType')}>
                    <bdi>{unit.unit_type}</bdi>
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.fieldUnits.colAvailability')}>
                    <AvailabilityBadge value={unit.availability} />
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.fieldUnits.colLocation')}>
                    {unit.location ? (
                      <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                        <MapPin aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                        <span
                          dir="ltr"
                          className="num wrap-anywhere"
                          aria-describedby={`unit-coords-${unit.id}`}
                        >{`${unit.location.latitude.toFixed(4)}, ${unit.location.longitude.toFixed(4)}`}</span>
                        <span className="sr-only" id={`unit-coords-${unit.id}`}>
                          {t('web:admin.fieldUnits.coordinateOrder')}
                        </span>
                      </span>
                    ) : (
                      t('web:admin.none')
                    )}
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.fieldUnits.colLocationUpdated')}>
                    {unit.location_updated_at ? (
                      <time
                        dir="ltr"
                        className="num inline-flex flex-col items-start"
                        dateTime={unit.location_updated_at}
                      >
                        <span className="font-semibold">
                          {formatTime(unit.location_updated_at).slice(0, 5)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(unit.location_updated_at)}
                        </span>
                      </time>
                    ) : (
                      t('web:admin.none')
                    )}
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.users.colActions')}>
                    <div className="flex justify-end">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={t('web:admin.fieldUnits.edit', { name: unit.name })}
                        onClick={() => setEditing(unit)}
                      >
                        <Pencil aria-hidden />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <CreatePanel />
      <EditDialog unit={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
