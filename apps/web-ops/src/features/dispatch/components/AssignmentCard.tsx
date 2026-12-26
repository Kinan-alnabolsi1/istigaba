// Assignment card of the report detail page (design p04/p05, FR-026, FR-033): the active unit with its
// mission status and stage times, earlier (cancelled) assignments, and the field action reports of every
// assignment with their attachment. Mission status is a labelled badge, never colour alone.
import { LoadingSkeleton, Alert, Badge, Card, CardHeader, CardTitle } from '@istigaba/web-ui';
import { Car, FileText, Paperclip } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type Assignment,
  type FieldAction,
  type MissionStatus,
  fetchFieldActionAttachment,
  useReportAssignments,
  useReportFieldActions,
} from '../api/dispatch.api';
import { formatClock } from '../lib/units';

const MISSION_TONE: Record<MissionStatus, 'status-progress' | 'status-done' | 'status-closed'> = {
  assigned: 'status-progress',
  en_route: 'status-progress',
  on_site: 'status-progress',
  mission_completed: 'status-done',
  cancelled: 'status-closed',
};

export function MissionBadge({ status }: { status: MissionStatus }) {
  const { t } = useTranslation();
  return (
    <Badge tone={MISSION_TONE[status]} className="w-fit">
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(`web:ops.mission.${status}`)}
    </Badge>
  );
}

function Stages({ assignment: a }: { assignment: Assignment }) {
  const { t, i18n } = useTranslation();
  const at = (iso: string) => formatClock(iso, i18n.language);
  const stages = [
    t('web:ops.assignment.assignedAt', { time: at(a.assigned_at) }),
    a.en_route_at ? t('web:ops.assignment.enRouteAt', { time: at(a.en_route_at) }) : null,
    a.on_site_at ? t('web:ops.assignment.onSiteAt', { time: at(a.on_site_at) }) : null,
    a.completed_at ? t('web:ops.assignment.completedAt', { time: at(a.completed_at) }) : null,
    a.cancelled_at ? t('web:ops.assignment.cancelledAt', { time: at(a.cancelled_at) }) : null,
  ].filter((s): s is string => s !== null);
  return <p className="text-sm text-muted-foreground">{stages.join(' · ')}</p>;
}

function FieldActionItem({ action, reportId }: { action: FieldAction; reportId: string }) {
  const { t, i18n } = useTranslation();
  const [failed, setFailed] = useState(false);
  const open = async () => {
    if (!action.attachment_download_url) return;
    setFailed(false);
    try {
      const blob = await fetchFieldActionAttachment(action.attachment_download_url, reportId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setFailed(true);
    }
  };
  return (
    <li className="flex flex-col gap-1 rounded-md border border-border p-3">
      <p dir="auto" className="text-sm text-start whitespace-pre-wrap">
        {action.action_taken}
      </p>
      <p className="text-xs text-muted-foreground">
        {t('web:ops.assignment.by', { name: action.submitted_by.full_name })} ·{' '}
        {formatClock(action.submitted_at, i18n.language)}
      </p>
      {action.attachment_download_url ? (
        <button
          type="button"
          onClick={() => void open()}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Paperclip className="size-4" aria-hidden />
          {t('web:ops.assignment.attachment')}
        </button>
      ) : null}
      {failed ? (
        <p role="alert" className="text-sm text-danger-text">
          {t('web:ops.assignment.attachmentError')}
        </p>
      ) : null}
    </li>
  );
}

export function AssignmentCard({
  reportId,
  hasAssignment,
  authority,
}: {
  reportId: string;
  /** True when the report has (or had) an assignment: from `active_assignment` or its status. */
  hasAssignment: boolean;
  authority: string | null;
}) {
  const { t } = useTranslation();
  const assignments = useReportAssignments(reportId, hasAssignment);
  const actions = useReportFieldActions(reportId, hasAssignment);
  const all = assignments.data ?? [];
  const active = all.find((a) => a.is_active) ?? null;
  const history = all.filter((a) => a !== active);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('web:ops.detail.assignment')}</CardTitle>
      </CardHeader>
      <div className="flex flex-col gap-4">
        {assignments.isLoading && (
          <LoadingSkeleton layout="list" rows={2} label={t('common:loading')} />
        )}
        {!hasAssignment || (assignments.isSuccess && all.length === 0) ? (
          <p className="text-sm text-muted-foreground">
            {t('web:ops.detail.notAssigned')}
            {authority ? <> {t('web:ops.detail.authorityForType', { name: authority })}</> : null}
          </p>
        ) : null}
        {assignments.isError ? (
          <Alert tone="danger" role="alert">
            {t('web:ops.assignment.loadError')}
          </Alert>
        ) : null}
        {active ? (
          <div className="flex items-start gap-3">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
              aria-hidden
            >
              <Car className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-base font-bold">
                <bdi>{active.field_unit.name}</bdi>
              </span>
              <span className="text-sm text-muted-foreground">
                <bdi>{active.field_unit.unit_type}</bdi> ·{' '}
                {t('web:ops.assignment.by', { name: active.assigned_by.full_name })}
              </span>
              <MissionBadge status={active.mission_status} />
              <Stages assignment={active} />
            </div>
          </div>
        ) : null}
        {history.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold">{t('web:ops.assignment.history')}</h3>
            <ul className="flex flex-col gap-2">
              {history.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 rounded-md border border-border p-3">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-bold">
                    <bdi>{a.field_unit.name}</bdi>
                    <MissionBadge status={a.mission_status} />
                  </span>
                  <Stages assignment={a} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {hasAssignment ? (
          <div className="flex flex-col gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-bold">
              <FileText className="size-4" aria-hidden />
              {t('web:ops.assignment.fieldActions')}
            </h3>
            {actions.isLoading && (
              <LoadingSkeleton layout="list" rows={2} label={t('common:loading')} />
            )}
            {actions.isSuccess && actions.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('web:ops.assignment.noFieldActions')}
              </p>
            ) : null}
            <ul className="flex flex-col gap-2">
              {(actions.data ?? []).map((action) => (
                <FieldActionItem key={action.id} action={action} reportId={reportId} />
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
