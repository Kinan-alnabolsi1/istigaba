// S5 P3 (T6): how a failed POST /me/reports/sos is classified (plan §D, Q6). Pure function: the
// screen tests check what the user sees; these pin the rule for every status the contract lists.
import { ApiError, toApiError } from '@istigaba/api-client';
import { classifySosError } from '../src/features/sos/errors';

const error = (status: number, code: string, extra: { retryAfterSeconds?: number } = {}) =>
  new ApiError({ status, code, message: `raw server text ${code}`, request_id: 'req-1', ...extra });

describe('FR-006 SOS send failures (plan §D)', () => {
  it('FR-006 no connection (status 0, network_error) is offline and can be tried again', () => {
    expect(classifySosError(error(0, 'network_error'))).toEqual({
      kind: 'offline',
      retryable: true,
      retryAfterSeconds: undefined,
      message: { key: 'mobile:sos.errors.offline' },
    });
  });

  it('FR-006 a timeout reaches the app as the same status 0 network_error and is retryable', () => {
    // api-client normalizes an Axios timeout (ECONNABORTED, no response) to status 0 network_error.
    // Shaped like the AxiosError Axios throws on a timeout (axios.isAxiosError checks the flag).
    const axiosTimeout = {
      isAxiosError: true,
      code: 'ECONNABORTED',
      message: 'timeout of 30000ms exceeded',
      response: undefined,
    };
    const timeout = toApiError(axiosTimeout);
    expect(timeout.status).toBe(0);
    expect(classifySosError(timeout)).toMatchObject({ kind: 'offline', retryable: true });
  });

  it.each([500, 502, 503, 504])('FR-006 a %i server error can be tried again', (status) => {
    expect(classifySosError(error(status, 'internal_error'))).toEqual({
      kind: 'failed',
      retryable: true,
      retryAfterSeconds: undefined,
      message: { key: 'mobile:sos.errors.failed' },
    });
  });

  it('FR-006 an unexpected client-side failure (status 0, not network_error) can be tried again', () => {
    expect(classifySosError(new Error('boom'))).toMatchObject({ kind: 'failed', retryable: true });
  });

  it('FR-006 NFR-011 429 keeps the Retry-After seconds from the response', () => {
    expect(classifySosError(error(429, 'rate_limited', { retryAfterSeconds: 42 }))).toEqual({
      kind: 'rateLimited',
      retryable: true,
      retryAfterSeconds: 42,
      message: { key: 'errors:rate_limited' },
    });
  });

  it('FR-006 NFR-011 429 without Retry-After guesses no wait', () => {
    expect(classifySosError(error(429, 'rate_limited'))).toMatchObject({
      kind: 'rateLimited',
      retryable: true,
      retryAfterSeconds: undefined,
    });
  });

  it('FR-006 FR-009 422 anonymous_sos_not_allowed is final with its localized message', () => {
    expect(classifySosError(error(422, 'anonymous_sos_not_allowed'))).toEqual({
      kind: 'final',
      retryable: false,
      retryAfterSeconds: undefined,
      message: { key: 'errors:anonymous_sos_not_allowed' },
    });
  });

  it.each([
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [422, 'validation_failed'],
    [400, 'malformed_request'],
  ])('FR-006 %i %s is final with the localized errors:<code> message', (status, code) => {
    expect(classifySosError(error(status, code))).toEqual({
      kind: 'final',
      retryable: false,
      retryAfterSeconds: undefined,
      message: { key: `errors:${code}` },
    });
  });

  it('FR-006 a code this client does not know never shows the raw server text', () => {
    const result = classifySosError(error(422, 'some_new_code'));
    expect(result).toMatchObject({ kind: 'final', message: { key: 'errors:unknown_error' } });
    expect(JSON.stringify(result)).not.toContain('raw server text');
  });
});
