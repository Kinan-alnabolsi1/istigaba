// SOS countdown (FR-006, design 06). Full screen, saturated red in both themes (`sos-surface`),
// light status bar, no header. The countdown starts at once with the cached settings or 5 s (Q2);
// the location runs beside it and never delays it (decision 2, Q7). Cancel, Android Back and
// leaving the screen cancel before zero; nothing is sent (D-09). At zero one request is sent.
//
// The "sending" state is not in the mockups: no design, needs review. What follows a send (the sent
// screen, the error panels and "Try again") is S5 P3.
import { Text, X, useTokens } from '@istigaba/ui';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CountdownRing } from '../components/CountdownRing';
import { LocationPanel } from '../components/LocationPanel';
import { SosNote } from '../components/SosNote';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useSosFlow } from '../hooks/useSosFlow';
import { useSosLocation, type SosLocationStatus } from '../hooks/useSosLocation';
import { useSosTimeout } from '../hooks/useSosTimeout';

/** After the send started, the panel shows the location that was actually sent. */
function sentStatus(
  location: { latitude: number; longitude: number } | null,
  live: SosLocationStatus,
): SosLocationStatus {
  if (location) return { kind: 'found', point: location };
  return live.kind === 'off' ? live : { kind: 'unavailable' };
}

export function SosCountdownScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const timeoutSeconds = useSosTimeout();
  const location = useSosLocation();
  const reducedMotion = useReducedMotion();
  const flow = useSosFlow({ timeoutSeconds, resolveLocation: location.resolve });
  const { state, totalSeconds, cancel } = flow;
  const counting = state.phase === 'counting';
  const fg = tokens['sos-foreground'];

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const onCancel = useCallback(() => {
    if (cancel()) leave();
  }, [cancel, leave]);

  // Android Back cancels during the countdown; while the request is in flight it does nothing.
  // After the send, the default Back applies (P3 replaces this screen with the result).
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (state.phase === 'counting') {
        onCancel();
        return true;
      }
      return state.phase === 'sending';
    });
    return () => subscription.remove();
  }, [onCancel, state.phase]);

  // Announced once, when the countdown starts (iOS; Android also reads the timer's live region).
  const startMessage = useRef(t('mobile:sos.countdown.a11yStart')).current;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(startMessage);
  }, [startMessage]);

  const panel = counting
    ? location.status(Date.now())
    : sentStatus(state.location, location.status(Date.now()));

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: tokens['sos-surface'] }}
      edges={['top', 'bottom']}
    >
      <StatusBar style="light" />
      <View className="flex-1 items-center gap-6 px-6 pt-10">
        <View className="items-center gap-3">
          <Text variant="title-lg" style={{ color: fg, letterSpacing: 4 }} weight={700}>
            {t('mobile:sos.countdown.label')}
          </Text>
          <Text
            variant="headline-sm"
            accessibilityRole="header"
            className="text-center"
            style={{ color: fg }}
          >
            {counting ? t('mobile:sos.countdown.heading') : t('mobile:sos.countdown.sending')}
          </Text>
        </View>
        <View className="py-4">
          <CountdownRing
            remaining={counting ? state.remaining : 0}
            total={totalSeconds}
            reducedMotion={reducedMotion}
            full={!counting}
          />
        </View>
        <LocationPanel status={panel} />
        <SosNote />
      </View>
      <View className="gap-3 px-6 pb-6">
        {counting ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile:sos.countdown.cancel')}
            onPress={onCancel}
            className="min-h-[64px] flex-row items-center justify-center gap-2 rounded-xl px-6"
            style={{ backgroundColor: tokens['sos-button-bg'] }}
          >
            <X size={22} color={tokens['sos-button-fg']} strokeWidth={2} />
            <Text variant="title-md" weight={600} style={{ color: tokens['sos-button-fg'] }}>
              {t('mobile:sos.countdown.cancel')}
            </Text>
          </Pressable>
        ) : (
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('mobile:sos.countdown.sending')}
            accessibilityState={{ disabled: true, busy: state.phase === 'sending' }}
            className="min-h-[64px] items-center justify-center rounded-xl px-6 opacity-80"
            style={{ backgroundColor: tokens['sos-button-bg'] }}
          >
            {state.phase === 'sending' ? (
              <ActivityIndicator color={tokens['sos-button-fg']} />
            ) : null}
          </View>
        )}
        {counting ? (
          <Text variant="body" className="text-center" style={{ color: fg }}>
            {t('mobile:sos.countdown.cancelNote')}
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
