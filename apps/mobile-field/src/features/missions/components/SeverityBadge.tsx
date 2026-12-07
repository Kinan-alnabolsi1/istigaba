// Severity pill (DESIGN_TOKENS.md §5.9): icon shape + "Severity: <level>" text, never colour alone.
// A mission whose report has no severity yet says "Severity: not set" on the neutral chip.
import type { ColorToken } from '@istigaba/config';
import {
  CircleAlert,
  Info,
  OctagonAlert,
  Text,
  TriangleAlert,
  useTokens,
  type LucideIcon,
} from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { Severity } from '../api/missions.api';

const ICON: Record<Severity, LucideIcon> = {
  critical: OctagonAlert,
  high: TriangleAlert,
  medium: CircleAlert,
  low: Info,
};

export function useSeverityLabel(): (level: Severity | null) => string {
  const { t } = useTranslation();
  return (level) =>
    level === null
      ? t('mobile:missions.severityNone')
      : t('mobile:missions.severity', { level: t(`mobile:reports.severity.${level}`) });
}

export function SeverityBadge({ level }: { level: Severity | null }) {
  const tokens = useTokens();
  const label = useSeverityLabel()(level);
  const bg = level === null ? tokens['status-closed-bg'] : tokens[`sev-${level}-bg` as ColorToken];
  const fg = level === null ? tokens['status-closed-fg'] : tokens[`sev-${level}-fg` as ColorToken];
  const border = level === null ? 'transparent' : tokens[`sev-${level}-border` as ColorToken];
  const Icon = level === null ? null : ICON[level];
  return (
    <View
      testID="severity-badge"
      className="h-[26px] flex-row items-center gap-1.5 self-start rounded-[13px] border px-2.5"
      style={{ backgroundColor: bg, borderColor: border }}
    >
      {Icon ? (
        <View
          testID={`severity-icon-${level}`}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon size={14} color={fg} strokeWidth={2.25} />
        </View>
      ) : null}
      <Text variant="caption" weight={700} numberOfLines={1} style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}
