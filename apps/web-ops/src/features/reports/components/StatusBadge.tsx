// Report status pill (design p02/p03): a dot plus the localized label. Closed uses the muted tone.
import { Badge } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import type { ReportStatus } from '../api/reports.api';

export function StatusBadge({ status }: { status: ReportStatus }) {
  const { t } = useTranslation();
  return (
    <Badge tone={status === 'closed' ? 'status-closed' : 'status-progress'}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(`reports:status.${status}`)}
    </Badge>
  );
}
