// What a failed POST /me/reports/sos means for the user (docs/plans/S5-mobile.md §D, Q6).
// Pure: no React. Messages are i18n keys only; the server's own text is never shown.
//
// - offline: status 0 `network_error`. api-client gives the same status for no connection and for a
//   timeout, so both read "No connection" and can be tried again. Never queued (root CLAUDE.md §4).
// - failed: 5xx, or an unexpected client-side failure. Can be tried again.
// - rateLimited: 429. The wait comes only from `Retry-After` (NFR-011); without it, no wait is guessed.
// - final: 401, 403, 422 (incl. `anonymous_sos_not_allowed`) and any other code. No "Try again".
import { isApiErrorCode, toApiError } from '@istigaba/api-client';

export type SosFailureKind = 'offline' | 'failed' | 'rateLimited' | 'final';

export interface SosFailure {
  kind: SosFailureKind;
  /** "Try again" resends the same attempt (same Idempotency-Key and body, Q6). */
  retryable: boolean;
  /** 429 only: seconds from `Retry-After`, or undefined when the server sent none. */
  retryAfterSeconds: number | undefined;
  /** The message to show (for a 429 with a wait the screen shows the remaining seconds instead). */
  message: { key: string };
}

export function classifySosError(error: unknown): SosFailure {
  const apiError = toApiError(error);
  const { status, code } = apiError;

  if (status === 0) {
    return code === 'network_error'
      ? failure('offline', true, 'mobile:sos.errors.offline')
      : failure('failed', true, 'mobile:sos.errors.failed');
  }
  if (status === 429) {
    return {
      ...failure('rateLimited', true, 'errors:rate_limited'),
      retryAfterSeconds: apiError.retryAfterSeconds,
    };
  }
  if (status >= 500) return failure('failed', true, 'mobile:sos.errors.failed');
  return failure('final', false, isApiErrorCode(code) ? `errors:${code}` : 'errors:unknown_error');
}

function failure(kind: SosFailureKind, retryable: boolean, key: string): SosFailure {
  return { kind, retryable, retryAfterSeconds: undefined, message: { key } };
}
