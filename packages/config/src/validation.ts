// Field rules shared by every client, transcribed from docs/api/openapi.yaml (the contract wins; change it
// first, then this file). test/validation.test.ts fails when the two disagree.
// Platform-agnostic constants only: each app builds its own schemas (Zod etc.) from these values.

/**
 * E.164 international phone, as in every writable `phone` (RegisterRequest, UpdateProfileRequest,
 * CreateUserRequest, UpdateUserRequest). Approved in S1 (Q6). Example: +963933123456.
 */
export const PHONE_E164_PATTERN = /^\+[1-9][0-9]{7,14}$/;
/** `maxLength` of every writable `phone`. */
export const PHONE_MAX_LENGTH = 30;
/** `minLength` of `password` / `new_password` (D-06). Length only: no character-class rules. */
export const PASSWORD_MIN_LENGTH = 8;
/**
 * `maxLength` of RegisterRequest.password, CreateUserRequest.password and ChangePasswordRequest.new_password
 * (S2 Q18, bounds the hashing cost). LoginRequest.password has no maximum: clients must not block sign-in on
 * length; the server answers 401 `invalid_credentials` for a longer password.
 */
export const PASSWORD_MAX_LENGTH = 128;
/** `maxLength` of every writable `full_name` (RegisterRequest also requires at least 1 character). */
export const FULL_NAME_MAX_LENGTH = 150;
/** `maxLength` of every writable `email` that declares one. */
export const EMAIL_MAX_LENGTH = 255;
/** UpdateAiDraftRequest limits in Unicode code points. Do not truncate the source or the proposal. */
export const AI_DRAFT_DESCRIPTION_MAX_LENGTH = 4000;
export const AI_DRAFT_LOCATION_MAX_LENGTH = 255;

/** True when `value` is an E.164 phone the contract accepts. Does not trim. */
export function isE164Phone(value: string): boolean {
  return value.length <= PHONE_MAX_LENGTH && PHONE_E164_PATTERN.test(value);
}
