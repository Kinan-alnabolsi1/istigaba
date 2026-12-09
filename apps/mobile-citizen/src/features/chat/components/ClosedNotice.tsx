// The read-only note above the disabled composer of a closed report (D-18). No design page: built
// from the info callout style (no design, needs review).
import { Lock, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export function ClosedNotice() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View
      testID="chat-closed-notice"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-2 rounded-input-m border p-3"
      style={{
        backgroundColor: tokens['callout-info-bg'],
        borderColor: tokens['callout-info-border'],
      }}
    >
      <Lock size={18} color={tokens['callout-info-fg']} strokeWidth={2} />
      <Text
        variant="body"
        className="flex-1 text-start"
        style={{ color: tokens['callout-info-fg'] }}
      >
        {t('mobile:chat.closed')}
      </Text>
    </View>
  );
}
