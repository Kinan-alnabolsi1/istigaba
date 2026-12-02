// Compact segmented control (language, theme). The selected segment is filled and bold and is
// announced through accessibilityState, so selection never relies on colour alone.
import { Pressable, View } from 'react-native';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Spoken label when the visible one is abbreviated (e.g. "EN"). */
  accessibilityLabel?: string;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  stretch = false,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Segments share the full width (wide rows) instead of sizing to their labels. */
  stretch?: boolean;
}) {
  const tokens = useTokens();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className="flex-row overflow-hidden rounded-lg border border-input"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(option.value)}
            className={`min-h-11 min-w-16 items-center justify-center px-4 ${stretch ? 'flex-1' : ''} ${selected ? 'bg-primary' : 'bg-card'}`}
          >
            <Text
              variant="label"
              weight={selected ? 700 : 500}
              style={{ color: tokens[selected ? 'primary-foreground' : 'foreground'] }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
