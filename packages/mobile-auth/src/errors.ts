// Maps thrown errors to localized form messages. Codes come from the shared catalog
// (@istigaba/api-client API_ERROR_CODES; docs/api/CONTRACT_NOTES_TRACK_B.md). Messages for codes live in
// the shared i18n `errors` namespace (Track A); mobile namespaces never duplicate them.
import { isApiError, isApiErrorCode, type ApiError, type ApiErrorCode } from '@istigaba/api-client';
import type { Message, RoleName } from './types';

/** Thrown when an account of another role signs in to an app (S1-mobile decision 2). */
export class RoleNotAllowedError extends Error {
  readonly code = 'wrong_app_role';
  constructor(
    readonly role?: RoleName,
    options?: ErrorOptions,
  ) {
    super(
      role === undefined
        ? 'Account cannot use this app'
        : `Role "${role}" is not allowed in this app`,
      options,
    );
    this.name = 'RoleNotAllowedError';
  }
}

/** Which form produced the error; login keeps a defensive fallback for unknown failures. */
export type FormOperation = 'login' | 'register' | 'profile' | 'password' | 'other';

export interface FormErrors {
  fields: Record<string, Message>;
  form: Message | null;
}

type FormField = 'email' | 'phone' | 'current_password' | 'input_text';

/**
 * The form field each catalogued code belongs to (409 duplicates, 422 wrong current password, 422 AI text
 * too long), or null
 * for a form-level message. Exhaustive on purpose: a code added to the catalog fails `tsc` here until it
 * is classified.
 */
const FIELD_FOR_CODE = {
  malformed_request: null,
  unauthenticated: null,
  forbidden: null,
  not_found: null,
  invalid_state_transition: null,
  payload_too_large: null,
  validation_failed: null,
  rate_limited: null,
  internal_error: null,
  ai_component_unavailable: null,
  invalid_credentials: null,
  account_locked: null,
  account_deactivated: null,
  account_not_allowed_for_application: null,
  email_taken: 'email',
  phone_taken: 'phone',
  invalid_current_password: 'current_password',
  location_consent_required: null,
  anonymous_sos_not_allowed: null,
  sos_type_not_allowed: null,
  report_type_required: null,
  // S8: returned only by createAiDraftFromText (422, `errors.input_text`); shown in the composer.
  input_too_long: 'input_text',
  report_closed: null,
  report_not_anonymous: null,
  protected_report_type: null,
  active_assignment_exists: null,
  cannot_modify_self: null,
  report_type_taken: null,
  same_unit: null,
  concurrent_assignment: null,
  assignment_not_active: null,
  report_already_closed: null,
  network_error: null,
  unknown_error: null,
} as const satisfies Record<ApiErrorCode, FormField | null>;

/** `errors:<code>` for a catalogued code, `errors:unknown_error` for anything newer than this client. */
function messageForCode(code: string): Message {
  return { key: isApiErrorCode(code) ? `errors:${code}` : 'errors:unknown_error' };
}

function tooManyRequests(error: ApiError): Message {
  const seconds = error.retryAfterSeconds;
  if (error.code === 'account_locked') {
    // Lockout (5 failures / 15 min), from login or wrong current passwords: the plural string counts minutes.
    return seconds === undefined
      ? { key: 'errors:account_locked' }
      : { key: 'auth:lockedMinutes', params: { count: Math.max(1, Math.ceil(seconds / 60)) } };
  }
  // rate_limited, and any other 429: the request budget is spent.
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
  // Any 413 is "too large", also a proxy 413 whose body is not a contract error (S8-G2).
  if (error.status === 413) return { fields: {}, form: { key: 'errors:payload_too_large' } };

  const fields: Record<string, Message> = {};
  for (const [field, messages] of Object.entries(error.errors ?? {})) {
    const first = messages[0];
    if (first) fields[field] = { text: first };
  }

  const fieldForCode = isApiErrorCode(error.code) ? FIELD_FOR_CODE[error.code] : null;
  if (fieldForCode) {
    const message = messageForCode(error.code);
    return { fields: { ...fields, [fieldForCode]: message }, form: message };
  }

  // An unknown login error without field details still reads as a failed sign-in.
  if (operation === 'login' && Object.keys(fields).length === 0 && !isApiErrorCode(error.code)) {
    return { fields, form: { key: 'errors:invalid_credentials' } };
  }
  return { fields, form: messageForCode(error.code) };
}
