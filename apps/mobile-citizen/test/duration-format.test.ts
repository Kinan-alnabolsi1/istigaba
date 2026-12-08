// Voice note length shown as "m:ss" (FR-007, NFR-022). Display only: it truncates partial seconds,
// so a note never reads longer than it is; validation uses exact milliseconds (attachment-limits).
import { formatDuration } from '../src/lib/format';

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
