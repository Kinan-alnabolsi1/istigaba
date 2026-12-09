// S9 P0: what a failed chat send means for the citizen (plan §3.5, Q3). Pure function: the screen
// tests (P3) check what the user sees; these pin the rule for every status the contract lists.
import { ApiError } from '@istigaba/api-client';
import { z } from 'zod';
import { toChatSendError } from '../src/features/chat/errors';

const error = (
  status: number,
  code: string,
  extra: { retryAfterSeconds?: number; errors?: Record<string, string[]> } = {},
) =>
  new ApiError({ status, code, message: `raw server text ${code}`, request_id: 'req-1', ...extra });

describe('FR-025 chat send failures (plan §3.5)', () => {
  it('FR-025 D-18 409 report_closed closes the composer with the shared message', () => {
    expect(toChatSendError(error(409, 'report_closed'))).toEqual({
      kind: 'closed',
      message: { key: 'errors:report_closed' },
      retryAfterSeconds: undefined,
      fieldError: undefined,
    });
  });

  it('FR-025 another 409 code is final and keeps its own message', () => {
    expect(toChatSendError(error(409, 'invalid_state_transition'))).toMatchObject({
      kind: 'final',
      message: { key: 'errors:invalid_state_transition' },
    });
  });

  it('FR-025 NFR-011 429 keeps the Retry-After seconds and says how long to wait', () => {
    expect(toChatSendError(error(429, 'rate_limited', { retryAfterSeconds: 12 }))).toEqual({
      kind: 'rate_limited',
      message: { key: 'mobile:errors.rateLimitedRetry', params: { seconds: 12 } },
      retryAfterSeconds: 12,
      fieldError: undefined,
    });
  });

  it('FR-025 NFR-011 429 with Retry-After: 0 shows the plain message (no "0 seconds")', () => {
    const failure = toChatSendError(error(429, 'rate_limited', { retryAfterSeconds: 0 }));
    expect(failure.kind).toBe('rate_limited');
    expect(failure.message).toEqual({ key: 'errors:rate_limited' });
    expect(failure.retryAfterSeconds).toBe(0);
  });

  it('FR-025 NFR-011 429 without Retry-After guesses no wait', () => {
    expect(toChatSendError(error(429, 'rate_limited'))).toEqual({
      kind: 'rate_limited',
      message: { key: 'errors:rate_limited' },
      retryAfterSeconds: undefined,
      fieldError: undefined,
    });
  });

  it('FR-025 422 shows the server message for the message field when it sent one', () => {
    const failure = toChatSendError(
      error(422, 'validation_failed', { errors: { message: ['الرسالة طويلة جداً.'] } }),
    );
    expect(failure).toEqual({
      kind: 'validation',
      message: { key: 'errors:validation_failed' },
      retryAfterSeconds: undefined,
      fieldError: { text: 'الرسالة طويلة جداً.' },
    });
  });

  it('FR-025 422 without field details is a general validation message (S9-G5)', () => {
    expect(toChatSendError(error(422, 'validation_failed'))).toMatchObject({
      kind: 'validation',
      message: { key: 'errors:validation_failed' },
      fieldError: undefined,
    });
  });

  it('FR-025 a local schema failure is a validation failure without a request', () => {
    const local = z.object({ message: z.string().min(1, 'mobile:chat.required') }).safeParse({
      message: '',
    });
    expect(local.success).toBe(false);
    expect(toChatSendError(local.error)).toMatchObject({
      kind: 'validation',
      fieldError: { text: 'mobile:chat.required' },
    });
  });

  it('FR-025 404 is not found (the report is not the caller’s)', () => {
    expect(toChatSendError(error(404, 'not_found'))).toMatchObject({
      kind: 'not_found',
      message: { key: 'errors:not_found' },
    });
  });

  it('FR-025 NFR-007 403 is forbidden', () => {
    expect(toChatSendError(error(403, 'forbidden'))).toMatchObject({
      kind: 'forbidden',
      message: { key: 'errors:forbidden' },
    });
  });

  it('FR-025 Q3 no connection is an uncertain result: the message may have been stored', () => {
    expect(toChatSendError(error(0, 'network_error'))).toEqual({
      kind: 'uncertain',
      message: { key: 'errors:network_error' },
      retryAfterSeconds: undefined,
      fieldError: undefined,
    });
  });

  it.each([500, 502, 503])('FR-025 Q3 a %i server error is an uncertain result', (status) => {
    expect(toChatSendError(error(status, 'internal_error'))).toMatchObject({
      kind: 'uncertain',
      message: { key: 'errors:internal_error' },
    });
  });

  it('FR-025 Q3 an unexpected client-side failure is uncertain with the unknown message', () => {
    expect(toChatSendError(new Error('boom'))).toMatchObject({
      kind: 'uncertain',
      message: { key: 'errors:unknown_error' },
    });
  });

  it.each([
    [400, 'malformed_request', 'errors:malformed_request'],
    [401, 'unauthenticated', 'errors:unauthenticated'],
    [418, 'brand_new_code', 'errors:unknown_error'],
  ])('FR-025 %i %s is final', (status, code, key) => {
    expect(toChatSendError(error(status, code))).toMatchObject({ kind: 'final', message: { key } });
  });

  it('FR-025 never shows the server’s raw text', () => {
    for (const status of [400, 403, 404, 409, 422, 429, 500]) {
      const failure = toChatSendError(error(status, 'internal_error'));
      expect(JSON.stringify(failure)).not.toContain('raw server text');
    }
  });
});
