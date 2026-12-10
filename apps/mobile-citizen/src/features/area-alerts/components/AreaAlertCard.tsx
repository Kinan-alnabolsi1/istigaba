// One area alert in the list (FR-012; no design, needs review: notification row anatomy on a card).
// Triangle tile, title (2 lines), hazard description (3 lines), time. The whole card is one button
// whose accessible name starts with "Area alert", so the kind is never shown by colour alone.
// Title and description are dispatcher text: shown as returned, each in its own direction (S10-G9).
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useReportDates } from '../../my-reports';
import { textDirection } from '../../notifications';
import type { AreaAlert } from '../api/areaAlerts.api';
import { AreaAlertIcon } from './AreaAlertIcon';

export function AreaAlertCard({ alert, onPress }: { alert: AreaAlert; onPress: () => void }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const { dayTime } = useReportDates();
  const when = dayTime(alert.created_at);

  return (
    <Pressable
      testID={`area-alert-${alert.id}`}
      accessibilityRole="button"
      accessibilityLabel={t('mobile:areaAlerts.cardLabel', { title: alert.title, time: when })}
      accessibilityHint={t('mobile:areaAlerts.cardHint')}
      onPress={onPress}
      className="min-h-11 flex-row items-start gap-3 rounded-lg border border-border bg-card p-4"
    >
      <AreaAlertIcon />
      <View className="flex-1 gap-1">
        <Text
          variant="title-sm"
          weight={700}
          numberOfLines={2}
          className="text-start"
          style={{ writingDirection: textDirection(alert.title) }}
        >
          {alert.title}
        </Text>
        <Text
          variant="body"
          numberOfLines={3}
          className="text-start"
          style={{
            color: tokens['text-secondary'],
            writingDirection: textDirection(alert.hazard_description),
          }}
        >
          {alert.hazard_description}
        </Text>
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {when}
        </Text>
      </View>
    </Pressable>
  );
}
