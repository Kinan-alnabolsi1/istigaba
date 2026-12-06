// Error panel on the red SOS screen after a failed send. No design, needs review (plan "Design
// pages"): the `sos-panel` callout shape of page 06 with an icon and the message, never colour
// alone. Announced at once (assertive live region on Android, an announcement on iOS).
import { CircleAlert, Text, useTokens } from '@istigaba/ui';
import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';

export function SosErrorPanel({ message, announce }: { message: string; announce: string }) {
  const tokens = useTokens();
  const fg = tokens['sos-foreground'];

  // Announced when the error appears (not on every second of a 429 wait).
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(announce);
  }, [announce]);

  return (
    <View
      testID="sos-error-panel"
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={message}
      className="w-full flex-row items-center gap-3 rounded-xl px-4 py-3.5"
      style={{ backgroundColor: tokens['sos-panel'] }}
    >
      <CircleAlert size={24} color={fg} strokeWidth={2} />
      <Text variant="title-sm" className="flex-1 text-start" style={{ color: fg }}>
        {message}
      </Text>
    </View>
  );
}
