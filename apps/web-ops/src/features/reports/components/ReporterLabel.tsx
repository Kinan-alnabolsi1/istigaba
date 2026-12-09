// Reporter cell (FR-009, H1). An anonymous report renders only the fixed localized badge: no name,
// phone or any other field is read from the response, even if one were present.
import { EyeOff, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ReportSummary } from '../api/reports.api';

export function ReporterLabel({ reporter }: { reporter: ReportSummary['reporter'] }) {
  const { t } = useTranslation();
  if (reporter.is_anonymous) {
    return (
      <span className="inline-flex h-7 w-fit items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground">
        <EyeOff className="size-3.5 shrink-0" aria-hidden />
        {t('reports:anonymousReporter')}
      </span>
    );
  }
  return (
    <span className="inline-flex w-fit items-center gap-1.5 text-sm">
      <User className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <bdi>{reporter.display_name}</bdi>
    </span>
  );
}
