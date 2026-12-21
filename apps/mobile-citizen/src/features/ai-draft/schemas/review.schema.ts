// Draft review form (FR-015, FR-016, FR-009; S8 plan §12, owner decisions Q8, Q9). Pure: no React.
// - A null extracted field stays empty in the form (shown as "Not determined"), never a guessed value.
// - `changedFields` builds the PATCH body (`UpdateAiDraftRequest`) from the fields that really
//   changed against the draft, so an untouched null stays null on the server and nothing is sent
//   when nothing changed (the contract needs at least one property, `minProperties: 1`).
import type { Schema } from '@istigaba/api-types';
import { AI_DRAFT_DESCRIPTION_MAX_LENGTH, AI_DRAFT_LOCATION_MAX_LENGTH } from '@istigaba/config';
import type { Translate } from '@istigaba/mobile-auth';
import { z } from 'zod';
import type { AiDraft, UpdateAiDraftRequest } from '../api/aiDrafts.api';

export type SeverityLevel = Schema<'SeverityLevel'>;
export const SEVERITY_LEVELS: readonly SeverityLevel[] = ['low', 'medium', 'high', 'critical'];

/**
 * Length in Unicode code points, the unit of the contract's `maxLength` (a non-BMP character such as
 * an emoji counts once). The limits come from `@istigaba/config` (`UpdateAiDraftRequest`: description
 * 4000, location 255). An overlong field is marked before sending; the text is never cut.
 */
export function codePointLength(value: string): number {
  return Array.from(value).length;
}

/** The type shown in the select: the draft's own `ReportTypeRef` or a manual report type. */
export interface ReviewType {
  id: number;
  name: string;
  category: string;
}

export function createReviewSchema(translate: Translate) {
  return z.object({
    // Q8: a type is required to confirm (the server answers 422 `report_type_required` otherwise).
    type: z
      .object({ id: z.number().int(), name: z.string(), category: z.string() })
      .nullable()
      .refine((value) => value !== null, { message: translate('errors:report_type_required') }),
    // Q8: a null severity may be confirmed; a chosen level can be changed, not removed.
    severity: z.enum(['low', 'medium', 'high', 'critical']).nullable(),
    location_text: z
      .string()
      .refine((value) => codePointLength(value.trim()) <= AI_DRAFT_LOCATION_MAX_LENGTH, {
        message: translate('validation:tooLong'),
      }),
    // Checked also when unchanged: confirm answers 422 for a stored description over the limit.
    description: z
      .string()
      .refine((value) => codePointLength(value.trim()) <= AI_DRAFT_DESCRIPTION_MAX_LENGTH, {
        message: translate('validation:tooLong'),
      }),
    is_anonymous: z.boolean(),
  });
}

export type ReviewFormInput = z.input<ReturnType<typeof createReviewSchema>>;
export type ReviewFormValues = z.output<ReturnType<typeof createReviewSchema>>;
export type ReviewFormField = keyof ReviewFormInput;

/** The form prefilled from the draft. A null text field is an empty input (shown "Not determined"). */
export function draftToForm(draft: AiDraft): ReviewFormInput {
  const type = draft.extracted_type ?? null;
  return {
    type: type ? { id: type.id, name: type.name, category: type.category } : null,
    severity: draft.extracted_severity ?? null,
    location_text: draft.extracted_location_text ?? '',
    description: draft.extracted_description ?? '',
    is_anonymous: draft.is_anonymous,
  };
}

/**
 * True when the edited text differs from the draft's value. Spaces at the ends do not count, and an
 * empty input over a null value is no change (null keeps its meaning: nothing was extracted).
 */
function textChanged(value: string, original: string | null | undefined): boolean {
  return value.trim() !== (original ?? '').trim();
}

/** The PATCH body: only the fields that differ from the draft (Q9). Empty when nothing changed. */
export function changedFields(draft: AiDraft, values: ReviewFormInput): UpdateAiDraftRequest {
  const changes: UpdateAiDraftRequest = {};
  if (values.type && values.type.id !== draft.extracted_type?.id) {
    changes.extracted_type_id = values.type.id;
  }
  if (values.severity && values.severity !== draft.extracted_severity) {
    changes.extracted_severity = values.severity;
  }
  if (textChanged(values.location_text, draft.extracted_location_text)) {
    changes.extracted_location_text = values.location_text.trim();
  }
  if (textChanged(values.description, draft.extracted_description)) {
    changes.extracted_description = values.description.trim();
  }
  if (values.is_anonymous !== draft.is_anonymous) changes.is_anonymous = values.is_anonymous;
  return changes;
}

/** Server field (422 `errors` key) → form field. Anything else is shown above the button. */
export const SERVER_FIELD: Record<string, ReviewFormField> = {
  extracted_type_id: 'type',
  extracted_severity: 'severity',
  extracted_location_text: 'location_text',
  extracted_description: 'description',
  is_anonymous: 'is_anonymous',
};

/** Draft states the citizen may still edit, confirm or discard (STATE_TRANSITIONS.md §3). */
export function isEditable(draft: AiDraft): boolean {
  return draft.status === 'pending_review' || draft.status === 'edited';
}

/** `draftId` is a uuid in the contract; anything else is never sent to the server. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isDraftId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
