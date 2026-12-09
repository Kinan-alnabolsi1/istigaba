// The rows of the chat list (design 12): a day separator before the first message of each day, then
// the messages of that day. Pure: no React. Days are the device's local calendar days of `sent_at`.
import type { ChatMessage } from './api/chat.api';

export type ChatRow =
  | { type: 'day'; key: string; day: DayKind; iso: string }
  | { type: 'message'; key: string; message: ChatMessage };

/** "Today", "Yesterday" or a date. */
export type DayKind = 'today' | 'yesterday' | 'date';

/** "2026-12-09" in the device's time zone. */
export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dayKind(iso: string, now: Date = new Date()): DayKind {
  const key = localDayKey(new Date(iso));
  if (key === localDayKey(now)) return 'today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return key === localDayKey(yesterday) ? 'yesterday' : 'date';
}

/**
 * Rows oldest first: `messages` must already be ascending by id (see `mergeMessages`). Keys are stable
 * across refreshes (`day-<date>`, `message-<id>`), so the list keeps its items when pages are merged.
 */
export function chatRows(messages: readonly ChatMessage[], now: Date = new Date()): ChatRow[] {
  const rows: ChatRow[] = [];
  const used = new Set<string>();
  let currentDay: string | undefined;
  for (const message of messages) {
    const day = localDayKey(new Date(message.sent_at));
    if (day !== currentDay) {
      currentDay = day;
      // Ids and times normally rise together; if a day comes back, its separator still gets its own key.
      const key = used.has(day) ? `day-${day}-${message.id}` : `day-${day}`;
      used.add(day);
      rows.push({
        type: 'day',
        key,
        day: dayKind(message.sent_at, now),
        iso: message.sent_at,
      });
    }
    rows.push({ type: 'message', key: `message-${message.id}`, message });
  }
  return rows;
}
