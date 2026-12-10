// Empty list (no design, needs review): same layout as the notifications empty state.
import { Text, TriangleAlert, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export function AreaAlertsEmpty() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View testID="area-alerts-empty" className="items-center gap-2 px-6 py-12">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="h-14 w-14 items-center justify-center rounded-full bg-muted"
      >
        <TriangleAlert size={26} color={tokens['text-secondary']} strokeWidth={2} />
      </View>
      <Text variant="title-sm" className="text-center">
        {t('mobile:areaAlerts.emptyTitle')}
      </Text>
      <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:areaAlerts.emptyBody')}
      </Text>
    </View>
  );
}
