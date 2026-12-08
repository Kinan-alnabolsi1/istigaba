// Voice message controls (design 10): the 96 px round record button with its halo (`record-button`,
// `record-button-ring`) and, at the start side, the round outlined trash button (left in English,
// right in Arabic: the row follows the layout direction). An empty slot of the same width at the end
// keeps the main button centred. The caption under them says what the main button does.
import { Send, Square, Text, Trash2, useTokens, type LucideIcon } from '@istigaba/ui';
import { ActivityIndicator, Pressable, View } from 'react-native';

export function RecordControls({
  mainLabel,
  mainIcon,
  caption,
  deleteLabel,
  onMain,
  onDelete,
  busy,
}: {
  mainLabel: string;
  mainIcon: 'stop' | 'send';
  caption: string;
  deleteLabel: string;
  onMain: () => void;
  onDelete: () => void;
  /** Stopping or starting: the main button waits (exposed as busy, not by colour). */
  busy: boolean;
}) {
  const tokens = useTokens();
  // DESIGN_TOKENS §5.11: the record button carries a white icon in both modes. `sos-foreground` is the
  // white of the same red family (record-button has no foreground token of its own).
  const iconColor = tokens['sos-foreground'];
  const Icon: LucideIcon = mainIcon === 'stop' ? Square : Send;
  return (
    <View className="items-center gap-4">
      <View className="flex-row items-center justify-center gap-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={deleteLabel}
          onPress={onDelete}
          hitSlop={8}
          className="h-16 w-16 items-center justify-center rounded-full border border-input bg-card"
        >
          <Trash2 size={24} color={tokens.foreground} strokeWidth={2} />
        </Pressable>
        <View
          className="h-[116px] w-[116px] items-center justify-center rounded-full"
          style={{ backgroundColor: tokens['record-button-ring'] }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mainLabel}
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={onMain}
            className="h-24 w-24 items-center justify-center rounded-full"
            style={{ backgroundColor: tokens['record-button'] }}
          >
            {busy ? (
              <ActivityIndicator color={iconColor} />
            ) : (
              <Icon
                size={28}
                color={iconColor}
                fill={mainIcon === 'stop' ? iconColor : 'none'}
                strokeWidth={2}
              />
            )}
          </Pressable>
        </View>
        <View className="h-16 w-16" />
      </View>
      <Text variant="label" weight={700} className="text-center">
        {caption}
      </Text>
    </View>
  );
}
