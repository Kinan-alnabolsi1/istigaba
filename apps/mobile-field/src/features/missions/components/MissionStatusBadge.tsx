// Mission status pill (DESIGN_TOKENS.md §5.5): dot + localized label, never colour alone. Tones come
// from the shared statusTone map (assigned/en_route/on_site progress, mission_completed done,
// cancelled closed).
import { statusTone, type ColorToken } from '@istigaba/config';
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { MissionStatus } from '../api/missions.api';

export function MissionStatusBadge({ status }: { status: MissionStatus }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const tone = statusTone[status];
  const fg = tokens[`status-${tone}-fg` as ColorToken];
  return (
    <View
      testID="mission-status-badge"
      className="h-[26px] flex-row items-center gap-1.5 self-start rounded-full px-2.5"
      style={{ backgroundColor: tokens[`status-${tone}-bg` as ColorToken] }}
    >
      <View className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: fg }} />
      <Text variant="caption" weight={700} numberOfLines={1} style={{ color: fg }}>
        {t(`mobile:missions.status.${status}`)}
      </Text>
    </View>
  );
}
