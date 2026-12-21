// Availability radio cards (design 09): Available / Busy / Offline, each with a dot, a label and a
// description (never colour alone; selection is also the border, the radio mark and
// accessibilityState). The checked card is only ever the server's last answer (`confirmed`: the read
// or a PATCH 200); while it is unknown nothing is checked. While the first read is pending
// (`locked`) or a change is sent, every card is locked and the pressed one says "Saving…".
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { UnitAvailability } from '../api/unit.api';

const LEVELS: readonly UnitAvailability[] = ['available', 'busy', 'offline'];

export function AvailabilityPicker({
  confirmed,
  pending,
  locked = false,
  onChange,
}: {
  confirmed: UnitAvailability | undefined;
  pending: UnitAvailability | undefined;
  locked?: boolean;
  onChange: (availability: UnitAvailability) => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const busy = pending !== undefined || locked;
  const title = t('mobile:unit.availabilityTitle');

  return (
    <View className="gap-2">
      <Text variant="label" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {title}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} className="gap-2">
        {LEVELS.map((level) => {
          const checked = confirmed === level;
          const saving = pending === level;
          const solid = tokens[`avail-${level}-solid`];
          const label = t(`mobile:unit.availability.${level}`);
          const hint = t(`mobile:unit.availabilityHint.${level}`);
          return (
            <Pressable
              key={level}
              accessibilityRole="radio"
              accessibilityLabel={`${label}, ${hint}`}
              accessibilityState={{ checked, selected: checked, disabled: busy, busy: saving }}
              disabled={busy}
              onPress={() => onChange(level)}
              className="min-h-16 flex-row items-center gap-3 rounded-lg bg-card px-4 py-3"
              style={{
                borderWidth: checked ? 1.5 : 1,
                borderColor: checked ? solid : tokens.border,
              }}
            >
              <View
                testID={`availability-dot-${level}`}
                className="h-3.5 w-3.5 rounded-full"
                style={{ backgroundColor: solid }}
              />
              <View className="flex-1 gap-0.5">
                <Text variant="body" weight={700} className="text-start">
                  {label}
                </Text>
                <Text
                  variant="caption"
                  className="text-start"
                  style={{ color: tokens['text-secondary'] }}
                >
                  {saving ? t('mobile:unit.saving') : hint}
                </Text>
              </View>
              {saving ? (
                <ActivityIndicator color={solid} />
              ) : (
                <View
                  className="h-6 w-6 items-center justify-center rounded-full"
                  style={{
                    borderWidth: 1.5,
                    borderColor: checked ? solid : tokens['text-secondary'],
                  }}
                >
                  {checked ? (
                    <View className="h-3 w-3 rounded-full" style={{ backgroundColor: solid }} />
                  ) : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
