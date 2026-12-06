// Seconds left before "Try again" is allowed after a 429 (NFR-011). Read from the wall clock, so
// time spent in the background counts; refreshed at each whole second and when the app returns.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { remainingSeconds } from '../countdown';

export function useRetryWait(retryAt: number | null, now: () => number = Date.now): number {
  const [, setTick] = useState(0);
  const left = retryAt === null ? 0 : remainingSeconds(retryAt, now());

  useEffect(() => {
    if (retryAt === null || left <= 0) return;
    const ms = Math.max(0, retryAt - now());
    const timer = setTimeout(() => setTick((n) => n + 1), ms % 1000 || 1000);
    return () => clearTimeout(timer);
  }, [retryAt, left, now]);

  useEffect(() => {
    if (retryAt === null) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') setTick((n) => n + 1);
    });
    return () => subscription.remove();
  }, [retryAt]);

  return left;
}
