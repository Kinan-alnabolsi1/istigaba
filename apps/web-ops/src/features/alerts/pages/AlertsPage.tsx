import { isApiError } from '@istigaba/api-client';
import { Alert, Button, Card, CardTitle, ConfirmDialog, Input } from '@istigaba/web-ui';
import { Send, RadioTower, MapPinned } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '../../auth';
import { useSendAlert } from '../api/alerts.api';
import { AlertCircle } from '../components/AlertCircle';
import { AlertHistory } from '../components/AlertHistory';

function Composer() {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [meters, setMeters] = useState('800');
  const [review, setReview] = useState(false);
  const mutation = useSendAlert();
  const { error, isPending, reset } = mutation;
  const status = isApiError(error) ? error.status : 0;
  const delay = isApiError(error) && status === 429 ? error.retryAfterSeconds : undefined;
  useEffect(() => {
    if (!delay) return;
    const timer = setTimeout(reset, delay * 1000);
    return () => clearTimeout(timer);
  }, [delay, reset]);
  const radius = Number(meters),
    latitude = Number(lat),
    longitude = Number(lng);
  const validPoint =
    lat !== '' && lng !== '' && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  const validRadius = Number.isInteger(radius) && radius >= 1 && radius <= 50000;
  const length = Array.from(title.trim()).length;
  const ready =
    !!description.trim() &&
    length > 0 &&
    length <= 150 &&
    validPoint &&
    validRadius &&
    !delay &&
    !isPending;
  const send = () => {
    if (!ready) return;
    mutation.mutate(
      {
        title: title.trim(),
        hazard_description: description.trim(),
        center: { latitude, longitude },
        radius_m: radius,
      },
      {
        onSuccess: () => {
          setReview(false);
          setTitle('');
          setDescription('');
          setLat('');
          setLng('');
        },
      },
    );
  };
  const message = error
    ? status === 422
      ? t('web:ops.alerts.invalid')
      : status === 403
        ? t('errors:forbidden')
        : status === 429
          ? delay
            ? t('web:ops.alerts.retry', { seconds: delay })
            : t('errors:rate_limited')
          : t('web:ops.alerts.unknown')
    : null;
  const label = 'flex flex-col gap-1.5 text-sm font-semibold min-w-0';
  return (
    <>
      <Card className="min-w-0">
        <CardTitle className="flex items-center gap-2">
          <RadioTower className="size-5" aria-hidden />
          {t('web:ops.alerts.new')}
        </CardTitle>
        <form
          className="flex flex-1 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready) setReview(true);
          }}
        >
          <label className={label}>
            {t('web:ops.alerts.title')}
            <Input
              aria-label={t('web:ops.alerts.title')}
              dir="auto"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={length > 150}
            />
          </label>
          <span className="-mt-3 text-xs text-muted-foreground" dir="ltr">
            {length} / 150
          </span>
          <label className={label}>
            {t('web:ops.alerts.description')}
            <textarea
              rows={3}
              dir="auto"
              className="rounded-md bg-background text-sm font-normal border border-input p-3 focus-visible:outline-ring"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              {t('web:ops.alerts.latitude')}
              <Input
                type="number"
                step="any"
                min="-90"
                max="90"
                dir="ltr"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
              />
            </label>
            <label className={label}>
              {t('web:ops.alerts.longitude')}
              <Input
                type="number"
                step="any"
                min="-180"
                max="180"
                dir="ltr"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
              />
            </label>
          </div>
          <label className="flex items-center justify-between gap-2 font-semibold text-sm">
            {t('web:ops.alerts.radius')}
            <Input
              type="number"
              dir="ltr"
              className="w-28"
              min={1}
              max={50000}
              value={meters}
              onChange={(e) => setMeters(e.target.value)}
            />
          </label>
          <input
            aria-label={t('web:ops.alerts.area')}
            type="range"
            min={1}
            max={50000}
            value={validRadius ? radius : 1}
            onChange={(e) => setMeters(e.target.value)}
            className="h-10 w-full cursor-pointer accent-primary"
          />
          <p className="text-xs text-muted-foreground">{t('web:ops.alerts.hint')}</p>
          <Alert>{t('web:ops.alerts.privacy')}</Alert>
          {mutation.data && (
            <Alert role="status" tone="success">
              {t('web:ops.alerts.queued', { total: mutation.data.recipient_count })}
            </Alert>
          )}
          {message && !review && (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          )}
          <Button type="submit" className="mt-auto" variant="destructive" disabled={!ready}>
            <Send className="size-4 rtl:-scale-x-100" />
            {t('web:ops.alerts.send')}
          </Button>
          <span className="text-xs text-center text-muted-foreground">
            {t('web:ops.alerts.audit')}
          </span>
        </form>
        <ConfirmDialog
          open={review}
          onOpenChange={setReview}
          tone="destructive"
          title={t('web:ops.alerts.review')}
          confirmLabel={t('web:ops.alerts.confirm')}
          cancelLabel={t('web:ops.alerts.cancel')}
          closeLabel={t('web:ops.alerts.close')}
          pending={isPending}
          error={message}
          onConfirm={send}
        >
          <div className="space-y-3 [overflow-wrap:anywhere]">
            <p dir="auto" className="font-bold">
              {title}
            </p>
            <p dir="auto" className="whitespace-pre-wrap">
              {description}
            </p>
            <p>
              <bdi dir="ltr">
                {latitude}, {longitude}
              </bdi>{' '}
              · {t('web:ops.alerts.range', { value: radius })}
            </p>
          </div>
        </ConfirmDialog>
      </Card>
      <div className="flex min-h-80 min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-3 max-lg:h-[420px]">
        <h2 className="flex items-center gap-2 font-bold">
          <MapPinned className="size-5" aria-hidden />
          {t('web:ops.alerts.area')}
        </h2>
        <AlertCircle
          area={validPoint && validRadius ? { latitude, longitude, radius } : null}
          onSelect={(a, b) => {
            setLat(a.toFixed(6));
            setLng(b.toFixed(6));
          }}
          onRadius={(r) => setMeters(String(r))}
        />
      </div>
    </>
  );
}
export function AlertsPage() {
  const { t } = useTranslation();
  const permissions = useCurrentUser().data?.permissions ?? [];
  const send = permissions.includes('alert.send'),
    view = permissions.includes('alert.view');
  if (!send && !view) return <Alert tone="danger">{t('errors:forbidden')}</Alert>;
  return (
    <div
      className={
        'grid gap-4 ' +
        (send && view
          ? '2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,0.95fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:max-2xl:[&>section:last-child]:col-span-full'
          : send
            ? 'lg:grid-cols-2'
            : 'max-w-3xl')
      }
    >
      {send && <Composer />}
      {view && <AlertHistory />}
    </div>
  );
}
