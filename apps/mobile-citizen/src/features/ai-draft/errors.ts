// What a failed AI draft call means for the flow (docs/plans/S8-mobile.md §13.2, §17). Pure: no React.
import { toApiError } from '@istigaba/api-client';
import { toFormErrors, type Message } from '@istigaba/mobile-auth';

/**
 * True only for 503 `ai_component_unavailable`: the speech-to-text or extraction component is down
 * and the citizen is offered the manual form (FR-014, NFR-020). Any other 503 or 5xx is a generic
 * failure. `ApiError` does not carry the contract's `fallback` field (S8-G6), so the status and code
 * decide.
 */
export function isAiUnavailable(error: unknown): boolean {
  if (error === undefined || error === null) return false;
  const { status, code } = toApiError(error);
  return status === 503 && code === 'ai_component_unavailable';
}

export interface AiDraftFailure {
  /** 503 `ai_component_unavailable`: the manual fallback applies (the hand-off itself is P5). */
  unavailable: boolean;
  /** The localized message to show. Never the request body or a guessed value. */
  message: Message;
}

/**
 * The message for a failed create call. Messages come from the shared mapping: `errors:<code>`,
 * `errors:network_error` for no connection or a client timeout (the client reports both as status 0),
 * the `Retry-After` wait for 429 (NFR-011). A 422 shows the server's own message for the request's
 * field (`input_text` or `audio`) when it sent one.
 */
export function describeAiDraftError(
  error: unknown,
  field: 'input_text' | 'audio',
): AiDraftFailure {
  const { fields, form } = toFormErrors(error, 'other');
  return {
    unavailable: isAiUnavailable(error),
    message: fields[field] ?? form ?? { key: 'errors:unknown_error' },
  };
}
