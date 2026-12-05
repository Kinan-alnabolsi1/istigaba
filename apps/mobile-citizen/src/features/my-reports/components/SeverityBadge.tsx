// Severity pill (DESIGN_TOKENS.md §5.9): icon shape + "Severity: <level>" text, never colour alone.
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
import type { CitizenReport } from '../api/myReports.api';

type Severity = NonNullable<CitizenReport['severity']>;

const ICON: Record<Severity, LucideIcon> = {
  critical: OctagonAlert,
  high: TriangleAlert,
  medium: CircleAlert,
  low: Info,
};

export function SeverityBadge({ level }: { level: Severity }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const fg = tokens[`sev-${level}-fg` as ColorToken];
  const Icon = ICON[level];
  return (
    <View
      className="h-[26px] flex-row items-center gap-1.5 self-start rounded-[13px] border px-2.5"
      style={{
        backgroundColor: tokens[`sev-${level}-bg` as ColorToken],
        borderColor: tokens[`sev-${level}-border` as ColorToken],
      }}
    >
      <Icon size={14} color={fg} strokeWidth={2.25} />
      <Text variant="caption" weight={700} numberOfLines={1} style={{ color: fg }}>
        {t('mobile:reports.detail.severity', {
          level: t(`mobile:reports.severity.${level}`),
        })}
      </Text>
    </View>
  );
}
