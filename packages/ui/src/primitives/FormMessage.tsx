// Callout for form-level results (error / success / info). The tone is also stated in text via
// `title` when given, and the callout is announced as an alert.
import type { ColorToken } from '@istigaba/config';
import { View } from 'react-native';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export type FormMessageTone = 'danger' | 'success' | 'info';

export function FormMessage({
  tone,
  message,
  title,
}: {
  tone: FormMessageTone;
  message: string;
  title?: string;
}) {
  const tokens = useTokens();
  const fg = tokens[`callout-${tone}-fg` as ColorToken];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="gap-1 rounded-input-m border p-3"
      style={{
        backgroundColor: tokens[`callout-${tone}-bg` as ColorToken],
        borderColor: tokens[`callout-${tone}-border` as ColorToken],
      }}
    >
      {title ? (
        <Text variant="label" weight={700} style={{ color: fg }}>
          {title}
        </Text>
      ) : null}
      <Text variant="body" className="text-start" style={{ color: fg }}>
        {message}
      </Text>
    </View>
  );
}
