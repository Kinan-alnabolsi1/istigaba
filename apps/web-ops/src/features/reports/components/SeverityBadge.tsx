// Severity pill: colour from the semantic `sev-*` tokens plus a text label and an icon, never colour
// alone (root CLAUDE.md §9). Unclassified reports show a neutral pill.
import { cn } from '@istigaba/web-ui';
import { AlertTriangle, CircleDashed } from 'lucide-react';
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
  const Icon = severity ? AlertTriangle : CircleDashed;
  return (
    <span
      className={cn(
        'inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-xs font-bold whitespace-nowrap',
        severity ? TONE[severity] : 'border border-border bg-muted text-muted-foreground',
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(severity ? `reports:severity.${severity}` : 'reports:severity.unclassified')}
    </span>
  );
}
