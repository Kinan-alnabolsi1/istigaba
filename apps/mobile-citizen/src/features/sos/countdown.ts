// SOS countdown rules (docs/plans/S5-mobile.md §B, Q2). Pure functions: no React, no timers.
// The countdown works from a deadline read against a clock, never from counting ticks, so time
// spent in the background (when the OS may suspend JS timers) is never lost.

/** SRS FR-006 default, used whenever the server value is not usable (Q2). */
export const SOS_DEFAULT_TIMEOUT_SECONDS = 5;
/** The range an administrator can set (FR-036, `CONTRACT_NOTES_TRACK_B.md`). */
export const SOS_MIN_TIMEOUT_SECONDS = 3;
export const SOS_MAX_TIMEOUT_SECONDS = 30;

/**
 * `sos_cancel_timeout_seconds` → countdown length. Only an integer from 3 to 30 is used; anything
 * else (missing, null, 0 from Prism, out of range, a string, a fraction) gives 5 s.
 */
export function resolveSosTimeout(value: unknown): number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= SOS_MIN_TIMEOUT_SECONDS &&
    value <= SOS_MAX_TIMEOUT_SECONDS
    ? value
    : SOS_DEFAULT_TIMEOUT_SECONDS;
}

/** Whole seconds left, rounded up (the digit on screen), never below zero. */
export function remainingSeconds(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/**
 * - `counting`: before the deadline.
 * - `expired`: the deadline passed but the send has not started (the app may be in the background).
 * - `fired`: the send started; nothing can cancel it any more.
 * - `cancelled`: the user left or cancelled first; it never fires.
 */
export type SosCountdownState = 'counting' | 'expired' | 'fired' | 'cancelled';

export interface SosCountdown {
  readonly deadline: number;
  readonly state: SosCountdownState;
  remainingMs(): number;
  remainingSeconds(): number;
  /** Moves `counting` to `expired` once the deadline has passed; returns the state. */
  check(): SosCountdownState;
  /** `expired` → `fired`. True exactly once, so the SOS is sent at most once. */
  fire(): boolean;
  /** `counting` or `expired` → `cancelled`. False once fired or already cancelled. */
  cancel(): boolean;
}

export function createSosCountdown({
  durationMs,
  now = () => Date.now(),
}: {
  durationMs: number;
  now?: () => number;
}): SosCountdown {
  const deadline = now() + durationMs;
  let state: SosCountdownState = 'counting';

  const check = (): SosCountdownState => {
    if (state === 'counting' && now() >= deadline) state = 'expired';
    return state;
  };

  return {
    deadline,
    get state() {
      return state;
    },
    remainingMs: () => Math.max(0, deadline - now()),
    remainingSeconds: () => remainingSeconds(deadline, now()),
    check,
    fire() {
      if (check() !== 'expired') return false;
      state = 'fired';
      return true;
    },
    cancel() {
      if (state !== 'counting' && state !== 'expired') return false;
      state = 'cancelled';
      return true;
    },
  };
}
