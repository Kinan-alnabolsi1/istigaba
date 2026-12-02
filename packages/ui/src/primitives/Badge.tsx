// Small tinted pill with a leading icon (design: "Field Units app" badge on the login screen).
import { View } from 'react-native';
import type { LucideIcon } from '../icons';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export function Badge({ icon: Icon, label }: { icon?: LucideIcon; label: string }) {
  const tokens = useTokens();
  return (
    <View className="flex-row items-center gap-1.5 self-start rounded-md bg-surface-tint px-2.5 py-1">
      {Icon ? <Icon size={14} color={tokens['callout-info-fg']} strokeWidth={2} /> : null}
      <Text
        variant="caption"
        weight={600}
        numberOfLines={1}
        style={{ color: tokens['callout-info-fg'] }}
      >
        {label}
      </Text>
    </View>
  );
}
