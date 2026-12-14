// Realtime connection state (plan S6-mobile §14.8, Track A TB-S7-1 item 5; same states as the Web Ops
// "Live" indicator): a dot plus a text label, never colour alone. A filled live-dot when connected,
// an empty ring otherwise. `tone="header"` sits on the field app's navy header bar. The caller passes
// localized strings (this package has no i18n) and hides it while realtime is idle.
import { View } from 'react-native';
import { useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export type LiveIndicatorStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export function LiveIndicator({
  status,
  label,
  accessibilityLabel,
  tone = 'surface',
}: {
  status: LiveIndicatorStatus;
  /** Localized state text, e.g. "Live" or "Reconnecting…". */
  label: string;
  /** Localized "<what>: <state>" for screen readers. */
  accessibilityLabel: string;
  tone?: 'surface' | 'header' | undefined;
}) {
  const tokens = useTokens();
  const connected = status === 'connected';
  const onHeader = tone === 'header';
  const muted = onHeader ? tokens['field-header-muted'] : tokens['text-secondary'];
  const textColor = connected
    ? onHeader
      ? tokens['field-header-foreground']
      : tokens['live-fg']
    : muted;
  return (
    <View
      testID="live-indicator"
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-1.5"
    >
      <View
        testID={connected ? 'live-dot-filled' : 'live-dot-ring'}
        style={
          connected
            ? {
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: tokens['live-dot'],
                borderWidth: 2,
                borderColor: tokens['live-halo'],
              }
            : { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: muted }
        }
      />
      <Text variant="caption" weight={600} numberOfLines={1} style={{ color: textColor }}>
        {label}
      </Text>
    </View>
  );
}
