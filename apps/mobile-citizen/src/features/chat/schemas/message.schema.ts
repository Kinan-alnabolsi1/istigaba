// The chat message rule (SendChatMessageRequest: minLength 1, maxLength 4000, D-27 "proposal").
// Plan Q4: a message of spaces only is refused and the text is sent trimmed at both ends.
// Plan Q5, S9-G5: length counts Unicode code points (`Array.from`), as the server does, so an emoji is
// one character. The server also refuses a NUL character.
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
      })
      .refine((text) => !text.includes('\u0000'), {
        message: translate('errors:validation_failed'),
      }),
  });
}

export type ChatMessageInput = z.input<ReturnType<typeof createChatMessageSchema>>;
export type ChatMessageValues = z.output<ReturnType<typeof createChatMessageSchema>>;
