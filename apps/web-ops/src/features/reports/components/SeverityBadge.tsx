// Severity pill (design p02–p05): solid `sev-*` fill with the localized label, so meaning never depends
// on colour alone (root CLAUDE.md §9). Reports not classified yet show a neutral outlined pill.
import { cn } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import type { Severity } from '../api/reports.api';

const TONE: Record<Severity, string> = {
  critical: 'bg-sev-critical-bg text-sev-critical-fg',
  high: 'bg-sev-high-bg text-sev-high-fg',
  medium: 'bg-sev-medium-bg text-sev-medium-fg',
  low: 'bg-sev-low-bg text-sev-low-fg',
};

export function SeverityBadge({ severity }: { severity: Severity | null | undefined }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex h-[26px] shrink-0 items-center rounded-full px-3 text-xs font-bold whitespace-nowrap',
        severity ? TONE[severity] : 'border border-dashed border-border text-muted-foreground',
      )}
    >
      {t(severity ? `reports:severity.${severity}` : 'reports:severity.unclassified')}
    </span>
  );
}
