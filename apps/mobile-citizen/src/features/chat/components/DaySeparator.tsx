// "Today" / "Yesterday" / "12 Nov" above the first message of a day (design 12).
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useReportDates } from '../../my-reports';
import type { DayKind } from '../rows';

export function DaySeparator({ day, iso }: { day: DayKind; iso: string }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const { date } = useReportDates();
  const label =
    day === 'today'
      ? t('mobile:chat.today')
      : day === 'yesterday'
        ? t('mobile:chat.yesterday')
        : date(iso);
  return (
    <View className="items-center py-2">
      <Text
        variant="caption"
        accessibilityRole="header"
        style={{ color: tokens['text-secondary'] }}
      >
        {label}
      </Text>
    </View>
  );
}
