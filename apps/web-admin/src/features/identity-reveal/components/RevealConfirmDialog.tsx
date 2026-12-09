// Step 2 (design Admin p10): the audited confirmation. The reveal is sent only from here, after a
// non-blank reason (at most 1000 characters) and the responsibility statement. The IP row says the server
// records it (S4 Q2): no API returns the caller's IP before the request.
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Label,
  cn,
} from '@istigaba/web-ui';
import { errorMessage } from '@istigaba/web-ui/auth';
import { Eye, Lock, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { REASON_MAX, confirmSchema, reasonLength } from '../schemas/reveal.schema';

interface Props {
  reportId: string | null;
  actorName: string;
  pending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

type Errors = Partial<Record<'reason' | 'acknowledged', string>>;

export function RevealConfirmDialog({
  reportId,
  actorName,
  pending,
  error,
  onCancel,
  onConfirm,
}: Props) {
  const { t } = useTranslation();
  const id = useId();
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const length = reasonLength(reason);

  const close = () => {
    setReason('');
    setAcknowledged(false);
    setErrors({});
    onCancel();
  };

  const rows: [string, ReactNode][] = [
    [t('web:admin.identityReveal.confirm.actor'), `${actorName} · ${t('web:admin.role')}`],
    [
      t('web:admin.identityReveal.confirm.report'),
      <span key="r" dir="ltr" className="code text-xs">
        {reportId}
      </span>,
    ],
    [t('web:admin.identityReveal.confirm.ip'), t('web:admin.identityReveal.confirm.ipValue')],
    [t('web:admin.identityReveal.confirm.time'), t('web:admin.identityReveal.confirm.timeValue')],
  ];

  return (
    <Dialog
      open={reportId !== null}
      onOpenChange={(open) => (open || pending ? undefined : close())}
    >
      <DialogContent
        closeLabel={t('web:admin.close')}
        overlayClassName="bg-scrim-sensitive"
        className="max-w-2xl border-2 border-sensitive-border shadow-sensitive [&>button:last-child]:text-sensitive-header-fg [&>button:last-child]:hover:bg-sensitive-strip"
      >
        <div className="flex items-center gap-4 bg-sensitive-header px-6 py-5 pe-16 text-sensitive-header-fg">
          <span
            aria-hidden
            className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-sensitive-strip"
          >
            <Lock className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide uppercase">
              {t('web:admin.identityReveal.confirm.eyebrow')}
            </p>
            <DialogTitle className="text-sensitive-header-fg">
              {t('web:admin.identityReveal.confirm.title')}
            </DialogTitle>
          </div>
        </div>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = confirmSchema.safeParse({ reason, acknowledged });
            if (!parsed.success) {
              const next: Errors = {};
              for (const issue of parsed.error.issues) {
                const key = issue.path[0];
                if ((key === 'reason' || key === 'acknowledged') && next[key] === undefined) {
                  next[key] = t(issue.message, { max: REASON_MAX });
                }
              }
              setErrors(next);
              return;
            }
            setErrors({});
            onConfirm(parsed.data.reason);
          }}
        >
          <DialogBody>
            <DialogDescription className="text-base text-foreground">
              {t('web:admin.identityReveal.confirm.intro')}
            </DialogDescription>
            <div className="overflow-hidden rounded-lg border border-callout-danger-border">
              <Alert
                tone="danger"
                className="flex items-start gap-2.5 rounded-none border-0 border-b border-callout-danger-border"
              >
                <TriangleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                <span>
                  <strong>{t('web:admin.identityReveal.confirm.warningTitle')}</strong>{' '}
                  {t('web:admin.identityReveal.confirm.warningText')}
                </span>
              </Alert>
              <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-3 px-5 py-4 text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="font-bold">{label}</dt>
                    <dd className="min-w-0 break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-reason`}>{t('web:admin.identityReveal.confirm.reason')}</Label>
              <textarea
                id={`${id}-reason`}
                rows={4}
                autoComplete="off"
                dir="auto"
                value={reason}
                aria-invalid={errors.reason ? true : undefined}
                aria-describedby={`${id}-reason-hint ${id}-reason-count${errors.reason ? ` ${id}-reason-error` : ''}`}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-md border-2 border-sensitive-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-text-placeholder"
              />
              <div className="flex items-start justify-between gap-4 text-xs text-muted-foreground">
                <p id={`${id}-reason-hint`}>{t('web:admin.identityReveal.confirm.reasonHint')}</p>
                <p
                  id={`${id}-reason-count`}
                  dir="ltr"
                  className={cn(
                    'num shrink-0',
                    length > REASON_MAX && 'font-bold text-danger-text',
                  )}
                >
                  {t('web:admin.identityReveal.confirm.counter', {
                    count: length,
                    max: REASON_MAX,
                  })}
                </p>
              </div>
              {errors.reason ? (
                <p id={`${id}-reason-error`} className="text-xs font-bold text-danger-text">
                  {errors.reason}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-4 text-sm font-bold">
                <Checkbox
                  aria-labelledby={`${id}-acknowledge`}
                  checked={acknowledged}
                  aria-invalid={errors.acknowledged ? true : undefined}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5"
                />
                <span id={`${id}-acknowledge`}>
                  {t('web:admin.identityReveal.confirm.acknowledge')}
                </span>
              </label>
              {errors.acknowledged ? (
                <p className="text-xs font-bold text-danger-text">{errors.acknowledged}</p>
              ) : null}
            </div>
            {error ? (
              <Alert tone="danger" role="alert">
                {errorMessage(t, error)}
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter className="justify-between">
            <Button type="button" variant="outline" size="lg" disabled={pending} onClick={close}>
              {t('web:admin.identityReveal.confirm.cancel')}
            </Button>
            <Button type="submit" variant="destructive" size="lg" disabled={pending}>
              <Eye aria-hidden />
              {pending
                ? t('web:admin.identityReveal.confirm.submitting')
                : t('web:admin.identityReveal.confirm.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
