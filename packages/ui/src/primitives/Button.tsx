// Mobile button (DESIGN_TOKENS.md: 52 px, button-mobile type). Busy/disabled state is exposed to
// assistive tech through accessibilityState, never by colour alone.
import type { ColorToken } from '@istigaba/config';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { LucideIcon } from '../icons';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'outline' | 'destructive' | 'outline-destructive';

const BOX: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  outline: 'border-[1.5px] border-primary bg-card',
  destructive: 'bg-destructive',
  'outline-destructive': 'border-[1.5px] border-destructive bg-card',
};
const LABEL: Record<ButtonVariant, ColorToken> = {
  primary: 'primary-foreground',
  outline: 'primary',
  destructive: 'destructive-foreground',
  'outline-destructive': 'danger-text',
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading = false,
  disabled = false,
  accessibilityHint,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Optional leading icon (decorative; the label names the action). */
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}) {
  const tokens = useTokens();
  const inactive = disabled || loading;
  const box = disabled ? 'bg-disabled-bg' : BOX[variant];
  const color = tokens[disabled ? 'text-disabled' : LABEL[variant]];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      {...(accessibilityHint !== undefined ? { accessibilityHint } : {})}
      {...(testID !== undefined ? { testID } : {})}
      disabled={inactive}
      onPress={onPress}
      className={`min-h-[52px] flex-row items-center justify-center gap-2 rounded-lg px-6 ${box}`}
    >
      {loading ? <ActivityIndicator color={color} /> : null}
      {!loading && Icon ? <Icon size={20} color={color} strokeWidth={2} /> : null}
      <View>
        {/* One line: Android could move the last word to a hidden second line. A label too long for
            a narrow button shrinks instead of being cut. */}
        <Text
          variant="button-mobile"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ color }}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
