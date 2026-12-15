// Unit availability chip (designs 02 and 09; TB-S7-2, FR-021): dot + localized label on the
// `avail-{level}-*` tokens (DESIGN_TOKENS.md §5.10), announced as "Unit availability: Busy". Never
// colour alone. Drawn only from the server's answer (read or PATCH); hidden while the availability is
// unknown (pending, failed, or 403 for a rep without a unit).
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useUnitState } from '../hooks/useUnit';

export function UnitAvailabilityChip() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const availability = useUnitState()?.availability;
  if (!availability) return null;
  const label = t(`mobile:unit.availability.${availability}`);
  const fg = tokens[`avail-${availability}-fg`];
  return (
    <View
      testID="unit-availability-chip"
      accessible
      accessibilityLabel={t('mobile:unit.chipLabel', { level: label })}
      className="h-8 flex-row items-center gap-1.5 self-center rounded-full px-3"
      style={{
        backgroundColor: tokens[`avail-${availability}-bg`],
        borderWidth: 1,
        borderColor: tokens[`avail-${availability}-border`],
      }}
    >
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: fg }} />
      <Text variant="label" weight={700} numberOfLines={1} style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}
