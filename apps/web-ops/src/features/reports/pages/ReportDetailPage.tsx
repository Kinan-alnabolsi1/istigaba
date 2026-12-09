// Report details (design p04 identified, p05 anonymous; FR-009, FR-023). Opening it is a safe GET: no
// review starts and nothing is written. Review, edit, assign and close arrive in S6/S7.
import { isApiError } from '@istigaba/api-client';
import { Alert, Card, CardHeader, CardTitle } from '@istigaba/web-ui';
import { ArrowLeft, ArrowRight, EyeOff, MapPin, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useOperationsReport } from '../api/reports.api';
import { AttachmentList } from '../components/AttachmentList';
import { ReporterLabel } from '../components/ReporterLabel';
import { SeverityBadge } from '../components/SeverityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, formatScore, formatWaiting, shortRef } from '../lib/format';

export function ReportDetailPage() {
  const { reportId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const query = useOperationsReport(reportId);
  const Back = i18n.dir() === 'rtl' ? ArrowRight : ArrowLeft;
  const back = (
    <Link
      to="/reports"
      className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"
    >
      <Back className="size-4" aria-hidden />
      {t('web:ops.detail.back')}
    </Link>
  );

  if (query.isPending) return back;
  if (query.isError) {
    const notFound = isApiError(query.error) && query.error.status === 404;
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Alert tone="danger" role="alert">
          {t(notFound ? 'web:ops.detail.notFound' : 'web:ops.detail.loadError')}
        </Alert>
      </div>
    );
  }

  const r = query.data;
  const waiting = formatWaiting(r.waiting_seconds);
  return (
    <div className="flex flex-col gap-4">
      {back}
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <h2 className="text-xl font-bold">{r.report_type.name}</h2>
        <span className="text-sm text-muted-foreground">
          {r.report_type.category} ·{' '}
          <bdi>{t('web:ops.detail.reference', { id: shortRef(r.id) })}</bdi>
        </span>
        <span className="ms-auto flex flex-wrap items-center gap-2">
          <SeverityBadge severity={r.severity} />
          <StatusBadge status={r.status} />
          <span className="text-sm text-muted-foreground">{t(`reports:source.${r.source}`)}</span>
        </span>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.description')}</CardTitle>
            </CardHeader>
            <p className="px-6 pb-6 whitespace-pre-wrap">
              {r.description ?? t('web:ops.list.none')}
            </p>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.location')}</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-1 px-6 pb-6">
              {r.location ? (
                <span className="inline-flex items-center gap-2">
                  <MapPin className="size-4 text-muted-foreground" aria-hidden />
                  <bdi dir="ltr">
                    {r.location.latitude.toFixed(5)}, {r.location.longitude.toFixed(5)}
                  </bdi>
                </span>
              ) : (
                <span className="text-muted-foreground">{t('web:ops.detail.noLocation')}</span>
              )}
              {r.location_text ? (
                <span>
                  {t('web:ops.detail.locationText')}: <bdi>{r.location_text}</bdi>
                </span>
              ) : null}
              {r.administrative_area ? <span>{r.administrative_area}</span> : null}
            </div>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.attachments')}</CardTitle>
            </CardHeader>
            <div className="px-6 pb-6">
              <AttachmentList reportId={r.id} attachments={r.attachments} />
            </div>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.reporter')}</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-2 px-6 pb-6">
              <ReporterLabel reporter={r.reporter} />
              {r.reporter.is_anonymous ? (
                <p className="flex gap-2 text-sm text-muted-foreground">
                  <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {t('web:ops.detail.anonymousNote')}
                </p>
              ) : r.reporter.phone ? (
                <span className="inline-flex items-center gap-2 text-sm">
                  <Phone className="size-4 text-muted-foreground" aria-hidden />
                  <span className="sr-only">{t('web:ops.detail.phone')}</span>
                  <bdi dir="ltr">{r.reporter.phone}</bdi>
                </span>
              ) : null}
            </div>
          </Card>
          <Card>
            <dl className="grid grid-cols-2 gap-3 p-6 text-sm">
              <dt className="text-muted-foreground">{t('web:ops.list.colPriority')}</dt>
              <dd className="font-bold tabular-nums">
                {formatScore(r.priority_score, i18n.language) ?? t('web:ops.list.none')}
              </dd>
              <dt className="text-muted-foreground">{t('web:ops.list.colWaiting')}</dt>
              <dd className="tabular-nums">{waiting ?? t('web:ops.list.none')}</dd>
              <dt className="text-muted-foreground">{t('web:ops.detail.created')}</dt>
              <dd>{formatDateTime(r.created_at, i18n.language)}</dd>
              {r.close_reason ? (
                <>
                  <dt className="text-muted-foreground">{t('web:ops.detail.closeReason')}</dt>
                  <dd className="whitespace-pre-wrap">{r.close_reason}</dd>
                </>
              ) : null}
            </dl>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.timeline')}</CardTitle>
            </CardHeader>
            <ol className="flex flex-col gap-3 px-6 pb-6">
              {r.timeline.map((entry, index) => (
                <li
                  key={`${entry.changed_at}-${index}`}
                  className="flex flex-col gap-1 border-s-2 border-border ps-3"
                >
                  <StatusBadge status={entry.status} />
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(entry.changed_at, i18n.language)} ·{' '}
                    {entry.changed_by ? (
                      <bdi>{entry.changed_by.full_name}</bdi>
                    ) : (
                      t('web:ops.detail.system')
                    )}
                  </span>
                  {entry.note ? (
                    <span className="text-sm whitespace-pre-wrap">{entry.note}</span>
                  ) : null}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
