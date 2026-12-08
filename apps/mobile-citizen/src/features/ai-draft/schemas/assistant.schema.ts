// The assistant composer's only rule (S8 plan §10): the trimmed description must not be empty. The
// contract sets `input_text` minLength 1 and no maximum, so no length cap is invented here.
import { z } from 'zod';

export const assistantMessageSchema = z.string().trim().min(1);

/** The text to send, trimmed, or null when there is nothing to send. */
export function sendableDescription(text: string): string | null {
  const result = assistantMessageSchema.safeParse(text);
  return result.success ? result.data : null;
}
