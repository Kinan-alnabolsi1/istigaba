// SOS countdown (FR-006, design 06). Full screen, saturated red in both themes (`sos-surface`),
// light status bar, no header. The countdown starts at once with the cached settings or 5 s (Q2);
// the location runs beside it and never delays it (decision 2, Q7). Cancel, Android Back and
// leaving the screen cancel before zero; nothing is sent (D-09). At zero one request is sent.
//
// After the send (P3): 201 or 200 (replay) caches the returned report and replaces this screen with
// the sent screen, so Back never returns here. A failure shows the error panel with "Try again"
// (same Idempotency-Key and body, no new countdown, Q6) when it can be retried, and "Back to home".
//
// The "sending" state and the error states are not in the mockups: no design, needs review.
import { Text, X, useTokens } from '@istigaba/ui';
import { useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { myReportsKeys } from '../../my-reports';
import { CountdownRing } from '../components/CountdownRing';
import { LocationPanel } from '../components/LocationPanel';
import { SosErrorPanel } from '../components/SosErrorPanel';
import { SosNote } from '../components/SosNote';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRetryWait } from '../hooks/useRetryWait';
import { useSosFlow, type SosFlowState } from '../hooks/useSosFlow';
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

type Failed = Extract<SosFlowState, { phase: 'failed' }>;

/**
 * The error text and the seconds before "Try again" is allowed. For a 429 with `Retry-After` the
 * text counts down the wait (NFR-011); `announce` is the text at the moment of the failure.
 */
function useFailure(failed: Failed | null): { message: string; announce: string; wait: number } {
  const { t } = useTranslation();
  const wait = useRetryWait(failed?.failure.kind === 'rateLimited' ? failed.retryAt : null);
  if (!failed) return { message: '', announce: '', wait: 0 };
  const { failure } = failed;
  const seconds = failure.retryAfterSeconds;
  const announce =
    seconds !== undefined && seconds > 0
      ? t('mobile:sos.errors.rateLimited', { count: seconds })
      : t(failure.message.key);
  const message =
    failure.kind === 'rateLimited' && wait > 0
      ? t('mobile:sos.errors.rateLimited', { count: wait })
      : t(failure.message.key);
  return { message, announce, wait };
}

export function SosCountdownScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const queryClient = useQueryClient();
  const timeoutSeconds = useSosTimeout();
  const location = useSosLocation();
  const reducedMotion = useReducedMotion();
  const flow = useSosFlow({ timeoutSeconds, resolveLocation: location.resolve });
  const { state, totalSeconds, cancel, retry } = flow;
  const counting = state.phase === 'counting';
  const failed = state.phase === 'failed' ? state : null;
  const fg = tokens['sos-foreground'];
  const { message, announce, wait } = useFailure(failed);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const goHome = useCallback(() => router.dismissTo('/'), [router]);

  const onCancel = useCallback(() => {
    if (cancel()) leave();
  }, [cancel, leave]);

  // 201 or 200 (replay): the returned report goes to the query cache (server state only, never
  // AsyncStorage or Zustand) and the sent screen replaces this one. The lists are refreshed; the
  // detail just written is not, so the sent screen needs no request.
  const sentReport = state.phase === 'sent' ? state.report : null;
  useEffect(() => {
    if (!sentReport) return;
    queryClient.setQueryData(myReportsKeys.detail(sentReport.id), sentReport);
    void queryClient.invalidateQueries({ queryKey: ['my-reports', 'list'] });
    void queryClient.invalidateQueries({ queryKey: myReportsKeys.active });
    router.replace({ pathname: '/sos/sent/[id]', params: { id: sentReport.id } });
  }, [sentReport, queryClient, router]);

  // Android Back: cancels during the countdown, does nothing while a request is in flight, and
  // goes home from an error (never resending).
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (state.phase === 'counting') {
        onCancel();
        return true;
      }
      if (state.phase === 'failed') {
        goHome();
        return true;
      }
      return state.phase === 'sending';
    });
    return () => subscription.remove();
  }, [onCancel, goHome, state.phase]);

  // Announced once, when the countdown starts (iOS; Android also reads the timer's live region).
  const startMessage = useRef(t('mobile:sos.countdown.a11yStart')).current;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(startMessage);
  }, [startMessage]);

  const panel = counting
    ? location.status(Date.now())
    : sentStatus(state.location, location.status(Date.now()));
  const retryBlocked = failed !== null && wait > 0;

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
          {failed ? null : (
            <Text
              variant="headline-sm"
              accessibilityRole="header"
              className="text-center"
              style={{ color: fg }}
            >
              {counting ? t('mobile:sos.countdown.heading') : t('mobile:sos.countdown.sending')}
            </Text>
          )}
        </View>
        {failed ? (
          <SosErrorPanel message={message} announce={announce} />
        ) : (
          <View className="py-4">
            <CountdownRing
              remaining={counting ? state.remaining : 0}
              total={totalSeconds}
              reducedMotion={reducedMotion}
              full={!counting}
            />
          </View>
        )}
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
        ) : failed ? (
          <>
            {failed.failure.retryable ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('mobile:sos.errors.retry')}
                accessibilityState={{ disabled: retryBlocked }}
                disabled={retryBlocked}
                onPress={() => retry()}
                className={`min-h-[64px] items-center justify-center rounded-xl px-6 ${
                  retryBlocked ? 'opacity-60' : ''
                }`}
                style={{ backgroundColor: tokens['sos-button-bg'] }}
              >
                <Text variant="title-md" weight={600} style={{ color: tokens['sos-button-fg'] }}>
                  {t('mobile:sos.errors.retry')}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('mobile:sos.errors.backHome')}
              onPress={goHome}
              className="min-h-[52px] items-center justify-center rounded-xl border-[1.5px] px-6"
              style={{ borderColor: fg }}
            >
              <Text variant="title-sm" weight={600} style={{ color: fg }}>
                {t('mobile:sos.errors.backHome')}
              </Text>
            </Pressable>
          </>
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
