// S9 P0: the chat message rule (SendChatMessageRequest: 1..4000; plan Q4 trim, Q5 code points).
import {
  CHAT_COUNTER_THRESHOLD,
  CHAT_MESSAGE_MAX_LENGTH,
  chatMessageLength,
  createChatMessageSchema,
} from '../src/features/chat/schemas/message.schema';

const translate = (key: string) => key;
const schema = createChatMessageSchema(translate);

describe('FR-025 chat message schema', () => {
  it('FR-025 accepts one character and exactly 4000', () => {
    expect(schema.safeParse({ message: 'a' }).success).toBe(true);
    expect(schema.safeParse({ message: 'ب'.repeat(CHAT_MESSAGE_MAX_LENGTH) }).success).toBe(true);
  });

  it('FR-025 rejects an empty message and one of spaces only (Q4)', () => {
    for (const message of ['', '   ', '\n\t ']) {
      const result = schema.safeParse({ message });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe('validation:required');
    }
  });

  it('FR-025 S9-G5 rejects a NUL character, which the server refuses', () => {
    const result = schema.safeParse({ message: 'a\u0000b' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('errors:validation_failed');
  });

  it('FR-025 rejects 4001 characters', () => {
    const result = schema.safeParse({ message: 'ب'.repeat(CHAT_MESSAGE_MAX_LENGTH + 1) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('validation:tooLong');
  });

  it('FR-025 Q4 sends the text trimmed at both ends', () => {
    expect(schema.parse({ message: '  مرحباً  \n' })).toEqual({ message: 'مرحباً' });
  });

  it('FR-025 Q4 the limit applies to the trimmed text', () => {
    const padded = `  ${'ب'.repeat(CHAT_MESSAGE_MAX_LENGTH)}  `;
    expect(schema.safeParse({ message: padded }).success).toBe(true);
  });

  it('FR-025 Q5 counts code points, so an emoji is one character (S9-G5)', () => {
    expect(chatMessageLength('😀')).toBe(1);
    expect('😀'.length).toBe(2);
    expect(schema.safeParse({ message: '😀'.repeat(CHAT_MESSAGE_MAX_LENGTH) }).success).toBe(true);
    expect(schema.safeParse({ message: '😀'.repeat(CHAT_MESSAGE_MAX_LENGTH + 1) }).success).toBe(
      false,
    );
  });

  it('FR-025 Q5 the counter appears after 3800 characters', () => {
    expect(CHAT_COUNTER_THRESHOLD).toBe(3800);
    expect(CHAT_COUNTER_THRESHOLD).toBeLessThan(CHAT_MESSAGE_MAX_LENGTH);
  });
});
