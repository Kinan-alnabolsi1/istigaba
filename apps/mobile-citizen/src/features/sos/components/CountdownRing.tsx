// Countdown ring (design 06): a white arc for the time left over the `sos-ring-track`, with the digit
// (`display-sos`, Inter, tabular, Latin digits in both languages) and the plural "seconds" unit.
// Motion (DESIGN_TOKENS.md §7.5): the arc moves linearly through each second; under reduced motion,
// or before the setting is known, it steps once per second. The digit is the real information and
// never depends on the animation. RTL mirrors the arc, as in page 06 ar.
import { Text, useLang, useTokens } from '@istigaba/ui';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

const SIZE = 216;
const STROKE = 8;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function CountdownRing({
  remaining,
  total,
  reducedMotion,
  full = false,
}: {
  remaining: number;
  total: number;
  /** `null` while the OS setting is unknown: treated as reduced. */
  reducedMotion: boolean | null;
  /** Sending: the ring is full and the digit is hidden (no design, needs review). */
  full?: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const rtl = useLang() === 'ar';
  const fraction = full ? 1 : Math.max(0, Math.min(1, remaining / total));
  const progress = useRef(new Animated.Value(fraction)).current;

  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(fraction);
    if (full || reducedMotion !== false || remaining <= 0) return undefined;
    const animation = Animated.timing(progress, {
      toValue: Math.max(0, (remaining - 1) / total),
      duration: 1_000,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [fraction, full, progress, reducedMotion, remaining, total]);

  const offset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [CIRCUMFERENCE, 0],
  });
  const unit = t('mobile:sos.countdown.seconds', { count: remaining });

  return (
    <View
      testID="sos-countdown"
      accessible
      accessibilityRole="timer"
      accessibilityLabel={full ? t('mobile:sos.countdown.sending') : `${remaining} ${unit}`}
      accessibilityLiveRegion="polite"
      style={{ width: SIZE, height: SIZE }}
      className="items-center justify-center"
    >
      <View
        testID="sos-ring-arc"
        style={{ position: 'absolute', inset: 0, transform: [{ scaleX: rtl ? -1 : 1 }] }}
      >
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={tokens['sos-ring-track']}
            strokeWidth={STROKE}
            fill="none"
          />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={tokens['sos-foreground']}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={offset}
            // Start at 12 o'clock and run clockwise (mirrored to anticlockwise in RTL).
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
      </View>
      {full ? null : (
        <>
          <Text
            variant="display-sos"
            style={{
              color: tokens['sos-foreground'],
              fontVariant: ['tabular-nums'],
              writingDirection: 'ltr',
            }}
          >
            {String(remaining)}
          </Text>
          <Text variant="title-sm" style={{ color: tokens['sos-foreground'] }}>
            {unit}
          </Text>
        </>
      )}
    </View>
  );
}
