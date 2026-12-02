// Maps thrown errors to localized form messages using the official S1 codes
// (docs/plans/S1.md "Contract notes for Track B"). Messages for codes live in the shared i18n
// `errors` namespace (Track A); mobile namespaces never duplicate them.
import { isApiError, type ApiError, type ApiErrorCode } from '@istigaba/api-client';
import { isKnownErrorCode } from '@istigaba/i18n';
import type { Message, RoleName } from './types';

/** Thrown when an account of another role signs in to an app (S1-mobile decision 2). */
export class RoleNotAllowedError extends Error {
  readonly code = 'wrong_app_role';
  constructor(readonly role: RoleName) {
    super(`Role "${role}" is not allowed in this app`);
    this.name = 'RoleNotAllowedError';
  }
}

/** Which form produced the error; login keeps a defensive fallback for unknown failures. */
export type FormOperation = 'login' | 'register' | 'profile' | 'password' | 'other';

export interface FormErrors {
  fields: Record<string, Message>;
  form: Message | null;
}

/** Codes that belong to one form field (409 duplicates, 422 wrong current password). */
const FIELD_CODES: Partial<Record<ApiErrorCode, string>> = {
  email_taken: 'email',
  phone_taken: 'phone',
  invalid_current_password: 'current_password',
};

function messageForCode(code: string): Message {
  return { key: isKnownErrorCode(code) ? `errors:${code}` : 'errors:unknown_error' };
}

function tooManyRequests(error: ApiError): Message {
  const seconds = error.retryAfterSeconds;
  if (error.code === 'account_locked') {
    // Lockout (5 failures / 15 min): the shared plural string counts minutes.
    return seconds === undefined
      ? { key: 'errors:account_locked' }
      : { key: 'auth:lockedMinutes', params: { count: Math.max(1, Math.ceil(seconds / 60)) } };
  }
  return seconds === undefined
    ? { key: 'errors:rate_limited' }
    : { key: 'mobile:errors.rateLimitedRetry', params: { seconds } };
}

export function toFormErrors(error: unknown, operation: FormOperation): FormErrors {
  if (error instanceof RoleNotAllowedError) {
    return { fields: {}, form: { key: 'errors:wrong_app_role' } };
  }
  if (!isApiError(error)) return { fields: {}, form: { key: 'errors:unknown_error' } };
  if (error.status === 0) return { fields: {}, form: messageForCode(error.code) };
  if (error.status === 429) return { fields: {}, form: tooManyRequests(error) };

  const fields: Record<string, Message> = {};
  for (const [field, messages] of Object.entries(error.errors ?? {})) {
    const first = messages[0];
    if (first) fields[field] = { text: first };
  }

  const fieldForCode = FIELD_CODES[error.code as ApiErrorCode];
  if (fieldForCode) {
    const message = messageForCode(error.code);
    return { fields: { ...fields, [fieldForCode]: message }, form: message };
  }

  // Official login codes: 401 invalid_credentials, 403 account_deactivated. Anything else that
  // is not a field validation error still reads as a failed sign-in.
  if (operation === 'login' && Object.keys(fields).length === 0 && !isKnownErrorCode(error.code)) {
    return { fields, form: { key: 'errors:invalid_credentials' } };
  }
  return { fields, form: messageForCode(error.code) };
}
