// S5 P2 (T3, T4): the SOS countdown length (Q2) and the deadline-based countdown (plan §B).
// Pure logic: no React, no timers. The clock is injected.
import {
  createSosCountdown,
  remainingSeconds,
  resolveSosTimeout,
  SOS_DEFAULT_TIMEOUT_SECONDS,
} from '../src/features/sos/countdown';

describe('FR-006 FR-036 SOS countdown length (Q2)', () => {
  it.each([
    [3, 3],
    [5, 5],
    [12, 12],
    [30, 30],
  ])(
    'FR-006 FR-036 uses a valid sos_cancel_timeout_seconds of %p as %p seconds',
    (value, seconds) => {
      expect(resolveSosTimeout(value)).toBe(seconds);
    },
  );

  it.each([
    ['2 (below 3)', 2],
    ['31 (above 30)', 31],
    ['0 (Prism default)', 0],
    ['a negative number', -5],
    ['null', null],
    ['undefined (missing)', undefined],
    ['a non-numeric string', 'invalid'],
    ['a numeric string', '10'],
    ['a fraction', 5.5],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['an object', { seconds: 10 }],
    ['a boolean', true],
  ])('FR-006 FR-036 falls back to 5 seconds for %s', (_label, value) => {
    expect(resolveSosTimeout(value)).toBe(5);
    expect(SOS_DEFAULT_TIMEOUT_SECONDS).toBe(5);
  });
});

describe('FR-006 remaining seconds', () => {
  it('FR-006 rounds the time left up to whole seconds and never goes below zero', () => {
    expect(remainingSeconds(5_000, 0)).toBe(5);
    expect(remainingSeconds(5_000, 1)).toBe(5);
    expect(remainingSeconds(5_000, 1_000)).toBe(4);
    expect(remainingSeconds(5_000, 4_999)).toBe(1);
    expect(remainingSeconds(5_000, 5_000)).toBe(0);
    expect(remainingSeconds(5_000, 60_000)).toBe(0);
  });
});

describe('FR-006 deadline-based countdown (plan §B)', () => {
  function clock(start = 1_000_000) {
    let now = start;
    return {
      now: () => now,
      set: (value: number) => (now = value),
      add: (ms: number) => (now += ms),
    };
  }

  it('FR-006 starts counting at once with a deadline of start + duration', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    expect(countdown.state).toBe('counting');
    expect(countdown.deadline).toBe(1_005_000);
    expect(countdown.remainingSeconds()).toBe(5);
  });

  it('FR-006 expires when the deadline passes and fires exactly once', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    c.add(4_999);
    expect(countdown.check()).toBe('counting');
    expect(countdown.fire()).toBe(false);
    c.add(1);
    expect(countdown.check()).toBe('expired');
    expect(countdown.fire()).toBe(true);
    expect(countdown.fire()).toBe(false);
    expect(countdown.check()).toBe('fired');
  });

  it('FR-006 the elapsed time comes from the clock, so a long pause (background) is not lost', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    c.add(2_000);
    expect(countdown.remainingSeconds()).toBe(3);
    // No tick ran for 5 s (JS suspended in the background): the next check still sees the deadline.
    c.add(5_000);
    expect(countdown.check()).toBe('expired');
    expect(countdown.remainingSeconds()).toBe(0);
  });

  it('FR-006 cancelling before zero means it never fires, even after the deadline', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    c.add(1_000);
    expect(countdown.cancel()).toBe(true);
    c.add(10_000);
    expect(countdown.check()).toBe('cancelled');
    expect(countdown.fire()).toBe(false);
    expect(countdown.cancel()).toBe(false);
  });

  it('FR-006 an expired countdown not yet fired (app still in the background) can still be cancelled', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    c.add(6_000);
    expect(countdown.check()).toBe('expired');
    expect(countdown.cancel()).toBe(true);
    expect(countdown.fire()).toBe(false);
  });

  it('FR-006 once fired, cancel has no effect (a request in flight cannot be cancelled)', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    c.add(5_000);
    countdown.check();
    expect(countdown.fire()).toBe(true);
    expect(countdown.cancel()).toBe(false);
    expect(countdown.state).toBe('fired');
  });

  it('FR-006 fire before the deadline does nothing (expiry and cancel race safely)', () => {
    const c = clock();
    const countdown = createSosCountdown({ durationMs: 5_000, now: c.now });
    expect(countdown.fire()).toBe(false);
    expect(countdown.state).toBe('counting');
  });
});
