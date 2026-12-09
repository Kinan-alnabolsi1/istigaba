// S9 P3/P4 pure helpers: the list rows with day separators (design 12) and the check that an
// uncertain send was stored after all (owner Q3). No React.
import { chatRows, dayKind, localDayKey } from '../src/features/chat/rows';
import { findStoredMessage } from '../src/features/chat/thread';
import { chatMessage } from './chat-fixtures';

const NOW = new Date(2026, 11, 9, 20, 0, 0);
const at = (day: number, hours: number) => new Date(2026, 11, day, hours, 0, 0).toISOString();

describe('FR-025 chat rows', () => {
  it('FR-025 one separator before the first message of each local day, oldest first', () => {
    const rows = chatRows(
      [
        chatMessage(1, { sent_at: at(5, 9) }),
        chatMessage(2, { sent_at: at(8, 10) }),
        chatMessage(3, { sent_at: at(8, 23) }),
        chatMessage(4, { sent_at: at(9, 0) }),
      ],
      NOW,
    );

    expect(rows.map((row) => (row.type === 'day' ? `day:${row.day}` : row.message.id))).toEqual([
      'day:date',
      1,
      'day:yesterday',
      2,
      3,
      'day:today',
      4,
    ]);
    expect(rows.map((row) => row.key)).toEqual([
      'day-2026-12-05',
      'message-1',
      'day-2026-12-08',
      'message-2',
      'message-3',
      'day-2026-12-09',
      'message-4',
    ]);
  });

  it('FR-025 an empty chat has no rows', () => {
    expect(chatRows([], NOW)).toEqual([]);
  });

  it('FR-025 keys stay unique when a day comes back after another (times out of id order)', () => {
    const rows = chatRows(
      [
        chatMessage(1, { sent_at: at(8, 10) }),
        chatMessage(2, { sent_at: at(9, 10) }),
        chatMessage(3, { sent_at: at(8, 11) }),
      ],
      NOW,
    );
    const keys = rows.map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('FR-025 dayKind and localDayKey use the local calendar', () => {
    expect(localDayKey(new Date(2026, 0, 3, 23, 59))).toBe('2026-01-03');
    expect(dayKind(at(9, 1), NOW)).toBe('today');
    expect(dayKind(at(8, 23), NOW)).toBe('yesterday');
    expect(dayKind(at(7, 12), NOW)).toBe('date');
    // Across a month boundary.
    expect(dayKind(new Date(2026, 10, 30, 12).toISOString(), new Date(2026, 11, 1, 8))).toBe(
      'yesterday',
    );
  });
});

describe('FR-025 Q3 findStoredMessage', () => {
  const thread = [
    chatMessage(10, { is_mine: true, message: 'نعم' }),
    chatMessage(11, { is_mine: false, message: 'نعم' }),
    chatMessage(12, { is_mine: true, message: 'شكراً' }),
  ];

  it('FR-025 finds the citizen’s message with exactly that text newer than the last known id', () => {
    expect(findStoredMessage(thread, 'شكراً', 11)?.id).toBe(12);
  });

  it('FR-025 ignores older messages, the operations room’s and other texts', () => {
    expect(findStoredMessage(thread, 'نعم', 10)).toBeUndefined();
    expect(findStoredMessage(thread, 'شكراً', 12)).toBeUndefined();
    expect(findStoredMessage(thread, 'شكرا', 11)).toBeUndefined();
  });

  it('FR-025 an empty chat before the send: any matching message of the citizen counts', () => {
    expect(findStoredMessage(thread, 'نعم', undefined)?.id).toBe(10);
  });
});
