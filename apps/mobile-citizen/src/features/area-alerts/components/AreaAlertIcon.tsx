// Triangle tile of an area alert, in the same danger tint as the area alert notification icon
// (design 08). Decorative: the card or header text names the alert.
import { TriangleAlert, useTokens } from '@istigaba/ui';
import { View } from 'react-native';

export function AreaAlertIcon({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const tokens = useTokens();
  const box = size === 'lg' ? 'h-14 w-14' : 'h-12 w-12';
  return (
    <View
      testID="area-alert-icon"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`${box} items-center justify-center rounded-full`}
      style={{ backgroundColor: tokens['callout-danger-bg'] }}
    >
      <TriangleAlert size={size === 'lg' ? 26 : 22} color={tokens['danger-text']} strokeWidth={2} />
    </View>
  );
}
