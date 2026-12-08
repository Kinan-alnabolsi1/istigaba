// Voice note length shown as "m:ss" (FR-007, NFR-022). Display only: it truncates partial seconds,
// so a note never reads longer than it is; validation uses exact milliseconds (attachment-limits).
import { formatDuration, formatTimer } from '../src/lib/format';

describe('FR-007 voice note duration display', () => {
  it('FR-007 shows whole elapsed seconds without rounding up', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(999)).toBe('0:00');
    expect(formatDuration(18_000)).toBe('0:18');
    expect(formatDuration(18_700)).toBe('0:18');
    expect(formatDuration(59_000)).toBe('0:59');
    expect(formatDuration(59_600)).toBe('0:59');
    expect(formatDuration(59_999)).toBe('0:59');
    expect(formatDuration(60_000)).toBe('1:00');
    expect(formatDuration(60_400)).toBe('1:00');
    expect(formatDuration(61_000)).toBe('1:01');
  });

  it('FR-007 never shows a negative or invalid length', () => {
    expect(formatDuration(-500)).toBe('0:00');
    expect(formatDuration(Number.NaN)).toBe('0:00');
  });
});

describe('FR-014 AI voice message timer (S8 P3, Q7)', () => {
  it('FR-014 shows mm:ss like the design (00:14) and never rounds up', () => {
    expect(formatTimer(0)).toBe('00:00');
    expect(formatTimer(14_000)).toBe('00:14');
    expect(formatTimer(14_999)).toBe('00:14');
    expect(formatTimer(59_000)).toBe('00:59');
    expect(formatTimer(59_999)).toBe('00:59');
    expect(formatTimer(60_000)).toBe('01:00');
  });

  it('FR-014 never shows a negative or invalid time', () => {
    expect(formatTimer(-1)).toBe('00:00');
    expect(formatTimer(Number.NaN)).toBe('00:00');
  });
});
