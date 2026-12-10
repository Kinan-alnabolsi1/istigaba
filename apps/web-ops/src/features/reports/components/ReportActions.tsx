// Detail header actions (design p05/p07/p08): Start review (S6-D18, no design, needs review), Edit data,
// Close report. Shown from the /me permissions (cosmetic only; the API enforces them) and never on a
// closed report. "Assign to unit" arrives with S7 (S6-D19).
import { Alert, Button } from '@istigaba/web-ui';
import { Eye, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser } from '../../auth';
import { type ReportDetail, useStartReview } from '../api/reports.api';
import { actionErrorMessage } from '../lib/actionError';
import { CloseReportDialog } from './CloseReportDialog';
import { EditReportDialog } from './EditReportDialog';

export function ReportActions({ report }: { report: ReportDetail }) {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const permissions = me.data?.permissions ?? [];
  const review = useStartReview(report.id);
  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (report.status === 'closed') return null;
  const canReview = permissions.includes('report.review') && report.status === 'received';
  const canEdit = permissions.includes('report.edit');
  const canClose = permissions.includes('report.close');
  if (!canReview && !canEdit && !canClose) return null;

  return (
    <div className="flex flex-col items-end gap-2">
      <div role="group" aria-label={t('web:ops.actions.label')} className="flex flex-wrap gap-2">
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
        {canReview ? (
          <Button
            size="lg"
            disabled={review.isPending}
            onClick={() =>
              review.mutate(undefined, {
                onSuccess: () => setNotice(t('web:ops.actions.reviewStarted')),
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
          <span className="text-muted-foreground">{notice}</span>
        ) : null}
      </div>
      {canEdit ? (
        <EditReportDialog
          report={report}
          open={editing}
          onOpenChange={setEditing}
          onSaved={() => {
            setEditing(false);
            setNotice(t('web:ops.actions.saved'));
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
            setNotice(t('web:ops.actions.closed'));
          }}
        />
      ) : null}
    </div>
  );
}
