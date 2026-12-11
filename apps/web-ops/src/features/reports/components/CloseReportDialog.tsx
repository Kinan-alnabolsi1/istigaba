// Close report (design p08, FR-028): common reason chips, mandatory reason (1–1000 characters, the reporter
// sees it, D-26), warning about the consequences (D-03: the active mission is cancelled), "Go back" / "Close
// report".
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
  cn,
} from '@istigaba/web-ui';
import { Check, TriangleAlert, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ReportDetail, useCloseReport } from '../api/reports.api';
import { actionErrorMessage } from '../lib/actionError';
import { shortRef } from '../lib/format';
import { MAX_CLOSE_REASON, charCount, closeReasonError } from '../lib/workflowForms';

const REASONS = ['resolved', 'duplicate', 'false', 'cancelled'] as const;

export function CloseReportDialog({
  report,
  open,
  onOpenChange,
  onClosed,
}: {
  report: ReportDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClosed: () => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const close = useCloseReport(report.id);
  const reasonId = useId();
  const hintId = useId();
  const errorId = useId();
  const labels = REASONS.map((key) => t(`web:ops.close.reasons.${key}`));
  const selected = labels.find((label) => reason.startsWith(label));
  const invalid = closeReasonError(reason);

  const choose = (label: string) => {
    const rest = selected ? reason.slice(selected.length).replace(/^:\s*/, '') : reason;
    setReason(rest.trim() === '' ? label : `${label}: ${rest.trim()}`);
  };

  const submit = () => {
    setTouched(true);
    if (invalid) return;
    close.mutate(reason.trim(), {
      onSuccess: () => {
        setReason('');
        setTouched(false);
        onClosed();
      },
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent closeLabel={t('web:ops.close.back')} className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('web:ops.close.title')}</DialogTitle>
          <DialogDescription>
            {t('web:ops.close.subtitle', {
              type: report.report_type.name,
              reference: shortRef(report.id).slice(1),
              status: t(`reports:status.${report.status}`),
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-bold">{t('web:ops.close.commonReasons')}</legend>
            <div className="flex flex-wrap gap-2">
              {labels.map((label) => {
                const active = label === selected;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => choose(label)}
                    className={cn(
                      'inline-flex h-10 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-input bg-card text-foreground hover:bg-state-hover',
                    )}
                  >
                    {active ? <Check className="size-4" aria-hidden /> : null}
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={reasonId} className="text-sm font-bold">
              {t('web:ops.close.reason')}
            </label>
            <textarea
              id={reasonId}
              dir="auto"
              rows={4}
              value={reason}
              required
              aria-invalid={touched && invalid !== null}
              aria-describedby={`${hintId}${touched && invalid ? ` ${errorId}` : ''}`}
              onChange={(e) => setReason(e.target.value)}
              className="rounded-md border border-input bg-card px-3 py-2 text-base text-start focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-destructive"
            />
            <div className="flex items-start justify-between gap-3 text-sm">
              <p id={hintId} className="text-muted-foreground">
                {t('web:ops.close.reasonHint')}
              </p>
              <bdi dir="ltr" className="shrink-0 text-muted-foreground tabular-nums">
                {t('web:ops.close.counter', {
                  count: charCount(reason.trim()),
                  max: MAX_CLOSE_REASON,
                })}
              </bdi>
            </div>
            {touched && invalid ? (
              <p id={errorId} className="text-sm font-bold text-danger-text">
                {t(`web:ops.close.${invalid}`, { max: MAX_CLOSE_REASON })}
              </p>
            ) : null}
          </div>
          <Alert tone="warning" className="flex gap-3">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span className="flex flex-col gap-1">
              <span>{t('web:ops.close.warning')}</span>
              {report.active_assignment &&
              report.active_assignment.mission_status !== 'mission_completed' ? (
                // D-03: an early close cancels the active mission and tells the unit.
                <strong>
                  {t('web:ops.close.activeAssignment', {
                    unit: report.active_assignment.field_unit.name,
                  })}
                </strong>
              ) : null}
            </span>
          </Alert>
          {close.isError ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(close.error, t)}
            </Alert>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('web:ops.close.back')}
          </Button>
          <Button variant="destructive" onClick={submit} disabled={close.isPending}>
            <X aria-hidden />
            {close.isPending ? t('web:ops.close.submitting') : t('web:ops.close.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
