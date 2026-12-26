// Detail header actions (design p05–p08): Start review (S6-D18, no design, needs review), Edit data, Close
// report, Assign to unit (only while under review) and Reassign (assigned / en route / on site, D-01). Shown
// from the /me permissions (cosmetic only; the API enforces them) and never on a closed report.
import { Alert, Button } from '@istigaba/web-ui';
import { Crosshair, Eye, Pencil, Repeat, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '../../auth';
import { AssignUnitDialog } from '../../dispatch';
import { type ReportDetail, useStartReview, useSuggestedAuthority } from '../api/reports.api';
import { actionErrorMessage } from '../lib/actionError';
import { CloseReportDialog } from './CloseReportDialog';
import { EditReportDialog } from './EditReportDialog';
import { shortRef } from '../lib/format';

export function ReportActions({ report }: { report: ReportDetail }) {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const permissions = me.data?.permissions ?? [];
  const review = useStartReview(report.id);
  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const authority = useSuggestedAuthority(report.report_type.id);
  // The key (and values), not the text: a language switch re-renders the notice in the new language.
  const [notice, setNotice] = useState<{ key: string; values?: Record<string, string> } | null>(
    null,
  );

  if (report.status === 'closed') return null;
  const canReview = permissions.includes('report.review') && report.status === 'received';
  const canEdit = permissions.includes('report.edit');
  const canClose = permissions.includes('report.close');
  const canDispatch = permissions.includes('report.assign');
  const canAssign = canDispatch && report.status === 'under_review';
  const canReassign =
    canDispatch &&
    report.active_assignment != null &&
    ['assigned', 'en_route', 'on_site'].includes(report.status);
  if (!canReview && !canEdit && !canClose && !canAssign && !canReassign) return null;

  return (
    <div className="flex max-w-full flex-col items-end gap-2 max-xl:w-full">
      <div
        role="group"
        aria-label={t('web:ops.actions.label')}
        className="flex w-full flex-wrap gap-2 max-sm:[&>button]:flex-auto max-sm:[&>button]:basis-[45%] max-sm:[&>button]:px-2"
      >
        {canEdit ? (
          <Button variant="outline" size="lg" onClick={() => setEditing(true)}>
            <Pencil aria-hidden />
            {t('web:ops.actions.edit')}
          </Button>
        ) : null}
        {canClose ? (
          <Button
            variant="outline"
            size="lg"
            className="border-destructive text-danger-text hover:bg-state-hover dark:text-danger-text"
            onClick={() => setClosing(true)}
          >
            <X aria-hidden />
            {t('web:ops.actions.close')}
          </Button>
        ) : null}
        {canAssign || canReassign ? (
          <Button
            size="lg"
            variant={canReview ? 'outline' : 'default'}
            onClick={() => setDispatching(true)}
          >
            {canAssign ? <Crosshair aria-hidden /> : <Repeat aria-hidden />}
            {t(canAssign ? 'web:ops.actions.assign' : 'web:ops.actions.reassign')}
          </Button>
        ) : null}
        {canReview ? (
          <Button
            size="lg"
            disabled={review.isPending}
            onClick={() =>
              review.mutate(undefined, {
                onSuccess: () => setNotice({ key: 'web:ops.actions.reviewStarted' }),
              })
            }
          >
            <Eye aria-hidden />
            {t('web:ops.actions.startReview')}
          </Button>
        ) : null}
      </div>
      <div aria-live="polite" className="text-sm">
        {review.isError ? (
          <Alert tone="danger" role="alert">
            {actionErrorMessage(review.error, t)}
          </Alert>
        ) : notice ? (
          <span className="text-muted-foreground">{t(notice.key, notice.values ?? {})}</span>
        ) : null}
      </div>
      {canEdit ? (
        <EditReportDialog
          report={report}
          open={editing}
          onOpenChange={setEditing}
          onSaved={() => {
            setEditing(false);
            setNotice({ key: 'web:ops.actions.saved' });
          }}
        />
      ) : null}
      {canAssign || canReassign ? (
        <AssignUnitDialog
          report={{
            id: report.id,
            reference: shortRef(report.id),
            typeName: report.report_type.name,
            category: report.report_type.category,
            severity: report.severity,
            area: report.administrative_area ?? null,
            location: report.location ?? null,
          }}
          authority={authority.data ?? null}
          mode={canAssign ? 'assign' : 'reassign'}
          currentUnitId={report.active_assignment?.field_unit.id}
          open={dispatching}
          onOpenChange={setDispatching}
          onDone={(unit) => {
            setDispatching(false);
            setNotice({
              key: canAssign
                ? 'web:ops.actions.assignedNotice'
                : 'web:ops.actions.reassignedNotice',
              values: { unit },
            });
          }}
        />
      ) : null}
      {canClose ? (
        <CloseReportDialog
          report={report}
          open={closing}
          onOpenChange={setClosing}
          onClosed={() => {
            setClosing(false);
            setNotice({ key: 'web:ops.actions.closed' });
          }}
        />
      ) : null}
    </div>
  );
}
