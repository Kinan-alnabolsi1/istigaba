// Report details (design p04 identified, p05 anonymous; FR-009, FR-023). Opening it is a safe GET: no
// review starts and nothing is written. S6 adds the header actions (start review, edit, close), S7 assign /
// reassign and the assignment card; S9 adds report chat.
import { isApiError } from '@istigaba/api-client';
import { Alert, Card, CardHeader, CardTitle } from '@istigaba/web-ui';
import { ArrowLeft, ArrowRight, EyeOff, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { MapPreview } from '../../../components/map';
import { ReportChatCard } from '../../chat';
import { AssignmentCard } from '../../dispatch';
import { type ReportDetail, useOperationsReport, useSuggestedAuthority } from '../api/reports.api';
import { AttachmentList } from '../components/AttachmentList';
import { ReportActions } from '../components/ReportActions';
import { ReporterLabel } from '../components/ReporterLabel';
import { ReportTimeline } from '../components/ReportTimeline';
import { SeverityBadge } from '../components/SeverityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, formatScore, formatTime, formatWaiting, shortRef } from '../lib/format';

export function ReportDetailPage() {
  const { reportId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const query = useOperationsReport(reportId);
  const Back = i18n.dir() === 'rtl' ? ArrowRight : ArrowLeft;
  const back = (
    <Link
      to="/reports"
      aria-label={t('web:ops.detail.back')}
      className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-card text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Back className="size-5" aria-hidden />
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
  return (
    <div className="flex flex-col gap-4">
      <DetailHeader report={r} back={back} />
      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.incident')}</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-4">
              <p dir="auto" className="text-base text-start whitespace-pre-wrap">
                {r.description ?? t('web:ops.list.none')}
              </p>
              <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-3 text-sm">
                <dt className="font-bold">{t('web:ops.detail.locationText')}</dt>
                <dd>{r.location_text ? <bdi>{r.location_text}</bdi> : t('web:ops.list.none')}</dd>
                <dt className="font-bold">{t('web:ops.list.area')}</dt>
                <dd>{r.administrative_area ?? t('web:ops.list.none')}</dd>
                <dt className="font-bold">{t('web:ops.detail.coordinates')}</dt>
                <dd>
                  {r.location ? (
                    <bdi dir="ltr" className="tabular-nums">
                      {r.location.latitude.toFixed(4)}, {r.location.longitude.toFixed(4)}
                    </bdi>
                  ) : (
                    <span className="text-muted-foreground">{t('web:ops.detail.noLocation')}</span>
                  )}
                </dd>
                {r.status === 'closed' && r.close_reason ? (
                  <>
                    <dt className="font-bold">{t('web:ops.detail.closeReason')}</dt>
                    <dd>
                      <p dir="auto" className="text-start whitespace-pre-wrap">
                        {r.close_reason}
                      </p>
                      {r.closed_at ? (
                        <p className="text-muted-foreground">
                          {formatDateTime(r.closed_at, i18n.language)}
                          {r.closed_by ? (
                            <>
                              {' · '}
                              <bdi>{r.closed_by.full_name}</bdi>
                            </>
                          ) : null}
                        </p>
                      ) : null}
                    </dd>
                  </>
                ) : null}
              </dl>
              {r.location ? (
                <MapPreview
                  latitude={r.location.latitude}
                  longitude={r.location.longitude}
                  category={r.report_type.category}
                  severity={r.severity}
                  label={t('web:ops.detail.mapPreview')}
                />
              ) : null}
            </div>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.attachments')}</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-3">
              <AttachmentList reportId={r.id} attachments={r.attachments} />
              {r.attachments.some((a) => a.file_type === 'image') ? (
                <p className="text-sm text-muted-foreground">{t('web:ops.detail.metadataNote')}</p>
              ) : null}
            </div>
          </Card>
          <ReportChatCard
            reportId={r.id}
            anonymous={r.reporter.is_anonymous}
            closed={r.status === 'closed'}
          />
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.reporter')}</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-3">
              {r.reporter.is_anonymous ? (
                <>
                  <ReporterLabel reporter={r.reporter} />
                  <p className="flex gap-2 text-sm text-muted-foreground">
                    <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {t('web:ops.detail.anonymousNote')}
                  </p>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                    <User className="size-5" aria-hidden />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-base font-bold">
                      <bdi>{r.reporter.display_name}</bdi>
                    </span>
                    {r.reporter.phone ? (
                      <span className="text-sm text-muted-foreground">
                        <span className="sr-only">{t('web:ops.detail.phone')}: </span>
                        <bdi dir="ltr">{r.reporter.phone}</bdi>
                      </span>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </Card>
          <ReportAssignment report={r} />
          <Card>
            <CardHeader>
              <CardTitle>{t('web:ops.detail.timeline')}</CardTitle>
            </CardHeader>
            <div>
              <ReportTimeline entries={r.timeline} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Design p04/p05 header bar: back, type, reference, severity and status, then one line of facts. */
function DetailHeader({ report: r, back }: { report: ReportDetail; back: ReactNode }) {
  const { t, i18n } = useTranslation();
  const authority = useSuggestedAuthority(r.report_type.id);
  const waiting = formatWaiting(r.waiting_seconds);
  const score = formatScore(r.priority_score, i18n.language);
  const facts = [
    r.report_type.category,
    authority.data ? t('web:ops.detail.suggestedAuthority', { name: authority.data }) : null,
    t('web:ops.detail.sourceValue', { source: t(`reports:source.${r.source}`) }),
    t('web:ops.detail.createdAt', { time: formatTime(r.created_at, i18n.language) }),
    score ? t('web:ops.detail.priorityValue', { value: score }) : null,
    waiting ? t('web:ops.detail.waitingValue', { time: waiting }) : null,
  ].filter((fact): fact is string => fact !== null);

  return (
    <div className="flex flex-wrap items-start gap-4 border-b border-border pb-4">
      {back}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-2xl font-bold">
            <bdi>{r.report_type.name}</bdi>
          </h2>
          <bdi className="text-base text-muted-foreground tabular-nums">{shortRef(r.id)}</bdi>
          <SeverityBadge severity={r.severity} />
          <StatusBadge status={r.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {facts.map((fact, i) => (
            <span key={fact}>
              {i > 0 ? ' · ' : null}
              <bdi>{fact}</bdi>
            </span>
          ))}
        </p>
      </div>
      <ReportActions report={r} />
    </div>
  );
}

/** Design p04/p05 assignment card (S7): active unit, history and field action reports. */
function ReportAssignment({ report: r }: { report: ReportDetail }) {
  const authority = useSuggestedAuthority(r.report_type.id);
  // Any status past review implies an assignment now or before (a closed report may have had one).
  const hasAssignment =
    r.active_assignment != null || !['received', 'under_review'].includes(r.status);
  return (
    <AssignmentCard
      reportId={r.id}
      hasAssignment={hasAssignment}
      authority={authority.data ?? null}
    />
  );
}
