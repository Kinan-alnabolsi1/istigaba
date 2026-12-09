// What a failed chat send means for the citizen (docs/plans/S9-mobile.md §3.5, Q3). Pure: no React.
// Messages are i18n keys from the shared `errors` namespace; the server's own text is shown only as
// the 422 message for the `message` field, as the other forms do.
//
// - closed: 409 `report_closed` (D-18). The composer is disabled; the chat stays readable.
// - rate_limited: 429. The wait comes only from `Retry-After` (NFR-011); without it (or 0), none is
//   guessed.
// - validation: 422, or the local schema refused the text before any request.
// - not_found / forbidden: 404 (not the caller's report) / 403.
// - uncertain: no connection (status 0) or 5xx. The message may have been stored, so the client
//   catches up with `after_id` before the citizen can send again (Q3; no Idempotency-Key, S9-G7).
// - final: 400, 401, other 4xx and any code newer than this client.
import { isApiErrorCode, toApiError } from '@istigaba/api-client';
import type { Message } from '@istigaba/mobile-auth';
import { ZodError } from 'zod';

export type ChatSendFailureKind =
  'closed' | 'rate_limited' | 'validation' | 'not_found' | 'forbidden' | 'uncertain' | 'final';

export interface ChatSendFailure {
  kind: ChatSendFailureKind;
  /** The localized message to show. */
  message: Message;
  /** 429 only: seconds from `Retry-After`, or undefined when the server sent none. */
  retryAfterSeconds: number | undefined;
  /** 422 or a local schema failure: the message for the text field, when there is one. */
  fieldError: Message | undefined;
}

const messageForCode = (code: string): Message => ({
  key: isApiErrorCode(code) ? `errors:${code}` : 'errors:unknown_error',
});

function failure(
  kind: ChatSendFailureKind,
  message: Message,
  extra: Partial<Pick<ChatSendFailure, 'retryAfterSeconds' | 'fieldError'>> = {},
): ChatSendFailure {
  return {
    kind,
    message,
    retryAfterSeconds: extra.retryAfterSeconds,
    fieldError: extra.fieldError,
  };
}

export function toChatSendError(error: unknown): ChatSendFailure {
  if (error instanceof ZodError) {
    const issue = error.issues[0]?.message;
    return failure(
      'validation',
      { key: 'errors:validation_failed' },
      {
        fieldError: issue ? { text: issue } : undefined,
      },
    );
  }

  const apiError = toApiError(error);
  const { status, code } = apiError;

  if (status === 0 || status >= 500) return failure('uncertain', messageForCode(code));
  if (status === 409 && code === 'report_closed') return failure('closed', messageForCode(code));
  if (status === 429) {
    const seconds = apiError.retryAfterSeconds;
    return failure(
      'rate_limited',
      // `Retry-After: 0` (the contract's example) names no wait either: "retry in 0 seconds" says
      // nothing, so the plain message is shown.
      seconds === undefined || seconds <= 0
        ? { key: 'errors:rate_limited' }
        : { key: 'mobile:errors.rateLimitedRetry', params: { seconds } },
      { retryAfterSeconds: seconds },
    );
  }
  if (status === 422) {
    const first = apiError.errors?.message?.[0];
    return failure(
      'validation',
      { key: 'errors:validation_failed' },
      {
        fieldError: first ? { text: first } : undefined,
      },
    );
  }
  if (status === 404) return failure('not_found', { key: 'errors:not_found' });
  if (status === 403) return failure('forbidden', { key: 'errors:forbidden' });
  return failure('final', messageForCode(code));
}
