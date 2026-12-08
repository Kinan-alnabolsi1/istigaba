// Large recording timer "00:14" (design 10, `display-timer`): Latin tabular digits, written left to
// right in both languages (never mirrored). Hidden from screen readers: the controls carry the state.
import { Text, useTokens } from '@istigaba/ui';
import { formatTimer } from '../../../lib/format';

export function RecordingTimer({ elapsedMs }: { elapsedMs: number }) {
  const tokens = useTokens();
  return (
    <Text
      testID="voice-timer"
      variant="display-timer"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ color: tokens.foreground, fontVariant: ['tabular-nums'], writingDirection: 'ltr' }}
    >
      {formatTimer(elapsedMs)}
    </Text>
  );
}
