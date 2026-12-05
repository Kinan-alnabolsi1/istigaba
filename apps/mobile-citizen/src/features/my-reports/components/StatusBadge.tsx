// Report status pill (DESIGN_TOKENS.md §5.5): dot + localized label, never colour alone.
import type { ColorToken } from '@istigaba/config';
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { ReportStatus } from '../api/myReports.api';

function group(status: ReportStatus): 'progress' | 'done' | 'closed' {
  if (status === 'closed') return 'closed';
  return status === 'mission_completed' ? 'done' : 'progress';
}

export function StatusBadge({ status }: { status: ReportStatus }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const g = group(status);
  const fg = tokens[`status-${g}-fg` as ColorToken];
  return (
    <View
      className="h-[26px] flex-row items-center gap-1.5 self-start rounded-full px-2.5"
      style={{ backgroundColor: tokens[`status-${g}-bg` as ColorToken] }}
    >
      <View className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: fg }} />
      <Text variant="caption" weight={700} numberOfLines={1} style={{ color: fg }}>
        {t(`reports:status.${status}`)}
      </Text>
    </View>
  );
}
