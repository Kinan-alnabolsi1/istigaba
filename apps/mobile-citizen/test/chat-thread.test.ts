// S9 P1: pure thread helpers (plan §7 P1). Messages are merged by `id` without duplicates and kept in
// ascending `id` order whatever order they arrive in.
import { forReport, lastPageFor, maxId, mergeMessages } from '../src/features/chat/thread';
import { CHAT_REPORT_ID, chatMessage } from './chat-fixtures';

const ids = (messages: { id: number }[]) => messages.map((m) => m.id);

describe('FR-025 mergeMessages', () => {
  it('FR-025 a batch that repeats a known message adds only the new one (101, 102 + 102, 103)', () => {
    const merged = mergeMessages(
      [chatMessage(101), chatMessage(102)],
      [chatMessage(102), chatMessage(103)],
    );
    expect(ids(merged)).toEqual([101, 102, 103]);
  });

  it('FR-025 keeps ascending id order whatever the arrival order', () => {
    const merged = mergeMessages([chatMessage(105), chatMessage(101)], [chatMessage(103)]);
    expect(ids(merged)).toEqual([101, 103, 105]);
  });

  it('FR-025 older messages merged later go before the newer ones', () => {
    const merged = mergeMessages([chatMessage(201), chatMessage(202)], [chatMessage(1)]);
    expect(ids(merged)).toEqual([1, 201, 202]);
  });

  it('FR-025 duplicates inside one batch appear once', () => {
    expect(ids(mergeMessages([], [chatMessage(7), chatMessage(7), chatMessage(6)]))).toEqual([
      6, 7,
    ]);
  });

  it('FR-025 the server copy of a known id replaces the cached one', () => {
    const merged = mergeMessages(
      [chatMessage(101, { message: 'قديم' })],
      [chatMessage(101, { message: 'جديد' })],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.message).toBe('جديد');
  });

  it('FR-025 returns the same array when nothing new arrives (no needless re-render)', () => {
    const existing = [chatMessage(101), chatMessage(102)];
    expect(mergeMessages(existing, [])).toBe(existing);
  });

  it('FR-025 an empty chat stays empty', () => {
    expect(mergeMessages([], [])).toEqual([]);
  });
});

describe('FR-025 thread helpers', () => {
  it('FR-025 maxId is the greatest id, or undefined for an empty chat', () => {
    expect(maxId([chatMessage(3), chatMessage(9), chatMessage(4)])).toBe(9);
    expect(maxId([])).toBeUndefined();
  });

  it.each([
    [0, 100, 1],
    [1, 100, 1],
    [100, 100, 1],
    [101, 100, 2],
    [250, 100, 3],
  ])('FR-025 lastPageFor(total %i, per page %i) is page %i', (total, perPage, page) => {
    expect(lastPageFor(total, perPage)).toBe(page);
  });

  it('FR-025 forReport drops a message of another report (defensive, plan §7 P1.6)', () => {
    const other = chatMessage(2, { report_id: '00000000-0000-4000-8000-000000000000' });
    expect(ids(forReport([chatMessage(1), other, chatMessage(3)], CHAT_REPORT_ID))).toEqual([1, 3]);
  });
});
