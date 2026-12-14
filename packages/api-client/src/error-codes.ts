// Catalog of every API error code. `openapi.yaml` types `Error.code` as a free string and documents the
// codes in examples and descriptions, so the generated types cannot carry them. This file is the typed
// list instead; scripts/error-codes/lib.test.mjs fails `pnpm test` (and CI) when the docs and this list
// drift apart in either direction. No imports: also loaded by that Node test.

/** Codes documented in docs/api/openapi.yaml (response examples and operation descriptions). */
export const CONTRACT_ERROR_CODES = [
  'malformed_request',
  'unauthenticated',
  'forbidden',
  'not_found',
  'invalid_state_transition',
  'payload_too_large',
  'validation_failed',
  'rate_limited',
  'internal_error',
  'ai_component_unavailable',
  'invalid_credentials',
  'account_locked',
  'account_deactivated',
  'account_not_allowed_for_application',
  'email_taken',
  'phone_taken',
  'invalid_current_password',
  'location_consent_required',
  'anonymous_sos_not_allowed',
  'sos_type_not_allowed',
  'report_type_required',
  'input_too_long',
  'report_closed',
  'report_already_closed',
  'report_not_anonymous',
  'protected_report_type',
  'active_assignment_exists',
  'same_unit',
  'concurrent_assignment',
  'assignment_not_active',
  'cannot_modify_self',
  'report_type_taken',
] as const;

/**
 * 409 codes documented only in docs/api/STATE_TRANSITIONS.md (§1.3, §2.1). Empty since S7: the assignment codes
 * are now in the operation descriptions of openapi.yaml. Kept as an export so imports stay valid.
 */
export const STATE_TRANSITION_ERROR_CODES = [] as const;

/** Produced by the client itself (no response, or a body that is not a contract error). */
export const CLIENT_ERROR_CODES = ['network_error', 'unknown_error'] as const;

/** Every code an `ApiError` can carry when the server follows the contract. */
export const API_ERROR_CODES = [
  ...CONTRACT_ERROR_CODES,
  ...STATE_TRANSITION_ERROR_CODES,
  ...CLIENT_ERROR_CODES,
] as const;

/**
 * Union of all catalogued codes. Use it for exhaustive mappings, e.g.
 * `const actions = { ... } satisfies Record<ApiErrorCode, Action>`: adding a code to the catalog then
 * fails `tsc` until every mapping handles it.
 */
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

const KNOWN: ReadonlySet<string> = new Set(API_ERROR_CODES);

/** Narrows `ApiError.code` (a plain string, since servers may send codes newer than this client). */
export function isApiErrorCode(code: unknown): code is ApiErrorCode {
  return typeof code === 'string' && KNOWN.has(code);
}
