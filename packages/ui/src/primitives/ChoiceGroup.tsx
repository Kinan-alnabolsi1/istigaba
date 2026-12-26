// Single-choice chips (theme, language …). Selection is shown by border + weight +
// accessibilityState, never by colour alone (pattern from the S0 placeholder).
import { Pressable, View } from 'react-native';
import { LabelText } from './LabelText';
import { Text } from './Text';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
}

export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        className="flex-row flex-wrap gap-2"
      >
        {options.map((option) => {
          const selected = option.value === value;
          const box = selected ? 'border-selected-border bg-surface-selected' : 'border-border';
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              onPress={() => onChange(option.value)}
              hitSlop={8}
              className={`min-h-11 justify-center rounded-md border px-4 ${box}`}
            >
              <LabelText variant="label" weight={selected ? 700 : 500}>
                {option.label}
              </LabelText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
