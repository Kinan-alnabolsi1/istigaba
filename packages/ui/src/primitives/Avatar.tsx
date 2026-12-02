// Initial-letter avatar on the primary colour (design: field "Account" header card).
import { View } from 'react-native';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  const tokens = useTokens();
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className="items-center justify-center rounded-full bg-primary"
      style={{ width: size, height: size }}
    >
      <Text variant="title-md" style={{ color: tokens['primary-foreground'] }}>
        {initial}
      </Text>
    </View>
  );
}
