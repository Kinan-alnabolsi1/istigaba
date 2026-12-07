// Field action form (FR-033): SubmitFieldActionRequest.action_taken is required with minLength 1. The
// text is trimmed, so a blank entry is refused before sending. No client maximum: the contract has
// none (S7-G7 asks Track A for one).
import type { Translate } from '@istigaba/mobile-auth';
import { z } from 'zod';

export function createFieldActionSchema(t: Translate) {
  return z.object({
    action_taken: z.string().trim().min(1, t('mobile:missions.action.actionTakenRequired')),
  });
}

export type FieldActionFormInput = z.input<ReturnType<typeof createFieldActionSchema>>;
export type FieldActionFormOutput = z.output<ReturnType<typeof createFieldActionSchema>>;
