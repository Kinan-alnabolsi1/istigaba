import { API_ERROR_CODES, ApiError } from '@istigaba/api-client';
import { describe, expect, it } from 'vitest';
import { RoleNotAllowedError, toFormErrors } from '../src';
import { httpError, networkError } from './fakes';

const tooMany = (code: string, retryAfterSeconds?: number) =>
  new ApiError({
    status: 429,
    code,
    message: code,
    request_id: 'r',
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  });

describe('toFormErrors (official S1 codes, docs/plans/S1.md)', () => {
  it('FR-001 maps 422 validation errors onto form fields', () => {
    const error = new ApiError({
      status: 422,
      code: 'validation_failed',
      message: 'Invalid',
      request_id: 'r',
      errors: { email: ['Email is invalid.', 'second'], phone: ['Phone is invalid.'] },
    });

    const result = toFormErrors(error, 'register');

    expect(result.fields).toEqual({
      email: { text: 'Email is invalid.' },
      phone: { text: 'Phone is invalid.' },
    });
    expect(result.form).toEqual({ key: 'errors:validation_failed' });
  });

  it('FR-007 maps report upload 413 to the localized form message', () => {
    expect(toFormErrors(httpError(413, 'payload_too_large'), 'other')).toEqual({
      fields: {},
      form: { key: 'errors:payload_too_large' },
    });
  });

  it('FR-013 FR-014 maps any 413, also a proxy body without a contract code, to payload_too_large (S8-G2)', () => {
    const proxy = new ApiError({
      status: 413,
      code: 'unknown_error',
      message: 'HTTP 413',
      request_id: null,
    });
    expect(toFormErrors(proxy, 'other')).toEqual({
      fields: {},
      form: { key: 'errors:payload_too_large' },
    });
  });

  it('FR-013 puts 422 input_too_long on the input_text field, not the server text (S8)', () => {
    const error = new ApiError({
      status: 422,
      code: 'input_too_long',
      message: 'Too long',
      request_id: 'r',
      errors: { input_text: ['The text is too long.'] },
    });
    expect(toFormErrors(error, 'other')).toEqual({
      fields: { input_text: { key: 'errors:input_too_long' } },
      form: { key: 'errors:input_too_long' },
    });
  });

  it('FR-002 maps 401 invalid_credentials and 403 account_deactivated on login', () => {
    expect(toFormErrors(httpError(401, 'invalid_credentials'), 'login').form).toEqual({
      key: 'errors:invalid_credentials',
    });
    expect(toFormErrors(httpError(403, 'account_deactivated'), 'login').form).toEqual({
      key: 'errors:account_deactivated',
    });
  });

  it('FR-002 maps a login role rejection to its localized application restriction', () => {
    expect(toFormErrors(httpError(403, 'account_not_allowed_for_application'), 'login')).toEqual({
      fields: {},
      form: { key: 'errors:account_not_allowed_for_application' },
    });
  });

  it('FR-002 still reads an unknown login failure as invalid credentials', () => {
    expect(toFormErrors(httpError(401, 'something_new'), 'login').form).toEqual({
      key: 'errors:invalid_credentials',
    });
  });

  it('NFR-011 shows the lockout in minutes from Retry-After', () => {
    expect(toFormErrors(tooMany('account_locked', 840), 'login').form).toEqual({
      key: 'auth:lockedMinutes',
      params: { count: 14 },
    });
    expect(toFormErrors(tooMany('account_locked', 20), 'login').form).toEqual({
      key: 'auth:lockedMinutes',
      params: { count: 1 },
    });
    expect(toFormErrors(tooMany('account_locked'), 'login').form).toEqual({
      key: 'errors:account_locked',
    });
  });

  it('NFR-011 shows the rate-limit delay from Retry-After', () => {
    expect(toFormErrors(tooMany('rate_limited', 30), 'login').form).toEqual({
      key: 'mobile:errors.rateLimitedRetry',
      params: { seconds: 30 },
    });
    expect(toFormErrors(tooMany('rate_limited'), 'other').form).toEqual({
      key: 'errors:rate_limited',
    });
  });

  it('FR-002 maps a network failure to the offline message', () => {
    expect(toFormErrors(networkError(), 'login').form).toEqual({ key: 'errors:network_error' });
  });

  it('FR-004 maps the role gate error to wrong_app_role', () => {
    expect(toFormErrors(new RoleNotAllowedError('Dispatcher'), 'login').form).toEqual({
      key: 'errors:wrong_app_role',
    });
  });

  it('FR-001 puts 409 email_taken and phone_taken on their own field', () => {
    expect(toFormErrors(httpError(409, 'email_taken'), 'register')).toEqual({
      fields: { email: { key: 'errors:email_taken' } },
      form: { key: 'errors:email_taken' },
    });
    expect(toFormErrors(httpError(409, 'phone_taken'), 'profile')).toEqual({
      fields: { phone: { key: 'errors:phone_taken' } },
      form: { key: 'errors:phone_taken' },
    });
  });

  it('NFR-006 puts invalid_current_password on the current password field', () => {
    expect(toFormErrors(httpError(422, 'invalid_current_password'), 'password')).toEqual({
      fields: { current_password: { key: 'errors:invalid_current_password' } },
      form: { key: 'errors:invalid_current_password' },
    });
  });

  it('NFR-006 falls back to the generic message for unknown codes and non-API errors', () => {
    expect(toFormErrors(httpError(403, 'forbidden'), 'other').form).toEqual({
      key: 'errors:forbidden',
    });
    expect(toFormErrors(httpError(500, 'something_new'), 'other').form).toEqual({
      key: 'errors:unknown_error',
    });
    expect(toFormErrors(new Error('boom'), 'other').form).toEqual({
      key: 'errors:unknown_error',
    });
  });

  it('NFR-011 FR-004 shows the lockout from POST /me/password 429 account_locked', () => {
    expect(toFormErrors(tooMany('account_locked', 900), 'password')).toEqual({
      fields: {},
      form: { key: 'auth:lockedMinutes', params: { count: 15 } },
    });
    expect(toFormErrors(tooMany('rate_limited', 12), 'password').form).toEqual({
      key: 'mobile:errors.rateLimitedRetry',
      params: { seconds: 12 },
    });
  });

  it('NFR-006 maps every catalogued code to its own errors:<code> message', () => {
    for (const code of API_ERROR_CODES) {
      expect(toFormErrors(httpError(409, code), 'other').form).toEqual({ key: `errors:${code}` });
    }
  });
});
