// The chat message rule (SendChatMessageRequest: minLength 1, maxLength 4000, D-27 "proposal").
// Plan Q4: a message of spaces only is refused and the text is sent trimmed at both ends.
// Plan Q5: length counts Unicode code points (`Array.from`), so an emoji is one character, until
// Track A answers S9-G5 (the server's counting unit).
import type { Translate } from '@istigaba/mobile-auth';
import { z } from 'zod';

export const CHAT_MESSAGE_MAX_LENGTH = 4000;
/** Q5: the composer shows a character counter only past this length. */
export const CHAT_COUNTER_THRESHOLD = 3800;

export const chatMessageLength = (text: string): number => Array.from(text).length;

export function createChatMessageSchema(translate: Translate) {
  return z.object({
    message: z
      .string()
      .trim()
      .min(1, translate('validation:required'))
      .refine((text) => chatMessageLength(text) <= CHAT_MESSAGE_MAX_LENGTH, {
        message: translate('validation:tooLong'),
      }),
  });
}

export type ChatMessageInput = z.input<ReturnType<typeof createChatMessageSchema>>;
export type ChatMessageValues = z.output<ReturnType<typeof createChatMessageSchema>>;
