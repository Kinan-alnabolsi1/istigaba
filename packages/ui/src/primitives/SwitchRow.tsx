// Labelled on/off setting. The state is exposed through the native switch role and value.
import { Switch, View } from 'react-native';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const tokens = useTokens();
  return (
    <View className="flex-row items-center gap-4">
      <View className="flex-1 gap-1">
        <Text variant="body-lg" weight={600} className="text-start">
          {label}
        </Text>
        {description ? (
          <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
        {...(testID !== undefined ? { testID } : {})}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        // DESIGN_TOKENS.md: track `toggle-off` / `toggle-on`, thumb #FFFFFF in both modes
        // (`text-on-chrome` is #FFFFFF in both). A card-coloured thumb vanished on dark cards.
        trackColor={{ false: tokens['toggle-off'], true: tokens['toggle-on'] }}
        thumbColor={tokens['text-on-chrome']}
      />
    </View>
  );
}
