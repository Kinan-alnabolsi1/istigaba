// Edit report data (design p07, FR-024): type, administrative area, severity (segmented, with the previous
// value), description, location text, latitude/longitude, and the audit note. Sends only changed fields.
import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  NativeSelect,
  cn,
} from '@istigaba/web-ui';
import { Check, Info } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ReportDetail,
  type Severity,
  useManualReportTypes,
  useUpdateReport,
} from '../api/reports.api';
import { actionErrorMessage } from '../lib/actionError';
import { shortRef } from '../lib/format';
import {
  MAX_AREA,
  MAX_DESCRIPTION,
  MAX_LOCATION_TEXT,
  type EditErrors,
  type EditValues,
  buildUpdate,
  charCount,
  editValuesOf,
} from '../lib/workflowForms';

const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high', 'critical'];
// Badge tokens (contrast-checked in both themes) with the solid colour as a 2 px border, plus a check icon.
const SELECTED: Record<Severity, string> = {
  low: 'border-2 border-sev-low-solid bg-sev-low-bg text-sev-low-fg',
  medium: 'border-2 border-sev-medium-solid bg-sev-medium-bg text-sev-medium-fg',
  high: 'border-2 border-sev-high-solid bg-sev-high-bg text-sev-high-fg',
  critical: 'border-2 border-sev-critical-solid bg-sev-critical-bg text-sev-critical-fg',
};

const inputClass =
  'h-11 w-full rounded-md border border-input bg-card px-3 text-base text-start focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-destructive';

function Field({
  id,
  label,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-bold text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function EditReportDialog({
  report,
  open,
  onOpenChange,
  onSaved,
}: {
  report: ReportDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const initial = editValuesOf(report);
  const [values, setValues] = useState<EditValues>(initial);
  const [errors, setErrors] = useState<EditErrors>({});
  const types = useManualReportTypes(open);
  const update = useUpdateReport(report.id);
  const ids = {
    type: useId(),
    area: useId(),
    description: useId(),
    locationText: useId(),
    latitude: useId(),
    longitude: useId(),
  };
  const set = <K extends keyof EditValues>(key: K, value: EditValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const message = (key: keyof EditErrors, max?: number) =>
    errors[key] ? t(`web:ops.edit.${errors[key]}`, { max }) : undefined;
  const describedBy = (id: string, key: keyof EditErrors) =>
    errors[key] ? `${id}-error` : undefined;

  // The current type stays selectable even if it is not a manual type (an SOS report keeps its type).
  const typeOptions = [
    ...(types.data ?? []),
    ...((types.data ?? []).some((type) => type.id === report.report_type.id)
      ? []
      : [{ ...report.report_type, responsible_authority: '' }]),
  ];

  const submit = () => {
    const result = buildUpdate(initial, values);
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0) return;
    update.mutate(result.body, { onSuccess: onSaved });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setValues(editValuesOf(report));
          setErrors({});
          update.reset();
        }
        onOpenChange(next);
      }}
    >
      <DialogContent closeLabel={t('web:ops.edit.cancel')} className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('web:ops.edit.title')}</DialogTitle>
          <DialogDescription>
            {t('web:ops.edit.subtitle', {
              type: report.report_type.name,
              reference: shortRef(report.id).slice(1),
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
            <Field id={ids.type} label={t('web:ops.edit.type')}>
              <NativeSelect
                aria-busy={types.isLoading}
                id={ids.type}
                value={values.reportTypeId}
                onChange={(e) => set('reportTypeId', e.target.value)}
              >
                {typeOptions.map((type) => (
                  <option key={type.id} value={String(type.id)}>
                    {type.name} · {type.category}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={ids.area} label={t('web:ops.edit.area')} error={message('area', MAX_AREA)}>
              <input
                id={ids.area}
                dir="auto"
                className={inputClass}
                value={values.area}
                aria-invalid={Boolean(errors.area)}
                aria-describedby={describedBy(ids.area, 'area')}
                onChange={(e) => set('area', e.target.value)}
              />
            </Field>
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-bold">{t('web:ops.edit.severity')}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SEVERITIES.map((severity) => {
                const active = values.severity === severity;
                return (
                  <button
                    key={severity}
                    type="button"
                    aria-pressed={active}
                    onClick={() => set('severity', severity)}
                    className={cn(
                      'inline-flex h-11 items-center justify-center gap-1.5 rounded-md border-[1.5px] text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                      active ? SELECTED[severity] : 'border-input bg-card hover:bg-state-hover',
                    )}
                  >
                    {active ? <Check className="size-4" aria-hidden /> : null}
                    {t(`reports:severity.${severity}`)}
                  </button>
                );
              })}
            </div>
            {values.severity !== initial.severity ? (
              <p className="text-sm text-muted-foreground">
                {t('web:ops.edit.previous', {
                  value: initial.severity
                    ? t(`reports:severity.${initial.severity}`)
                    : t('web:ops.edit.noSeverity'),
                })}
              </p>
            ) : null}
          </fieldset>
          <Field
            id={ids.description}
            label={t('web:ops.edit.description')}
            error={message('description', MAX_DESCRIPTION)}
          >
            <textarea
              id={ids.description}
              dir="auto"
              rows={4}
              className={cn(inputClass, 'h-auto py-2')}
              value={values.description}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={describedBy(ids.description, 'description')}
              onChange={(e) => set('description', e.target.value)}
            />
            <bdi dir="ltr" className="self-end text-sm text-muted-foreground tabular-nums">
              {t('web:ops.edit.counter', {
                count: charCount(values.description.trim()),
                max: MAX_DESCRIPTION,
              })}
            </bdi>
          </Field>
          <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
            <Field
              id={ids.locationText}
              label={t('web:ops.edit.locationText')}
              error={message('locationText', MAX_LOCATION_TEXT)}
            >
              <input
                id={ids.locationText}
                dir="auto"
                className={inputClass}
                value={values.locationText}
                aria-invalid={Boolean(errors.locationText)}
                aria-describedby={describedBy(ids.locationText, 'locationText')}
                onChange={(e) => set('locationText', e.target.value)}
              />
            </Field>
            <Field id={ids.latitude} label={t('web:ops.edit.latitude')} error={message('latitude')}>
              <input
                id={ids.latitude}
                dir="ltr"
                inputMode="decimal"
                className={cn(inputClass, 'tabular-nums')}
                value={values.latitude}
                aria-invalid={Boolean(errors.latitude)}
                aria-describedby={describedBy(ids.latitude, 'latitude')}
                onChange={(e) => set('latitude', e.target.value)}
              />
            </Field>
            <Field
              id={ids.longitude}
              label={t('web:ops.edit.longitude')}
              error={message('longitude')}
            >
              <input
                id={ids.longitude}
                dir="ltr"
                inputMode="decimal"
                className={cn(inputClass, 'tabular-nums')}
                value={values.longitude}
                aria-invalid={Boolean(errors.longitude)}
                aria-describedby={describedBy(ids.longitude, 'longitude')}
                onChange={(e) => set('longitude', e.target.value)}
              />
            </Field>
          </div>
          <Alert tone="info" className="flex gap-3">
            <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>{t('web:ops.edit.auditNote')}</span>
          </Alert>
          {errors.form ? (
            <Alert tone="warning" role="alert">
              {t(`web:ops.edit.${errors.form}`)}
            </Alert>
          ) : null}
          {update.isError ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(update.error, t)}
            </Alert>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('web:ops.edit.cancel')}
          </Button>
          <Button onClick={submit} disabled={update.isPending}>
            <Check aria-hidden />
            {update.isPending ? t('web:ops.edit.saving') : t('web:ops.edit.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
