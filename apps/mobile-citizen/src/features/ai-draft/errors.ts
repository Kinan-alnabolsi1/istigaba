// What a failed AI draft call means for the flow (docs/plans/S8-mobile.md §13.2, §17). Pure: no React.
import { toApiError } from '@istigaba/api-client';
import { toFormErrors, type Message } from '@istigaba/mobile-auth';

/**
 * True only for 503 `ai_component_unavailable`: the speech-to-text or extraction component is down
 * and the citizen is offered the manual form (FR-014, NFR-020). Any other 503 or 5xx is a generic
 * failure. The status and code decide.
 */
export function isAiUnavailable(error: unknown): boolean {
  if (error === undefined || error === null) return false;
  const { status, code } = toApiError(error);
  return status === 503 && code === 'ai_component_unavailable';
}

export interface AiDraftFailure {
  /** 503 `ai_component_unavailable`: the manual fallback applies (hand-off to the form, P5). */
  unavailable: boolean;
  /** 429: the wait is shown with a "Write a manual report" link the citizen may press (Q14). */
  rateLimited: boolean;
  /**
   * 422 `input_too_long` (text create only): the full text stays in the composer and the manual report
   * is offered with the same link (Contract Notes §S8). The text is never cut.
   */
  tooLong: boolean;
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
    rateLimited: error !== null && error !== undefined && toApiError(error).status === 429,
    tooLong: error !== null && error !== undefined && toApiError(error).code === 'input_too_long',
    message: fields[field] ?? form ?? { key: 'errors:unknown_error' },
  };
}

/**
 * The manual report form after the assistant failed (S8 plan §13.2, Q12, Q13). `fallback: 'ai'`
 * shows the "assistant unavailable" banner; `description` carries the citizen's text (never a draft
 * value, never a recording). Only plain text crosses: no draft id, no identity.
 */
export function manualFallbackHref(description: string | null) {
  const text = description?.trim();
  return {
    pathname: '/reports/new' as const,
    params: text ? { fallback: 'ai', description: text } : { fallback: 'ai' },
  };
}

/** Q14: the manual form opened by the citizen from the 429 message (no banner: the assistant works). */
export function manualLinkHref(description: string | null) {
  const text = description?.trim();
  return text
    ? { pathname: '/reports/new' as const, params: { description: text } }
    : '/reports/new';
}
