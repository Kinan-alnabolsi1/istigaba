// Waveform bars (design 10; DESIGN_TOKENS §5.11 `waveform-active` / `waveform-idle`). Q6: the bars show
// elapsed time against the 59 s cap, not the live input level (no metering). Decorative and never
// mirrored: the bars always run left to right, in Arabic too.
import { useTokens } from '@istigaba/ui';
import { View } from 'react-native';

/** Fixed bar heights in px, shaped like the design page (not a measurement of the sound). */
const BARS = [
  14, 24, 34, 22, 40, 30, 18, 44, 36, 26, 48, 32, 20, 38, 28, 42, 22, 34, 16, 30, 24, 36, 18, 26,
  14,
];

export function Waveform({ elapsedMs, maxMs }: { elapsedMs: number; maxMs: number }) {
  const tokens = useTokens();
  const ratio = maxMs > 0 ? Math.min(1, Math.max(0, elapsedMs / maxMs)) : 0;
  const active = Math.floor(ratio * BARS.length);
  return (
    <View
      testID="voice-waveform"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ direction: 'ltr' }}
      className="h-14 flex-row items-center justify-center gap-1.5"
    >
      {BARS.map((height, index) => (
        <View
          // The bar list is fixed: it never changes order or length.
          key={index}
          className="w-1.5 rounded-full"
          style={{
            height,
            backgroundColor: tokens[index < active ? 'waveform-active' : 'waveform-idle'],
          }}
        />
      ))}
    </View>
  );
}
