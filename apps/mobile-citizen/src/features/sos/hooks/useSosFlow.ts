// SOS flow (docs/plans/S5-mobile.md §B–§D): countdown → sending → sent | failed.
//
// - The length is fixed when the screen opens (Q2): a settings answer that arrives later never
//   changes a running countdown.
// - Time comes from a deadline and the wall clock. JS timers only refresh the digit; they may be
//   suspended in the background, so the deadline is checked again when the app becomes active.
// - Decision 5: the countdown keeps running in the background; if it reaches zero there, the SOS is
//   sent when the app is active again. If the OS kills the app first, nothing is sent (nothing is
//   persisted).
// - One Idempotency-Key per attempt, created when the screen opens; at most one request (`fire`).
// - Leaving the screen before the send starts (cancel, Back, gesture, sign-out) cancels it.
import { toApiError, type ApiError } from '@istigaba/api-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { newIdempotencyKey } from '../../../lib/api';
import type { GeoPoint } from '../../../services/location';
import { sosApi, type CitizenReport } from '../api/sos.api';
import { createSosCountdown, type SosCountdown } from '../countdown';

export type SosFlowState =
  | { phase: 'counting'; remaining: number }
  | { phase: 'sending'; location: GeoPoint | null }
  | { phase: 'sent'; location: GeoPoint | null; report: CitizenReport }
  | { phase: 'failed'; location: GeoPoint | null; error: ApiError };

export interface SosFlow {
  state: SosFlowState;
  /** The countdown length this attempt uses, in seconds. */
  totalSeconds: number;
  /** Cancels before the send starts. False when the send already started (it cannot be cancelled). */
  cancel(): boolean;
}

export function useSosFlow({
  timeoutSeconds,
  resolveLocation,
  now = Date.now,
}: {
  timeoutSeconds: number;
  /** The point to send at the moment of sending (or null). Read once, when the send starts. */
  resolveLocation: (now: number) => GeoPoint | null;
  now?: () => number;
}): SosFlow {
  const [attempt] = useState(() => ({
    totalSeconds: timeoutSeconds,
    key: newIdempotencyKey(),
    countdown: createSosCountdown({ durationMs: timeoutSeconds * 1000, now }) as SosCountdown,
  }));
  const { countdown, key, totalSeconds } = attempt;
  const [state, setState] = useState<SosFlowState>({ phase: 'counting', remaining: totalSeconds });
  const mounted = useRef(true);
  const resolveRef = useRef(resolveLocation);
  resolveRef.current = resolveLocation;

  /** Sends when the deadline has passed and the app is active; `fire` makes it happen only once. */
  const evaluate = useCallback(() => {
    const status = countdown.check();
    if (status === 'counting') {
      setState({ phase: 'counting', remaining: countdown.remainingSeconds() });
      return;
    }
    if (status !== 'expired' || AppState.currentState !== 'active') return;
    if (!countdown.fire()) return;

    const location = resolveRef.current(now());
    setState({ phase: 'sending', location });
    sosApi.create({ location }, key).then(
      (report) => mounted.current && setState({ phase: 'sent', location, report }),
      (error: unknown) =>
        mounted.current && setState({ phase: 'failed', location, error: toApiError(error) }),
    );
  }, [countdown, key, now]);

  // Refresh at each whole second until the deadline.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      const left = countdown.remainingMs();
      timer = setTimeout(tick, left % 1000 || 1000);
    };
    const tick = () => {
      evaluate();
      if (countdown.state === 'counting') schedule();
    };
    schedule();
    return () => clearTimeout(timer);
  }, [countdown, evaluate]);

  // Back in the foreground: re-read the clock (timers may not have run in the background).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') evaluate();
    });
    return () => subscription.remove();
  }, [evaluate]);

  // Leaving the screen cancels a countdown that has not been sent yet.
  useEffect(
    () => () => {
      mounted.current = false;
      countdown.cancel();
    },
    [countdown],
  );

  const cancel = useCallback(() => countdown.cancel(), [countdown]);

  return { state, totalSeconds, cancel };
}
