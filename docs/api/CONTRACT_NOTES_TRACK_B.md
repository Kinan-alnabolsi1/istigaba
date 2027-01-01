# Contract Notes for Track B

**31 December · S7 / FR-033.** The shared realtime client adds `field_action.created` on private operations only. Web Ops reloads the matching report's field actions after a successful field submission. No mobile subscription, REST schema change or new notification. The Field app keeps its current submission flow.

Living handoff from Track A (API, contract, shared packages) to Track B (mobile apps). Track A appends one
**"&lt;slice&gt; — Contract Notes for Track B"** section per slice, in the same commit series that ships the slice,
and updates the status columns when a later commit changes them. Track B's `/sync-track-a` command reads this
file after every pull (see `docs/engineering/TRACK_SYNC.md`).

`openapi.yaml` stays the contract. This file only says what is **implemented** and what mobile has to know.
If the two disagree, the contract wins. Report the gap to Track A and do not code around it.

## Current Track B actions

After pulling S10, see [the alert integration and dispatcher test fix](#s10--contract-notes-for-track-b).

Read [S9](#s9--contract-notes-for-track-b) after pulling. Run `/sync-track-a` for shared changes, then finish P4-RT and the real two-client checks in [S9-mobile](../plans/S9-mobile.md). The earlier S8 field mapping is already on main. Keep joint S8 acceptance separate.

## Earlier S8 checklist (2026-12-21)

One list for everything Track B still has to do or check. Details are in the section named on each line.

1. **Pull:** `git pull --rebase origin main`.
2. **Sync:** run `/sync-track-a` (reads this file and the changed shared packages).
3. **Migrate (only if you run the API locally):** `cd apps/api && php artisan migrate`. It applies `2026_12_14_000001_add_s8_columns_to_ai_extractions` (additive only). The API test suite migrates its own test database. Mobile apps running against Prism need nothing (§S8, "Database migration").
4. **Required — `input_too_long`:** in `packages/mobile-auth/src/errors.ts`, replace the placeholder `input_too_long: null` with a mapping to the `input_text` field, and show the message `errors:input_too_long` in the AI text composer, keeping the full text there; never truncate it. Returned only by `createAiDraftFromText` (422, `errors.input_text`) (§S8).
5. **Check only — S2 error codes:** `cannot_modify_self` and `report_type_taken` must be in `FIELD_FOR_CODE` (`null` is fine; admin-only codes, no screen needed). Already present on `main` (§S2 A0).
6. **Check only — S2 password maximum:** `.max(PASSWORD_MAX_LENGTH)` (128) with `validation:passwordMax` on register and change password, and **no** maximum on login. Already present in `packages/mobile-auth/src/schemas.ts` on `main` (§S2 A0).
7. **Re-run the Prism tests** for AI drafts: `pnpm mock:api`, then `PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen test ai-drafts.prism` and `ai-flow.prism` (§S8).
8. **S7** — consult the latest Track B S7 close-out on the synced branch. The original TB-S7 checklist below is historical.
9. **Optional:** use `ApiError.fallback` instead of the status/code check in `features/ai-draft/errors.ts` (§S8).
10. **S8 client changes and acceptance** — use the [S8 checklist](#s8-mobile-integration-checklist) below and the [local demonstration](../ai-service/s8-expo-demo.md).

## Status legend

Every operation in a slice table carries four separate facts:

| Column | Meaning | Who can claim it |
|---|---|---|
| Contract | The operation exists in `docs/api/openapi.yaml` (Prism can mock it) | Track A, from the file |
| Backend | A route exists in `apps/api` (`app/Modules/*/routes.php`) | Track A, from the code |
| Tested | Pest feature tests cover it and the last recorded run (`docs/progress.md`) was green | Track A, from the run log |
| Reachable | A running Laravel instance answers on a URL your device can reach | **Only you, in your environment.** Pushing code deploys nothing. See `docs/engineering/API_ENVIRONMENTS.md` |

## Shared exports Track B should use

Import these and do not keep copies in mobile code. They are owned by Track A, and Track B requests any change.

**`@istigaba/api-client`**
- `createApiClient(options)`, `ApiClient`, `ApiClientOptions`, `RequestOptions`, `Language`, `DEFAULT_NO_REFRESH_PATHS`.
- `ApiError` (`status`, `code`, `message`, `request_id`, `errors?`, `retryAfterSeconds?`), `isApiError`, `toApiError`.
- `API_ERROR_CODES`, `ApiErrorCode`, `isApiErrorCode`, and the source lists `CONTRACT_ERROR_CODES`, `STATE_TRANSITION_ERROR_CODES`, `CLIENT_ERROR_CODES`.
- Type helpers: `HttpMethod`, `MethodsOf`, `Operation`, `PathParams`, `QueryParams`, `RequestBody`, `SuccessBody` (`void` for 204), `UploadProgressEvent`.

**`@istigaba/api-types`**: `paths`, `components`, `operations`, `Schema<'Name'>`, `Schemas`, `OperationId`, `ApiPath`. This package is generated, so never edit it.

**`@istigaba/config`**
- Tokens.
- `THEME_STORAGE_KEY`, `LANGUAGE_STORAGE_KEY`.
- Field rules (identity) from `src/validation.ts`, each checked against `openapi.yaml` by `test/validation.test.ts`:
  - `PHONE_E164_PATTERN`, `PHONE_MAX_LENGTH` (30);
  - `PASSWORD_MIN_LENGTH` (8, D-06);
  - `PASSWORD_MAX_LENGTH` (128, S2 Q18; register, createUser and change password only, never login);
  - `FULL_NAME_MAX_LENGTH` (150);
  - `EMAIL_MAX_LENGTH` (255);
  - `isE164Phone(value)`.

**`@istigaba/i18n`**
- The `errors` namespace has an Arabic and an English message for **every** `ApiErrorCode`, and `isKnownErrorCode` reports whether a code has one.
- `packages/web-ui/test/error-codes.test.ts` fails CI when a code has no message in either language.
- Mobile code shows `t(\`errors:${code}\`)` and never defines its own error strings.

```ts
// Exhaustive handling: tsc fails here when Track A adds a code to the catalog.
import { type ApiErrorCode, isApiError, isApiErrorCode } from '@istigaba/api-client';

type ErrorAction = 'show' | 'sign_in' | 'retry_later' | 'fix_fields';
const ACTION = {
  unauthenticated: 'sign_in',
  validation_failed: 'fix_fields',
  rate_limited: 'retry_later',
  // ...every other ApiErrorCode
} satisfies Record<ApiErrorCode, ErrorAction>;

function actionFor(e: unknown): ErrorAction {
  return isApiError(e) && isApiErrorCode(e.code) ? ACTION[e.code] : 'show'; // unknown server code → generic
}
```

```ts
// Validation built from the shared rules (Zod lives in the app, the values in @istigaba/config).
import { FULL_NAME_MAX_LENGTH, PASSWORD_MIN_LENGTH, isE164Phone } from '@istigaba/config';
import { z } from 'zod';

const register = z.object({
  full_name: z.string().trim().min(1).max(FULL_NAME_MAX_LENGTH),
  phone: z.string().trim().refine(isE164Phone, 'validation:phone'),
  password: z.string().min(PASSWORD_MIN_LENGTH, 'validation:passwordMin'),
});
```

## Error code catalog

The contract types `Error.code` as a free string, so `packages/api-client/src/error-codes.ts` is the typed list.
`scripts/error-codes/lib.test.mjs` fails `pnpm test` when that list and the docs (`openapi.yaml`,
`STATE_TRANSITIONS.md`) or the backend's `apps/api/lang/*/errors.php` drift apart.

| Code | Status | Documented in | Backend emits it today |
|---|---|---|---|
| `malformed_request` | 400 | openapi | yes |
| `unauthenticated` | 401 | openapi | yes |
| `forbidden` | 403 | openapi | yes |
| `not_found` | 404 | openapi | yes |
| `invalid_state_transition` | 409 | openapi | yes (generic 409) |
| `payload_too_large` | 413 | openapi (S3 A02) | pending S3 upload handling |
| `validation_failed` | 422 | openapi | yes |
| `rate_limited` | 429 | openapi | yes |
| `internal_error` | 500 | openapi | yes |
| `ai_component_unavailable` | 503 | openapi | yes (S8 A4/A5), with `fallback: manual_report` |
| `invalid_credentials` | 401 | openapi | yes (S1) |
| `account_deactivated` | 403 | openapi | yes (S1) |
| `account_locked` | 429 | openapi | yes (S1) |
| `email_taken`, `phone_taken` | 409 | openapi | yes (S1) |
| `invalid_current_password` | 422 | openapi | yes (S1) |
| `location_consent_required` | 409 | openapi | yes (S1) |
| `anonymous_sos_not_allowed` | 422 | openapi | yes (S5) |
| `sos_type_not_allowed` | 422 | openapi | no (S3) |
| `report_type_required` | 422 | openapi | yes (S8 A6), confirm only |
| `input_too_long` | 422 | openapi (S8 A1) | yes (S8 A5), text create only |
| `report_closed` | 409 | openapi | yes (S9), chat sends |
| `report_not_anonymous` | 409 | openapi | no (S4) |
| `protected_report_type` | 409 | openapi | yes (S2 B-1) |
| `active_assignment_exists` | 409 | openapi, STATE_TRANSITIONS | no (S7) |
| `cannot_modify_self` | 409 | openapi (S2 A0) | yes (S2 Part A); admin endpoints only |
| `report_type_taken` | 409 | openapi (S2 A0) | yes (S2 B-1); admin endpoints only |
| `same_unit`, `concurrent_assignment`, `assignment_not_active`, `report_already_closed` | 409 | STATE_TRANSITIONS only | no (S7) |
| `network_error`, `unknown_error` | 0 / any | client-generated | n/a |

The "Backend emits it today" column comes from `apps/api/lang/en/errors.php` and the exception classes. The slice in brackets is where the code is planned, per `docs/plans/SLICES.md`.

---

## S2 B-1: report types, public settings and seed data for Track B

Source: `docs/plans/S2.md` (B-1), `apps/api/app/Modules/{Reporting,Settings}/routes.php`, `apps/api/tests/Feature/Admin/{ReportTypesTest,SettingsTest}.php`, `apps/api/tests/Database/AdministrationSeedersTest.php`. Last local run: `composer test` 388/388 on 2026-12-04. CI not yet recorded for this push.

| operationId | Method + path | Auth / role / permission | Contract | Backend | Tested | Reachable |
|---|---|---|---|---|---|---|
| `listReportTypes` | GET `/report-types` | Bearer, any role; `purpose=all` Dispatcher/Admin only | yes | yes | yes (`ReportTypesTest`) | your env |
| `getPublicSettings` | GET `/settings/public` | Bearer, any role | yes | yes | yes (`SettingsTest`) | your env |
| `createReportType`, `updateReportType` | `/admin/report-types` | System Administrator + `settings.manage` | yes | yes | yes | not for mobile |
| `listSettings`, `updateSetting` | `/admin/settings` | System Administrator + `settings.manage` | yes | yes | yes | not for mobile |
| `listFieldUnits` | GET `/field-units` | Dispatcher, Admin + `field_unit.view` | yes | yes (S2 B-2) | yes (`FieldUnitsTest`) | not for mobile (no mobile role may call it) |

**Behaviour (implemented and tested):**
1. **`GET /report-types`** returns `{ data: ReportType[] }`, ordered by category, then name.
   - The default `purpose=manual_report` hides the SOS type (`SOS عام`, D-25); use it for the manual report form.
   - `purpose=all` is 403 for Citizen and Field Unit Representative. An unknown `purpose` is 422.
   - Names are Arabic data as stored. Show them as they are in both languages (S2 Q12); there is no English name field.
2. **`GET /settings/public`** returns exactly `{ "sos_cancel_timeout_seconds": <int> }` (D-12).
   - Seeded value 5. An administrator can set 3 to 30.
   - Read it rather than hard-coding 5; a change applies on the next request.

**Seed data (production seeders, applied by `php artisan db:seed`):**
- 13 report types: the 12 FR-008 types (Arabic strings exactly as in FR-008) plus `SOS عام` in category `طوارئ عامة`, authority `غرفة العمليات / الطوارئ العامة`.
- Settings: `sos_cancel_timeout_seconds = 5`, `location_freshness_minutes = 15`, `alert_max_radius_m = 50000`.
- `FIELD_UNIT_TYPES` in `@istigaba/config`: `شرطة`, `دفاع مدني`, `إسعاف`, `مرور`. A stored `unit_type` can still be another value; show it as text.

**Demo accounts (dev only):** see `docs/engineering/API_ENVIRONMENTS.md` "Demo accounts".
- One Dispatcher, one Field Unit Representative per unit type, two Citizens.
- `traffic.rep@demo.istigaba.test` is deactivated, so you can test `account_deactivated`.
- Run `php artisan db:seed` with `APP_ENV=local`, or `php artisan db:seed --class=DemoSeeder`. Set `DEMO_USER_PASSWORD` (8+ characters) in your local `apps/api/.env`.

---

## S2 A0: actions for Track B

Source: `docs/plans/S2.md` (revision 3, approved 2026-12-03), task A0. Contract and shared packages only; no endpoint was added.

### What changed for Track B

- Two new error codes in the shared catalog: `cannot_modify_self` and `report_type_taken`. They come only from admin endpoints, which the mobile apps never call.
- One Track A edit in a Track B file: `packages/mobile-auth/src/errors.ts`, where the two codes are mapped to `null` (like the other admin-only codes). The edit only keeps the typecheck green, because the map must list every catalogued code.
- Password `maxLength` 128 on `register`, `createUser` and `changeMyPassword` (`new_password`). Login has no maximum in the contract; the server answers 401 `invalid_credentials` for a password longer than 128 characters. `PASSWORD_MAX_LENGTH` is in `@istigaba/config`, and the message `validation.passwordMax` is in `@istigaba/i18n` (ar + en).

### TODO for Track B (not done by Track A)

- Add `.max(PASSWORD_MAX_LENGTH)` (from `@istigaba/config`) to the register and change-password schemas in `packages/mobile-auth/src/schemas.ts`, with the message `validation:passwordMax`. Do not add a maximum to the login schema.

### Merge-conflict rules (if `git pull --rebase` conflicts in `errors.ts` or any shared package)

- Keep both sides. Never drop a key that `main` already has: the map must list every error code from `packages/api-client`.
- For `cannot_modify_self` and `report_type_taken`: keep Track B's value if the file already has them (`null` is fine); otherwise add them as `null`.
- Keep Track B's own entries. Do not reformat or reorder unrelated lines.
- After resolving, run the `mobile-auth` typecheck and tests, and the error-code drift test at the repo root (`pnpm test`). Fix only what the merge broke. The expo-router route-type errors that existed before are expected.
- Continue with `git rebase --continue`. Never force-push, and never take "ours" or "theirs" for a whole file.
- For files Track B does not own (`apps/api`, `apps/web-*`, `packages/web-ui`, `packages/config`, `packages/i18n`, `packages/api-client`, `docs/api`): take `main`'s version, re-apply only Track B's own lines on top, and report what was changed.

---

## S1 follow-up — Application-aware login

| Operation | Contract | Backend | Tested |
| --- | --- | --- | --- |
| `POST /auth/login` | Optional `application` enum in `LoginRequest` and a new 403 code | Laravel checks the stored role after verifying the password and account activation, before issuing a JWT or inserting a refresh-token row | Pest contract coverage passed for all four allowed pairings, role refusals, invalid identifiers, and legacy requests. Shared mobile auth passed all 12 live Laravel integration tests. |

New builds send `mobile-citizen` for Citizen and `mobile-field` for Field Unit Representative through `packages/mobile-auth`. Web Admin and Web Ops send `web-admin` and `web-ops`. `403 account_not_allowed_for_application` is localized, has the standard error body, and issues no tokens. The mobile screens use their existing role restriction notice for this response. The new code is classified in the shared error catalog and mobile auth package under the approved Track A exception.

Existing clients that omit `application` still use platform sign-in. The token response, refresh rotation, `/me`, and explicit logout contracts carried forward. Clients keep checking the role on restored sessions. Use `/sync-track-a` when the changes arrive on Track B.

## S1 Identity — Contract Notes for Track B

Source: `docs/plans/S1.md` (approved 2026-11-27), `apps/api/app/Modules/Identity/routes.php`, `apps/api/tests/Feature/Identity/*`.
Last recorded green run: `composer test` 220/220 on 2026-11-27, and GitHub Actions run 46025221169 (`31a8248`).

| operationId | Method + path | Auth / role / permission | Contract | Backend | Tested | Reachable |
|---|---|---|---|---|---|---|
| `registerCitizen` | POST `/auth/register` | public | yes | yes | yes (`RegisterTest`) | your env |
| `login` | POST `/auth/login` | public | yes | yes | yes (`LoginTest`, `LockoutTest`) | your env |
| `refreshToken` | POST `/auth/refresh` | public | yes | yes | yes (`RefreshTest`) | your env |
| `logout` | POST `/auth/logout` | Bearer, any role | yes | yes | yes (`LogoutTest`) | your env |
| `getCurrentUser` | GET `/me` | Bearer, any role | yes | yes | yes (`MeTest`) | your env |
| `updateMyProfile` | PATCH `/me` | Bearer, any role | yes | yes | yes (`ProfileTest`) | your env |
| `changeMyPassword` | POST `/me/password` | Bearer, any role | yes | yes | yes (`PasswordTest`) | your env |
| `updateMyLocationConsent` | PUT `/me/location-consent` | Bearer, any role | yes | yes | yes (`LocationTest`) | your env |
| `updateMyLocation` | PUT `/me/location` | Bearer, any role | yes | yes | yes (`LocationTest`) | your env |
| `listRoles`, `listPermissions`, `replaceRolePermissions` | `/admin/...` | System Administrator + `role.manage` | yes | yes | yes (`RolesTest`) | not for mobile |

Mobile-relevant operations that are **contract only** (Prism, no backend yet):
- ~~`GET /report-types` and `GET /settings/public` (S2)~~: implemented in S2 B-1, see "S2 B-1" below.
- Everything under `/me/reports`, `/me/ai-drafts`, `/me/notifications` and `/field/*`.

**Behaviour (implemented and tested):**
1. **Register** returns 201 `CurrentUser` with **no tokens**, so call `login` next.
   - Errors: 409 `email_taken` (checked first) or `phone_taken`; 422 with field errors; 429 at 5/hour/IP.
   - Unknown body fields are rejected with 422.
2. **Login** returns 200 `TokenPair`. Any role can log in, so the app must check the role from `GET /me`.
   - 401 `invalid_credentials`: the body is identical for an unknown email and a wrong password.
   - 403 `account_deactivated`: sent only when the password was correct.
   - 429 `account_locked`: after 5 failures in 15 min, counted per email and per IP. Even the correct password is refused while locked.
   - 429 `rate_limited`: at 10/min/IP.
   - Both 429s carry `Retry-After`. Use `ApiError.retryAfterSeconds`.
3. **Refresh** rotates the token on every call. Store the new refresh token in `expo-secure-store` before using the new access token.
   - Never replay a refresh token. Reuse revokes **every** session of that user.
   - 401 means signed out.
   - Limited to 30/min/IP.
   - Access token TTL is 15 min; refresh token TTL is 30 days.
4. **Logout** sends `{refresh_token}` and returns 204, even for an unknown or already revoked token.
   - The access token is rejected immediately (`jti` denylist).
   - It requires a Bearer token.
5. **Role mismatch** (e.g. a Dispatcher in mobile-field): call `POST /auth/logout`, then clear local tokens. Showing `errors:wrong_app_role` (client-only i18n key) is the web convention.
6. **`GET /me`** returns the role and its permission codes. A Field Unit Representative also gets their unit.
   - It never returns a password hash, a token or a precise location.
   - A user deactivated mid-session gets 401 `unauthenticated` on the next call and on refresh.
7. **Profile (`PATCH /me`)**: an empty body gives 422, and `phone: null` clears the phone.
   - 409 `email_taken` / `phone_taken` when the value belongs to another account.
   - Audited.
8. **Password (`POST /me/password`)** returns a **new `TokenPair`**: replace both tokens. Every other session is revoked.
   - A wrong current password gives 422 `invalid_current_password`.
   - Wrong current passwords also count toward the account lockout (S1 Q4), so expect 429 `account_locked` as well as `rate_limited`, both with `Retry-After`. The contract documents both examples for this operation (since 2026-12-02).
9. **Location consent / location**:
   - Revoking consent clears the stored location and its timestamp (D-15).
   - `PUT /me/location` without consent gives 409 `location_consent_required`.
   - It is limited to 10/min/user. The 429 is enforced, but the contract does not yet list it for this operation (open decision Q8).
   - Send it in the foreground only, every 60 s.
10. **Field rules** come from `@istigaba/config`: E.164 phone, password ≥ 8, `full_name` ≤ 150, `email` ≤ 255.

**Not in S1:**
- Pagination, filtering and sorting: S1 has no paginated list.
- WebSocket events: realtime starts in S6.
- SOS / `Idempotency-Key`: S5.

**Breaking changes for mobile:** none in S1 signatures.

**Ready for integration testing:** yes, against a Laravel instance you can reach, with migrations, seeders, `JWT_SECRET` and a seeded account. See `docs/engineering/API_ENVIRONMENTS.md`.

### Track sync tooling (2026-12-02), additive

- `ApiErrorCode` grew from 18 to 29 codes: the 11 documented codes it lacked (see the catalog). Any mobile `Record<ApiErrorCode, …>` must add them. That compile error is the intended signal.
- New exports:
  - `API_ERROR_CODES`, `isApiErrorCode` and the three source lists (`@istigaba/api-client`);
  - the field rules and `isE164Phone` (`@istigaba/config`, also at `@istigaba/config/validation`).
- New i18n `errors` keys, one per added code, in Arabic and English. No existing key changed.
- No endpoint, request or response-schema change.

### Contract documentation fix (2026-12-02), non-breaking

- `changeMyPassword` (`POST /me/password`) 429 now documents both bodies: `rate_limited` (first example, Prism's default) and `account_locked` (`Prefer: example=account_locked`), plus `Retry-After`. This documents existing, tested S1 behaviour (Q4, `PasswordTest`). The backend did not change.
- In `packages/api-types` the 429 entry is now an inline response with the same `Error` body and a `Retry-After` header. Code that reads `ApiError.code` / `retryAfterSeconds` needs no change.

## S7 P8a — Contract Notes for Track B (2026-12-08)

S7-G2 and the missing Field Unit Representative `/me` example are resolved on Prism. See the approved [S7 mobile plan](../plans/S7-mobile.md) and [field designs 03, 04, 05 and 07](../../apps/mobile-field/design/INDEX.md).

| Operation | Contract | Backend | Tested |
|---|---|---|---|
| `getFieldAssignment` (`GET /field/assignments/{assignmentId}`) | Four named `FieldAssignment` 200 examples | Pending S7-G9 | All four named responses and the default passed on Prism |
| `getCurrentUser` (`GET /me`) | Added `fieldUnitRepresentative` to the existing `CurrentUser` examples | Implemented in S1 | `MeTest` passed in the 453-test Pest run. All three named responses and the default passed on Prism |

### Run the device mock

Run `pnpm mock:api` locally or `pnpm mock:api:lan` for a physical device on the same Wi-Fi. Both enable `--errors`. Point the client at the Prism base URL with no `/api/v1` suffix. See [API environments](../engineering/API_ENVIRONMENTS.md) for device addresses.

Set `PRISM_FIXTURE_BEARER` to any nonsecret fixture label in your shell before running the two curl examples. Use the label only against Prism.

Track A approves setting `Prefer: example=fieldUnitRepresentative` on the Field app's `GET /me` request only when its active target is Prism. Apply it per request, including session restoration. Omit it for Laravel and all other app requests. Plain `GET /me` still returns `citizen`. `Prefer: example=systemAdministrator` still selects the existing admin response.

```bash
curl -H "Authorization: Bearer ${PRISM_FIXTURE_BEARER}" -H 'Prefer: example=fieldUnitRepresentative' \
  http://127.0.0.1:4010/me
```

The field profile includes a Civil Defense unit. Its permissions `assignment.view_own`, `field_unit.update_own`, and `mission.update` match the D-34 mapping in `IdentitySeeder`.

Use `Prefer: example=<name>` on a direct QA request for each assignment snapshot.

| Example | Assignment ID | Design |
|---|---|---|
| `assigned` (default) | `a0000000-0000-4000-8000-00000000000a` | 03, anonymous gas leak with no attachments |
| `en_route` | `a0000000-0000-4000-8000-00000000000b` | 04, fire with a display-name-only reporter, photo and voice metadata |
| `on_site` | `a0000000-0000-4000-8000-00000000000b` | 05, same fire with arrival time |
| `mission_completed` | `a0000000-0000-4000-8000-00000000000b` | 07, same fire with completion time, awaiting operations closure |

```bash
curl -H "Authorization: Bearer ${PRISM_FIXTURE_BEARER}" -H 'Prefer: example=on_site' \
  http://127.0.0.1:4010/field/assignments/a0000000-0000-4000-8000-00000000000b
```

Prism serves static snapshots. Select the next snapshot explicitly for each design checkpoint. Attachment URLs are mock metadata on `files.example.test`. Field action reports for design 07 are read separately via `listFieldActions`.

### Verification

- Prism 5.16.0 with `--errors` returned HTTP 200 with no validation violations for nine requests. Each body exactly matched its selected example, including `assigned` and `citizen` without `Prefer`. JSON Schema validation with format checking passed for all seven named values.
- The assignment snapshots passed ID, report status, timestamp, reporter projection and attachment metadata checks. The existing Citizen and Administrator examples matched the prior contract.
- OpenAPI lint passed with 14 existing warnings, down from 18. Regeneration only removed the obsolete inline `@example` comment. The TypeScript declarations match the baseline, repeat generation is byte-identical, and the database schema drift check passed.
- Resume the P8a Prism device pass after review and sync. The device pass itself is pending.

## S3 A02 — Contract Notes for Track B

The approved A02 contract, generated types, shared 413 catalog and localization, and Mobile Auth companion passed local verification before publication. The [S3 plan](../plans/S3.md#a02-checkpoint--local-approvals-and-publication) records the exact approvals and the [Track A log](../progress.md#s3-a02--local-contract-close-out-2026-12-08) records verification.

| Operation | Contract | Backend | Tested | Reachable on Laravel |
| --- | --- | --- | --- | --- |
| `createManualReport` (`POST /me/reports`) | JSON and multipart, anonymous `201`, body-level `413`, field-level `422` | Pending A03–A05 | Prism 201 and 413 fixtures, G1 multipart controls, Citizen JSON smoke, and shared 413 tests | Pending S3 route |
| `listMyReports` (`GET /me/reports`) | Optional `status`, query-only `open`, and 400/422 errors | Pending A06 | Prism `ownReports`, named errors and Citizen comma-separated filter smoke | Pending S3 route |
| `getMyReport` (`GET /me/reports/{reportId}`) | Owner-scoped detail and timeline | Pending A07 | Prism `anonymous` and Citizen detail smoke | Pending S3 route |
| `listOperationsReports` (`GET /operations/reports`) | Queue, optional status/date filters, and 400/422 errors | Pending A08 | Prism `queue`, both reporter variants and named errors | Pending S3 route |
| `getOperationsMapReports` (`GET /operations/reports/map`) | Reporter-free points, optional status/date filters, and 400/422 errors | Pending A09 | Prism `mapPoints` and named errors | Pending S3 route |
| `getOperationsReport` (`GET /operations/reports/{reportId}`) | Anonymous and identified detail | Pending A10 | Both Prism reporter variants | Pending S3 route |

### Client compatibility and fixtures

- JSON uses optional Boolean `is_anonymous`. Multipart uses optional `is_anonymous` as `0` or `1`, `location[latitude]` and `location[longitude]`, and one `attachments[]` part per file. The contract defaults omitted anonymity to false. Preserve upload progress. Use one explicit manual POST and check My Reports before resubmitting after an uncertain outcome. Runtime no-replay enforcement belongs to the integration gate.
- `413 payload_too_large` is a localized form-level error. `422 validation_failed` retains field errors such as `errors.attachments.0`. `ApiErrorCode` now includes the 413 code. The owner-authorized Mobile Auth map entry keeps `FIELD_FOR_CODE` exhaustive and a focused test verifies `errors:payload_too_large` with an empty field map.
- Serialize status arrays as comma-separated values. The Q7 server contract also accepts repeated and mixed forms. Keep `open` in query input. Field and Operations reporter responses retain their Boolean wire discriminators. Generated unions now narrow on `is_anonymous`. Both mobile apps typechecked with the new declarations.
- Use Prism at its root and select static fixtures with `Prefer: code=<status>, example=<name>` where named. Raw malformed escapes returned 422 in Prism, while empty status and unsupported filters returned 200. Use the named 400/422 fixtures for UI states and verify raw parsing through Laravel once routes exist. See [API environments](../engineering/API_ENVIRONMENTS.md).

### Runtime evidence and release

The installed Laravel request helper returned false for a missing multipart anonymity field. The actual manual POST and three Q7 GETs returned 404 because the S3 routes are pending. Raw `QUERY_STRING` preserved duplicate values in the framework probe, and Laravel's normalized query retained the last value. The generic Laravel 413 handler currently renders `internal_error`. The proposed 4,096-byte raw-query cap still requires production ingress/PHP-FPM verification and approval. Verify both anonymity branches, attachment persistence, the localized 413 envelope, and Q7 parsing and date bounds over real HTTP before marking runtime integration complete.

Once the reviewed files are available on `main`, Track B should pull the revision named in the handoff notification, run `/sync-track-a` in Claude Code, and record the revision, compatibility results and device reachability. Track B confirmation is pending.

## S3 A03–A05 — Contract Notes for Track B (2026-12-09)

**Contract change (owner-approved 2026-12-09):** two new GET operations for attachment downloads, `AttachmentIdPath`, and the `AttachmentOut.download_url` description. `packages/api-types` is regenerated in the same commit. Additive only: no existing schema changed.

| Operation | Contract | Backend | Tested | Reachable on Laravel |
| --- | --- | --- | --- | --- |
| `createManualReport` (`POST /me/reports`) | Unchanged from A02 | **Done** (A03 JSON, A04 media checks, A05 multipart storage) | Pest: `CreateManualReportTest`, `ManualReportAttachmentsTest` (JSON and multipart, both anonymity values, 6 files → 422 `attachments`, bad file → 422 `attachments.N` in ar/en, rollback leaves no rows or files) | Yes, `/api/v1/me/reports` |
| `downloadMyReportAttachment` (`GET /me/reports/{reportId}/attachments/{attachmentId}`) | **New.** Citizen owner. Signed link from `download_url`, 5 minutes, Bearer still required | **Done** (A05) | Pest: owner 200 with `Cache-Control: private, no-store`, other citizen 404, no JWT 401, altered or expired link 403 | Yes |
| `downloadOperationsReportAttachment` (`GET /operations/reports/{reportId}/attachments/{attachmentId}`) | **New.** Dispatcher + `report.view` | **Done** (A05) | Pest: 200, Citizen 403, Dispatcher without `report.view` 403 | Yes |

### What Track B needs to know

- `download_url` is an absolute signed URL. Send it unchanged with the usual Bearer header. On 403 after the link aged out, refetch the report detail for a fresh link. S3 mobile shows attachment metadata only, so no mobile change is required now.
- Server-side media rules: JPEG, PNG and WebP up to 10 MiB (EXIF/GPS removed, original pixels kept, no rotation); MP4 up to 50 MiB; M4A, MP3 and WAV up to 5 MiB and exactly 60 s or less; at most 5 files. The server checks the actual bytes, so the file name and part MIME do not matter.
- Local Laravel needs PHP upload limits large enough for real files (`upload_max_filesize=51M`, `post_max_size=253M`, `max_file_uploads=6`) and FFprobe for audio/video (`REPORT_MEDIA_FFPROBE_PATH`, see `apps/api/.env.example`).

### Update — A06–A10 backend done (2026-12-09)

| Operation | Backend | Tested (Pest) |
| --- | --- | --- |
| `listMyReports` | **Done** (A06). Raw query parser: repeated and comma `status`, `open` alias, 400 for malformed queries, 422 for empty/unknown status and unsupported filters | `MyReportsTest` |
| `getMyReport` | **Done** (A07). Full status timeline (status and time only), close data when closed, attachment links | `MyReportsTest` |
| `listOperationsReports` | **Done** (A08). `sort=priority` default: scored open reports, then unclassified open reports oldest first, then closed reports. Strict RFC3339 dates in UTC, inclusive | `OperationsReportsTest` |
| `getOperationsMapReports` | **Done** (A09). Reporter-free points, `bbox` min_lon,min_lat,max_lon,max_lat, reports without a location omitted | `OperationsReportsTest` |
| `getOperationsReport` | **Done** (A10). Fixed anonymous reporter, staff-only timeline actors, `ai_extraction` and `active_assignment` are `null` until S8/S7 | `OperationsReportsTest`, `tests/Privacy/ReportSurfacesPrivacyTest` |

All six S3 report operations are reachable on Laravel under `/api/v1`. `administrative_area` stays `null` for new reports (automatic area matching is deferred), and manual reports have no severity or score until a later slice classifies them.

## S3 close-out — Contract Notes for Track B (2026-12-09)

Track A closed S3. All six S3 report operations and both attachment downloads are **Backend: done, Tested: Pest + real HTTP, Reachable on Laravel** under `/api/v1`. Please run `/sync-track-a` on this revision and record B01–B03 in `docs/progress-mobile.md`.

**Changes that touch Track B:**
- `packages/i18n` (`reports` namespace, additive only): `reports.severity.*`, `reports.source.*`, `reports.anonymousReporter`, `reports.fileType.*`. No existing key changed.
- `packages/api-types`: two new download operations (additive). No existing type changed.
- `apps/mobile-citizen/design/INDEX.md` line 23: the PDF title quote now reads "the same UI UX design PDF" (owner-approved one-line edit to make `tooling/brand-name.test.mjs` pass). Nothing else in Track B files changed.

**What B01–B03 should verify on real Laravel:**
- Multipart: `is_anonymous` `1`/`0`, `location[latitude]`/`location[longitude]`, repeated `attachments[]`. The server checks real bytes, so the part MIME and file name do not matter.
- Errors: 422 `errors.attachments` (more than 5) and `errors.attachments.N` (bad item, localized), 413 `payload_too_large`, 429 after 15/hour or 45/24 hours per citizen across manual attempts, new SOS requests and AI draft processing.
- Reads: `status` as a comma list (`status=open` works), attachment metadata with `download_url` (Bearer still required, link valid 5 minutes).
- Local dev server: start Laravel with the `api (dev DB)` entry in `.claude/launch.json` (`php -S` with 51M/253M/6). `php artisan serve` on Windows cannot stage uploads.

## S4 — Contract Notes for Track B (2026-12-09)

- `openapi.yaml`: `RevealIdentityRequest.reason` gains `maxLength: 1000` (owner decision S4 Q3). The operation `revealAnonymousReporterIdentity` is admin-only (web-admin); **no mobile impact**. `packages/api-types` regenerated in the same commit (doc comment only, the TypeScript shape is unchanged).
- Nothing else in S4 changes a contract, `packages/api-client` or a `mobile.*` i18n namespace.

## S5 — Contract Notes for Track B (2026-12-09)

`POST /me/reports/sos` (`createSosReport`) is implemented in `apps/api` (answers S5-G4). Plan: `docs/plans/S5.md`.

- **Idempotency rules (answers S5-G1, now in the operation description):**
  - Keys are per user and kept 24 h after creation.
  - Missing or non-UUID `Idempotency-Key` → **400 `malformed_request`**, nothing created.
  - The body is validated on every call. A replay with a valid body returns the original report with **200**, even if the body differs (for example a location that arrived later); the new body is ignored.
  - A replay returns the report's **current** state (status may have moved on).
  - A second request with the same key while the first is still running waits and then replays. If it cannot wait long enough it gets 500; retry with the same key.
  - Only successful creations are remembered: after 4xx, 429 or 500 the same key may be reused.
  - Replays use neither the SOS burst limit (5/minute) nor the shared report allowance (15/hour and 45/24 hours per citizen). 429 carries `Retry-After`.
- **Body:** `{ "location": GeoPoint | null }` or `{}`. `is_anonymous` with any value (also `false`) → 422 `anonymous_sos_not_allowed` with `errors.is_anonymous`. Any other key → 422 `validation_failed`.
- **Response:** `CitizenReport` with `source: "sos"`, type `SOS عام`, `is_anonymous: false`, `severity: "critical"`, `description: null`, `location_text: null`, `attachments: []`, one `received` timeline row.
- **Examples added (answers S5-G2):** SOS 201 (with and without location), 200 replay, 422 `anonymous_sos_not_allowed`, and `PublicSettings` `{ "sos_cancel_timeout_seconds": 5 }`. Prism now returns these instead of generated values. No schema changed; `packages/api-types` regenerated (doc comments only).
- **Not changed:** S5-G3 (`location` on `CitizenReportSummary`) stays open, as Track B chose S5 Q4 (a).
- No change to `packages/api-client` or any `mobile.*` i18n key.

## S6 — Contract Notes for Track B (2026-12-10)

Operations workflow, notifications and the realtime foundation are implemented in `apps/api`. Plan and every
decision (S6-D1 … S6-D23): `docs/plans/S6.md`.

| Operation / surface | Contract | Backend | Tested |
|---|---|---|---|
| `listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead` | yes | yes | yes |
| `startReportReview`, `updateOperationsReport`, `closeReport` (Web Ops; they create your notifications) | yes | yes | yes |
| `POST /broadcasting/auth` + Reverb channels `user.{id}`, `field-unit.{id}`, `operations` | transport, not in `openapi.yaml` (S6-D5) | yes | yes |
| Events `report.status_changed` (reporter form), `notification.created` | `REALTIME_EVENTS.md` | yes | yes |

**Contract changes (non-breaking, `packages/api-types` regenerated):**
- `CreateManualReportRequest.description`: **max 4000 characters**, trimmed (S6-D2, answers S4/S5 Q5). Over 4000 → 422 on `description`. Please bound the citizen form at 4000.
- `CloseReportRequest.close_reason`: max 1000 (Web Ops only). The reason is the **body of your `closure` notification** and `close_reason` on your report (D-26).
- `listMyNotifications`: `meta.unread_count` is **always** sent (answers N-G2), counts all unread, independent of filters. Invalid filter values → **400** (the operation documents no 422).
- `markNotificationRead`: already read → **204** (idempotent); another user's id or a non-UUID → 404. `read-all` → 204 even with nothing unread (answers N-G3).
- `report_already_closed` is now listed with the contract error codes in `@istigaba/api-client`.

**Notifications (FR-011, FR-038):**
- Created today: `status_update` when a dispatcher starts the review (`received` → `under_review`), `closure` when the report is closed. Assignment and mission notifications arrive with S7, area alerts with S10. Anonymous reports are notified exactly the same.
- **Language (answers N-G1, owner decision 2026-12-11):** rows are stored in Arabic, but `GET /me/notifications` returns system texts in the request's `Accept-Language` (`ar` default, `en`); `@istigaba/api-client` already sends it. Staff-written text (the close reason in a `closure` body) comes back as written. The `notification.created` event carries the stored Arabic text, so on that event refetch the list instead of rendering the event text. Show what the list returns (your Q8).
- Field reps get no notification before S7; their list is empty on the real API.

**Realtime (answers RT-G1 … RT-G5, N-G7):**
- **Auth (RT-G1):** `POST <API origin>/broadcasting/auth` — outside `/api/v1`, e.g. `http://10.0.2.2:8000/broadcasting/auth`. Bearer access token, JSON `{ "socket_id", "channel_name" }`, response `{ "auth": "<key>:<signature>" }`; 401 no/expired token, 403 not your channel. Only `private-` names are signed. Use `authorizeChannel(api.http, { socketId, channelName })` and `broadcastingAuthUrl()` from `@istigaba/api-client` (your interceptors add the token and refresh it).
- **Channels (N-G7: yes):** `private-user.{yourUserId}` for every role (citizen and field rep); `private-field-unit.{fieldUnitId}` for an active representative of that unit (events from S7); `private-operations` is Dispatcher only. Names are exported as `REALTIME_CHANNELS` (Echo adds `private-`).
- **Wire format (RT-G3):** event name = `broadcastAs`, e.g. `report.status_changed` (with Echo listen to `.report.status_changed`). The WebSocket `data` is the **whole envelope** `{ event, event_id, occurred_at, data }`; de-duplicate by `event_id`. Types: `ReporterReportStatusChangedEvent`, `NotificationCreatedEvent`, `RealtimeEnvelope` in `@istigaba/api-client` (RT-G4).
- **Reporter payloads:** `report.status_changed` → `{ report_id, status, changed_at }`; `notification.created` → the contract `Notification`. No staff identity is ever sent to you.
- **Connection (RT-G2):** Reverb speaks the Pusher protocol v7. Local: `ws://<host>:8080/app/<REVERB_APP_KEY>`; from the Android emulator host `10.0.2.2`, port 8080, scheme `http`. Production: `wss`, port 443. Suggested env names `EXPO_PUBLIC_REVERB_APP_KEY`, `EXPO_PUBLIC_REVERB_HOST`, `EXPO_PUBLIC_REVERB_PORT`, `EXPO_PUBLIC_REVERB_SCHEME` (your naming decision). The app key is public; the secret never leaves the server. Origins default to `*` because React Native sends no `Origin` header; subscriptions still need a server signature.
- **Token expiry (RT-G5):** checked **at subscription time only**. An open socket is not closed when the 15-minute token expires; on every reconnect the client must re-authorize (pusher-js does this through your authorizer, which refreshes the token). A deactivated user cannot re-subscribe.
- **Client events** are refused by the server (`accept_client_events_from = none`).
- **Local trigger (RT-G4):** run the API, `php artisan reverb:start` and `php artisan queue:work --queue=broadcasts,notifications,alerts,default`, then start a review and close a report of your test citizen in Web Ops (`pnpm dev:web-ops`): you receive `report.status_changed` twice and `notification.created` twice.
- Still open on your side: N-G4 (field notification target, S7) and N-G6 (area alerts for field reps, S10).

No `mobile.*` i18n key and no Track B file was changed.

## S7 — Contract Notes for Track B (2026-12-11)

Assignments and the field module are implemented in `apps/api`. Plan and every decision (S7-D1 … S7-D17, answers to S7-G1 … S7-G9 and N-G4): `docs/plans/S7.md`.

| Operation / surface | Contract | Backend | Tested |
|---|---|---|---|
| `listFieldAssignments`, `getFieldAssignment`, `markEnRoute`, `markOnSite`, `markMissionCompleted` | yes | yes | yes |
| `submitFieldAction`, `listFieldActions` | yes | yes | yes |
| `getMyFieldUnit` (**new**), `updateMyFieldUnit` | yes | yes | yes |
| `downloadFieldReportAttachment`, `downloadFieldActionAttachment` (**new**) | yes | yes | yes |
| Events on `private-field-unit.{id}`: `assignment.created`, `assignment.reassigned`, `assignment.status_changed`, `report.status_changed` (field form) | `REALTIME_EVENTS.md` | yes | yes |
| Reporter: `assignment` and `status_update` notifications, `assignment.created` / `assignment.reassigned` (reporter form) | `REALTIME_EVENTS.md` | yes | yes |

**Contract changes (non-breaking, `packages/api-types` regenerated in the same commit):**
- **S7-G1:** `GET /field/unit` (`getMyFieldUnit`) → `FieldUnit` (availability, location, `location_updated_at`). Same permission as the PATCH (`field_unit.update_own`).
- **S7-G3:** `listFieldAssignments` — `active=true` = `assigned`/`en_route`/`on_site`, ordered by severity (critical first, unclassified last) then oldest `assigned_at`; `active=false` = `mission_completed` + `cancelled` (History), newest first; no `active` = all, newest first. New optional filter `report_id`.
- **S7-G4:** `FieldAssignmentSummary` gains optional nullable `completed_at` and `cancelled_at`.
- **S7-G7:** `action_taken` trimmed 1–4000 characters; one optional `attachment` with the report limits (image jpeg/png/webp ≤ 10 MB, EXIF stripped; video mp4 ≤ 50 MB; audio m4a/mp3/wav ≤ 5 MB and ≤ 60 s); 422 on `attachment` otherwise; 30 per hour per user (429 + `Retry-After`).
- **Downloads (S7-D1):** `attachments[].download_url` in `getFieldAssignment` now points to `downloadFieldReportAttachment`; `FieldAction.attachment_download_url` to `downloadFieldActionAttachment`. Both are 5-minute signed links that still need the Bearer token; after 403 refetch the detail for a fresh link.
- **S7-G2:** the `getFieldAssignment` examples are complete and validated by a contract test.

**Behaviour you can rely on:**
- Every `/field/*` call by a representative without a unit → **403 `forbidden`**. An assignment of another unit → **404**.
- Transitions: cancelled mission → 409 **`assignment_not_active`**; wrong step or a repeat → 409 **`invalid_state_transition`**. Each step notifies the reporter (`status_update`).
- Field action: `on_site` or `mission_completed` only (D-04); `assigned`/`en_route` → 409 `invalid_state_transition`; cancelled → 409 `assignment_not_active`; report closed → 409 **`report_closed`**.
- `PATCH /field/unit`: availability/location; never changed automatically (D-21). 10 updates per minute per user (shared with `PUT /me/location`). **Update 2026-12-11:** the contract now documents **429 `rate_limited` + `Retry-After`** on this operation (`x-rate-limited: true`); `packages/api-types` regenerated. Keep your 60 s cadence; on 429 wait for `Retry-After`, do not retry in a loop.
- **Update 2026-12-11 (2):** `PUT /me/location` (`updateMyLocation`) now documents the same **429** (`x-rate-limited: true`). Both operations share **one** 10-per-minute counter per user, so a field rep that sends both counts both. `packages/api-types` regenerated. Realtime: a failed broadcast is now retried up to 5 times with the same `event_id`; keep de-duplicating by `event_id`.
- **S7-G5/G6:** your unit gets an `assignment` notification when its mission is cancelled — the title/body say whether the report was reassigned to another unit or closed (D-03). The mission itself shows `mission_status: cancelled` + `cancelled_at`; use your neutral text (Q7).
- **N-G4:** notifications have no `assignment_id` (the ERD has no column). Map `report_id` with `GET /field/assignments?report_id=<id>` and open the first (newest) row. One icon for every `assignment` row (D-22b).
- **Reporter (D-19):** identified → `{ is_anonymous: false, display_name }` only; anonymous → `{ is_anonymous: true, display_name: "Anonymous Reporter" }`.
- **S7-G8:** no voice duration (no column).

**Realtime (field unit channel `private-field-unit.{fieldUnitId}`):**
- `assignment.created` → `FieldAssignmentSummary` of the new mission.
- `assignment.reassigned` (old unit) → `{ assignment_id, report_id, mission_status: "cancelled", cancelled_at }`; the new unit gets `assignment.created`-shaped data under `assignment.reassigned`.
- `assignment.status_changed` → `{ assignment_id, report_id, mission_status, stage_at, report_status }` (also `cancelled` + `closed` on early close, D-03).
- `report.status_changed` (field form) → `{ report_id, assignment_id, status, previous_status, changed_at }`.
- Payload types are exported from `@istigaba/api-client`. Treat events as hints and refetch (`['missions']`, the open detail).
- Citizen app: `assignment.created` / `assignment.reassigned` arrive on `private-user.{id}` as `{ report_id, status: "assigned" }`.

**Demo mission on the real API:** seed with `DemoSeeder`, sign in to Web Ops as the dispatcher, start the review of a citizen report and assign it to `شرطة المزة 2`; sign in to the field app as `police.rep@demo.istigaba.test` (password from `DEMO_USER_PASSWORD`).

No `mobile.*` i18n key and no Track B file was changed.

## S7 close-out — Requests to Track B (2026-12-11)

Track A ran the native Field dev build on a Pixel 8 emulator against the real API (results:
`docs/progress.md`, "S7 Field app UI check"; screenshots: `docs/verification/S7/mobile-field/`). Lifecycle,
field action with photo, completion, unit availability, ar/en and light/dark work. **S7 stays open until the
three items below are done in `apps/mobile-field` and checked on a device.** Everything they need is already
in the contract, `packages/api-types` and `@istigaba/api-client`: no Track A change is pending, and these are
no longer blocked. No contract, package or Track B file was changed for this request.

### TB-S7-1 — Field realtime on `private-field-unit.{fieldUnitId}` (your P7; FR-031, FR-032, NFR-002)

**Seen:** the app has no WebSocket client. A new, reassigned, cancelled or closed mission appears only after
a refetch (focus, foreground, pull).

**Available now:** the answers to RT-G1 … RT-G5 are in the S6 section above. In short: `POST
<origin>/broadcasting/auth` via `authorizeChannel` / `broadcastingAuthUrl()`, Pusher protocol v7 on Reverb
(emulator `10.0.2.2:8080`, `http`), names from `REALTIME_CHANNELS`, envelope `{ event, event_id,
occurred_at, data }`. The S7 section above lists the field events and payloads. Types:
`FieldAssignmentCreatedEvent`, `FieldAssignmentCancelledEvent`, `AssignmentStatusChangedEvent`,
`FieldReportStatusChangedEvent`, `NotificationCreatedEvent`. A failed broadcast is retried up to 5 times with
the same `event_id`.

**Dependency approval (required before any code):** `laravel-echo` and `pusher-js` are **not** installed in
`apps/mobile-field` (nor in `apps/mobile-citizen` or `packages/mobile-auth`). Adding them is a new dependency
(root `CLAUDE.md` §6). Ask the owner, name both packages and the exact versions you plan to install, and
**wait for an explicit yes before running `pnpm add`** or changing `pnpm-lock.yaml`. Record the approval in
`docs/progress-mobile.md`. Track A does not add them for you.

**Requested:**
1. After that approval: one connection per signed-in session. Subscribe to `private-field-unit.{me.field_unit.id}` and
   `private-user.{me.id}` only. Never `private-report-chat.*` or `private-operations`.
2. On `assignment.created`, `assignment.reassigned`, `assignment.status_changed`, `report.status_changed`:
   de-duplicate by `event_id`, then invalidate `['missions']` and the open mission detail. Treat events as
   hints and never render from the payload alone. On `notification.created`: refetch the notification list and
   unread count. Don't render the event text: it is stored Arabic.
3. Reconnect: on every reconnect re-authorize through the authorizer (it refreshes the 15-minute token), then
   refetch missions, the open detail and notifications once (REST resync). Disconnect on sign-out.
4. While the open mission is cancelled or closed by an event, show your localized "mission cancelled/closed"
   state and disable the step buttons. Don't wait for a 409.
5. Show the connection state in a way that doesn't rely on colour alone (as in Web Ops: live / reconnecting).

**Done when (device):** with the app open on Missions, a dispatcher assigns a mission in Web Ops → it appears
within a few seconds without touching the app; reassign it to another unit → it turns cancelled live and its
buttons are disabled; close another unit-2 mission early → cancelled/closed live; stop Reverb, make a change,
start Reverb → the app reconnects and shows the change. Jest tests named with FR-031/FR-032/NFR-002 cover
de-duplication, invalidation, reconnect resync and the sign-out teardown.

### TB-S7-2 — Read the unit's current state with `GET /field/unit` (your P5b; FR-021)

**Seen:** the Unit screen shows "The unit's current availability is not shown here yet", with no availability
selected. After a restart it forgets the value set a minute earlier. Location and "updated HH:mm" appear only
after a PATCH. `unit.api.ts` still says the contract has no field read of the unit, which is no longer true.

**Available now:** `getMyFieldUnit` — `GET /field/unit` → `FieldUnit` (`availability`, `location`,
`location_updated_at`), permission `field_unit.update_own`, 403 `forbidden` for a representative without a
unit (S7-G1).

**Requested:**
1. `unitApi.get()` + a `['unit','self']` query loaded on the Unit screen and for the Missions header chip
   (design 02 and 09: availability badge next to the unit name). Write the PATCH 200 into the same cache key.
2. Preselect the current availability. Remove the "not shown yet" notice. Show location and
   `location_updated_at` from the read, with "never" when there is no fix.
3. "On duty" for the 30–60 s location cadence = `availability !== 'offline'` from this read, not a local
   guess (D-21: availability never changes automatically).
4. Refetch on focus/foreground. With TB-S7-1, no unit event is sent to the field app, so keep the read as the
   source.
5. Optional (design 09): map preview of the unit location with the light/dark MapLibre styles.

**Done when (device):** set Busy, restart the app → Busy is selected and the header chip says Busy; change the
unit's availability from another session → it shows after focus/pull; the location card shows the server value
on first render. Jest tests named FR-021 cover the read, the preselection and the 403 path.

### TB-S7-3 — History tab with `active=false` (your Q6; FR-031)

**Seen:** the History tab is disabled ("Mission history is not available yet"). A completed mission leaves
Active and can't be reached again from the app.

**Available now (S7-G3/G4):** `GET /field/assignments?active=false` → `mission_completed` + `cancelled`,
newest first, paged. `FieldAssignmentSummary.completed_at` / `cancelled_at` are present. The detail of a
completed or cancelled mission is still readable by the same unit (anonymous label only).

**Requested:**
1. Enable the History tab with its own query key (e.g. `['missions','history']`), infinite paging like Active,
   and its own empty state. Never reuse the Active list.
2. Card per design 08: type, short id, status badge with a label (Completed / Cancelled, never colour only),
   the completion or cancellation time (`completed_at` / `cancelled_at`).
3. Open the detail: completed → the design-07 screen (field actions, "Add another action report" while the
   report is not closed); cancelled → your neutral cancelled text (Q7), no step buttons.
4. Drop the client-side severity sort on Active: the server orders it now (S7-G3). Keep the "ordered by
   severity" note.

**Done when (device), signed in as a representative of `شرطة المزة 2` (unit 2):** History lists the unit's three
finished missions in the dev DB, ordered by `assigned_at`, newest first (verified 2026-12-11, test data must
stay as is):

| Position | Mission | Status | Time (UTC) | On a UTC+3 device |
|---|---|---|---|---|
| 1 | description "S7 check: reassign" (short id starts `A36F8851`) | Cancelled (reassigned to another unit) | `cancelled_at` 13:06 | 16:06 |
| 2 | description "S7 check: lifecycle" (short id starts `A36F8851`) | Completed | `completed_at` 13:05 | 16:05 |
| 3 | **#A36B5B68**, سرقة, anonymous | Completed | `completed_at` 16:56:26 | **19:56** |

#A36B5B68 opens the completed screen (design 07: one field action with one attachment, the anonymous label
only). The cancelled mission opens your neutral cancelled text with no step buttons. Times follow the device
time zone. ar/en and light/dark checked. Jest tests named FR-031 cover the two lists, paging and the cancelled detail.

### Smaller findings (not blocking S7)
- A 422 on submit shows a generic error: show the field message (e.g. `attachment`).
- The attachment size reads "0.0 MB" under 50 KB: show KB below 1 MB.
- Mission detail and completed screens: no address line or map preview (designs 03/07).
- Dev only: the "API: …" badge covers the Missions tab label.

### How to run what Track A used
- Build: `expo prebuild --platform android --no-install`, then `expo run:android --no-install --no-bundler`.
  Needs JDK 17, NDK 27.1.12297006, and CMake 4.1.2 set as `cmake.dir` in the git-ignored
  `android/local.properties` (CMake 3.22 loops on "build.ninja still dirty" with pnpm symlinks).
- Metro: `pnpm --filter mobile-field run start:api` with `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8002/api/v1`.
  `.claude/launch.json` has the entries "mobile-field (Metro, dev build)" and "api (dev DB, uploads, 8002)".
  Use the 8002 API for uploads: a plain `php -S` without `upload_tmp_dir` rejects every file with 422
  `attachment`.
- Realtime: `php artisan reverb:start` and `php artisan queue:work --queue=broadcasts,notifications,alerts,default`.

## S8 — Contract Notes for Track B (2026-12-14)

All six draft operations are implemented, contract-tested and available to authenticated citizens. By default both creates return 503 with `fallback: manual_report`. The [local demo](../ai-service/s8-expo-demo.md) enables them for its process only. No new public API change in the final audit. The internal multipart filename is fixed and Laravel discards the recording immediately after transcription.

| Operation | Contract | Backend | Tested |
|---|---|---|---|
| `createAiDraftFromText`, `createAiDraftFromAudio`, `getAiDraft`, `updateAiDraft`, `cancelAiDraft` | yes (updated S8 A1) | yes (S8 A5, 2026-12-14); both creates answer 503 + fallback while the assistant is off | yes (Pest, validated against the contract) |
| `confirmAiDraft` | yes (updated S8 A1) | yes (S8 A6, 2026-12-15) | yes (Pest, validated against the contract) |

**Contract changes (`packages/api-types` regenerated in the same commit):**
- **S8-G1:** named examples on all six operations: text and voice drafts, low confidence (type and severity `null`), edited, cancelled, confirmed 201 and replay 200, 409, 422 `report_type_required`, 422 SOS type, 422 audio, 422 `input_too_long`, 413, 503 with fallback.
- **New error code `input_too_long` (422, text create only):** `errors.input_text`; the text was rejected before any AI processing and doesn't count in the quota. Keep the text in the composer and offer the manual report. There is no published character limit (`input_text` has no `maxLength`, Q12 Blocked). Added to `API_ERROR_CODES` and to both locales in `packages/i18n`. **One line in your file `packages/mobile-auth/src/errors.ts`** (`input_too_long: null,` in `FIELD_FOR_CODE`, mapped like the other form-level codes) was added by Track A in the same commit, with the owner's approval, only so the exhaustive map keeps `tsc` green on `main`. Nothing else of yours changed. **That `null` is a placeholder, not the final mapping:** `input_too_long` is returned only by `createAiDraftFromText` (422, `errors.input_text`). Map it to the `input_text` field and show its message (`errors:input_too_long`) in the composer, keeping the full text there; never truncate it.
- **413 `payload_too_large`** on text create, update and confirm (JSON body over 32 KiB) and on audio create (body over 6 MiB). A proxy 413 may have a non-JSON body: treat **any** 413 as "too large" (S8-G2).
- **`UpdateAiDraftRequest.extracted_description` gets `maxLength: 4000`** (code points, the manual-report rule). Confirm returns 422 `errors.extracted_description` when the stored description is longer; nothing is created. Nothing is ever truncated: show the full text with the limit.
- Descriptions only (no schema change): `input_text` = source text (typed text or cleaned transcript), visible only to its author; `extracted_description` = proposed description, editable, becomes the confirmed description; `OperationsAiExtraction.extracted_description` = the confirmed description. `extracted_location_text` is text only, never a map point.
- **2026-12-15 fix (no client change):** the confirm 422 schema now uses `anyOf` for `ValidationError | Error` (was `oneOf`, which a body with `errors` matched twice). Same bodies; `packages/api-types` output unchanged.
- **`ApiError.fallback`** (S8 A9, `packages/api-client`, already on `main` locally): `'manual_report' | undefined`, read from the error body; values outside the contract enum are ignored. You can replace the status/code check in `features/ai-draft/errors.ts` with it when convenient (S8-G6).

**Behaviour you can rely on (from the contract descriptions):**
- **S8-G3:** 409 is `invalid_state_transition` (confirmed or cancelled draft).
- **S8-G4:** `null` type or severity is the only low-confidence signal; no confidence or model information anywhere.
- **S8-G5:** client timeouts text 30 s, audio 90 s, confirm 15 s; server deadlines 15 s and 60 s. A client timeout is a failure; a draft the server may have created is never shown and expires.
- **S8-G7:** multipart `is_anonymous` accepts `true`, `false`, `1`, `0`, `"true"`, `"false"`.
- **S8-G8:** a draft expires 168 h after its creation, last successful edit or first cancellation; from then on get, update, cancel and confirm return 404 even before the row is deleted. Show "draft expired". A confirmed draft never expires.
- **S8-G9:** confirm accepts `{}` or an empty body (`location` optional, the report's only map point).
- **Review screen (PC-1, P1):** show, next to the Confirm button and **before** confirmation, that the confirmed description will be shared with the operations room and the assigned field unit. Editing is optional; the text is never changed automatically. This is checked on your screen before activation.
- Quota: text and voice share the citizen report allowance with manual and SOS requests (15/hour, 45/24 hours). Only requests where AI processing ran or may have run count. Confirmation and replay use no extra slot.

### AI draft operations — what the app shows (S8 A6, 2026-12-15)

All six operations are implemented (Citizen role only; Bearer token). Outside the local demo, the default `AI_ASSISTANT_ENABLED=false` makes both creates return 503 with manual fallback. Error bodies are `{code, message, request_id}` (+ `errors` on 422, + `fallback` on 503); show `message`, or your own `errors:<code>` text, never a raw status.

**General rules for every operation:**
- **503 `ai_component_unavailable`, `fallback: "manual_report"`:** the assistant can't help right now. Open the manual report form and carry the citizen's text over (voice: nothing to carry). Don't retry automatically. No draft exists. Read it from `ApiError.fallback`.
- **404 `not_found`:** the draft doesn't exist for this citizen, belongs to someone else, or **has expired**. Show "This draft has expired or is no longer available" and go back to the start of the assistant. Don't retry.
- **429 `rate_limited`:** wait the `Retry-After` seconds; show the wait. If the citizen allowance is exhausted, switching to manual or SOS cannot bypass it. A pending draft can still be confirmed. Registration uses separate IP counters (15/hour, 45/24 hours).
- **413 `payload_too_large`** (any body, also a non-JSON 413 from a proxy): "too large". Text create: keep the text; audio: ask for a shorter recording.
- **500 `internal_error`:** generic error. A retry of a create makes a new draft (there's no idempotency key); a draft the citizen never saw is never shown and expires.
- **Expiry (G8):** a draft that isn't confirmed expires **168 hours (7 days) after its creation, its last successful edit or its first cancellation**. From that moment get, update, cancel and confirm answer **404**, even before the server deletes the row. A confirmed draft never expires. There is no list endpoint: keep the draft id while the review screen is open.
- Client timeouts: text 30 s, audio 90 s, confirm 15 s. A timeout is a failure; don't assume a draft exists.

| Operation | Success | Errors and what to show |
|---|---|---|
| `createAiDraftFromText` POST `/me/ai-drafts/text`, body `{input_text, is_anonymous?}` | **201** `AiDraft`, `status: pending_review` | 422 **`input_too_long`** (`errors.input_text`): show the message under the composer, keep the full text, offer the manual report; never cut the text. 422 `validation_failed` (`input_text` empty, a wrong type, or an unknown field): field message. 400: malformed body (a client bug). 413, 429, 503, 500: general rules |
| `createAiDraftFromAudio` POST `/me/ai-drafts/audio`, multipart `audio` + optional `is_anonymous` (`true`/`false`/`1`/`0`) | **201** `AiDraft`, `input_mode: voice`, `input_text` = cleaned transcript | 422 `validation_failed` **`errors.audio`**: not m4a/mp3/wav, over 5 MB, over 60 s, or damaged: show the message and allow a new recording. A file that couldn't be checked in time or a failed transcription is a **503**, not a 422. 400: not multipart. 413 (body over 6 MB), 429, 503, 500: general rules. Delete the local recording on every outcome |
| `getAiDraft` GET `/me/ai-drafts/{id}` | **200** `AiDraft` | 404: expired or gone (general rules) |
| `updateAiDraft` PATCH `/me/ai-drafts/{id}`, at least one of `extracted_type_id`, `extracted_severity`, `extracted_location_text` (≤ 255), `extracted_description` (≤ 4000), `is_anonymous` | **200** `AiDraft`, `status: edited`; the expiry moves to 168 h from now | 422 `validation_failed` with the field: `extracted_description` over 4000 characters (show the limit, keep the text), `extracted_type_id` unknown or SOS, `extracted_location_text` over 255, `extracted_severity`, an empty body (`errors.body`), or `input_text` (can't be edited). 409 `invalid_state_transition`: the draft is already confirmed or cancelled: reload it with GET. 404, 413: general rules |
| `cancelAiDraft` POST `/me/ai-drafts/{id}/cancel` | **200** `AiDraft`, `status: cancelled` (repeating it is also 200 and changes nothing) | 409: already confirmed. 404: general rules |
| `confirmAiDraft` POST `/me/ai-drafts/{id}/confirm`, body `{}`, empty, or `{location: {latitude, longitude}}` | **201** `{draft, report}`: draft `confirmed` with `report_id`; `report` is a `CitizenReport` (`source: ai_bot`, status `received`). **200** with the same body for a repeat: nothing new is created (safe to retry after a timeout) | 422 **`report_type_required`** (no `errors` map): ask the citizen to choose a type, then PATCH and confirm again. 422 `validation_failed` `errors.extracted_description` (stored description over 4000: shorten it with PATCH first) or `errors.extracted_type_id` (SOS). 409: the draft was cancelled. 404, 413, 429: general rules |

**Review screen (PC-1, P1):** next to the Confirm button and **before** confirming, say that the description will be shared with the operations room and the assigned field unit. Editing is optional; the app never changes the text itself. Send the device location in `confirm` if the citizen allows it: it is the report's only map point (the location text is never turned into coordinates).

**Database migration (S8 A2):**
- Track A adds the migration `2026_12_14_000001_add_s8_columns_to_ai_extractions` (3 nullable columns and 1 index on `ai_extractions`; `erd_v1.1.dbml` and `erd-explanation.md` updated).
- It is additive only: no existing column, row or table is changed or dropped, and a backfill only sets `expires_at` on non-confirmed rows (none expected).
- The new columns are internal and never appear in any API response, so they cause no contract or `api-types` change for Track B.
- After pulling, anyone running the API locally must run `php artisan migrate` in `apps/api` (and refresh the test database). Mobile apps running against Prism are not affected.
- The two creates use the off-by-default gate. Review, cancel and confirm are separate from inference.

**Action needed on your side:**
- Pull, run `/sync-track-a`, run `php artisan migrate` in `apps/api` if you run the API locally, re-run your Prism tests (`ai-drafts.prism.test.ts`, `ai-flow.prism.test.tsx`).
- **Required:** replace the placeholder `input_too_long: null` with a mapping to the `input_text` field, and show the message in the composer without truncating the text.
- Optional: use `ApiError.fallback`.

### S8 mobile integration checklist

**Graduation handoff · 2026-12-21.** Pull synchronized `main`, then run `/sync-track-a` on Track B. Shared config commit `bbab14a` adds two named exports without changing the API schema. If running Laravel locally, run `composer install` in `apps/api` to apply the updated lockfile before migrating. Use the [local Expo walkthrough](../ai-service/s8-expo-demo.md) for joint acceptance. Production remains disabled. The deployment deferral covers formal speech and production-class evidence only. Track B integration and device checks below remain pending.

Track A inspected the existing citizen flow read-only. Keep the existing text, voice, edit, cancel, confirm and manual fallback screens. Use the real API after pulling the published changes and running `/sync-track-a`. If the command detects only the new shared config and notes, the older A1 contract may already be on your baseline. Still address the following client gaps.

1. **PC-1 / P1.** In the citizen review screen, next to Confirm and visible before sending, explain in Arabic and English that the confirmed description is visible to operations and the assigned field unit. Allow edits. Hiding identity does not remove personal details typed into the description. No automatic rewriting or optional P1+ feature is requested.
2. **Text and review.** Map `input_too_long` to `input_text` in the mobile error map. Keep the full composer text and offer manual reporting on that 422. The approved limits apply to the editable description (4,000 Unicode code points) and location (255). Track A exposes `AI_DRAFT_DESCRIPTION_MAX_LENGTH` and `AI_DRAFT_LOCATION_MAX_LENGTH` from `@istigaba/config`. Count code points, including non-BMP characters correctly. Show the whole proposal, mark an overlong field before sending and handle the confirm 422 even when the proposal was unchanged. No input character cap or truncation.
3. **G5.** Set the citizen API timeouts to 30,000 ms for text, 90,000 ms for audio and 15,000 ms for confirm. The reviewed client still used 65,000 / 150,000 and the default on confirm. Do not automatically replay a timed-out create.
4. **Failure states.** Handle any HTTP 413 by status, including a proxy body with no API code. Preserve text and edits, or request a shorter recording. A 404 on a missing or expired draft must lead back to the assistant with an expired/unavailable message. Keep the existing 503 manual fallback, 429 wait and 409 refresh. Using the typed fallback property is optional.
5. **Verify.** Cover these changes with the citizen tests and Prism examples, then check the real Laravel flow on device with Track A. Verify recording cleanup, corrected descriptions, optional location, anonymity, one report on confirm and the matching private queue update. Capture the review notice before Confirm and verify both languages. Verify the assigned field unit receives the reviewed description through the existing report view. Do not display original input, confidence, model versions or anonymous identity on staff surfaces.

The demo uses Track A's Windows host with the Android emulator on that host. A separate development clone needs its own eligible local bundles for inference. No model, SYRA media, data file or secret moves through Git or the mobile client.

## S9 — Contract Notes for Track B

**2026-12-25 · FR-025, FR-009, FR-010, FR-028, NFR-004/007/011/013/022.** See [S9 decisions and evidence](../plans/S9.md) and [realtime §3.8](REALTIME_EVENTS.md#38-chatmessagecreated). Existing chat table and permissions. No migration, dependency, AI runtime or new mobile translation required by this revision. Local API reachability depends on your environment.

| Operation | Access | Contract | Backend | Tested |
|---|---|---|---|---|
| `listMyReportChatMessages` | Active Citizen, own report | Yes | Yes | Yes |
| `sendMyReportChatMessage` | Same, open only | Yes | Yes | Yes |
| `listReportChatMessages` | Active Dispatcher + `chat.use` | Yes | Yes | Yes |
| `sendOperatorChatMessage` | Same, open only | Yes | Yes | Yes |

- **G1, G4.** GET and POST `/me/reports/{reportId}/chat-messages` for citizen. Web Ops uses `/operations/reports/{reportId}/chat-messages`. History is readable after closure. GET sorts by ascending message ID, applies strict `id > after_id` before total and pagination. Page starts at 1, size defaults to 25, max 100. Gaps are normal. To catch up, read page 1 with the last successful forward GET cursor, advance and repeat until drained. Merge by ID. Older pages, event IDs and sent items never advance that cursor. Test GET 40 → missed 41 → own POST 42 → GET after 40 yields 41 and 42 once each. Queue a trailing read for hints received mid-fetch.
- **G2, G3, G8.** With `pnpm mock:api`, use UUID `7d1c2b8e-4a5b-4c6d-8e7f-90a1b2c3d4e5`. GET examples `thread`, `empty`, `afterId`. POST examples `sent` (201), `reportClosed` (409), `invalidMessage` (422), `limited` (429). Use **`Prefer: code=409, example=reportClosed`**. Code alone on citizen POST keeps the historic generic Prism fixture. Laravel returns `report_closed`. Stop composing and refresh report + thread. For `getMyReport` choose `chatAnonymous`, `closed`, `identified` or `sos`. Default anonymous fixture unchanged. Static responses do not persist.
- **G5.** POST JSON `{ "message": "…" }` only. Trim outer whitespace, keep inner spacing, 1–4000 Unicode code points, no NUL. 422 errors use `message`. Sends default to 30 attempts/minute per user/report, reads share the authenticated 120/minute budget. Respect 429 `Retry-After`. Prism 5.16 takes the first header example even with named bodies. Citizen keeps 0 by default and documents a 15-second example. Operations returns 15. Test a positive delay with a controlled client response or the real limiter.
- **G6.** Reuse the signed-in foreground connection. Authorize `private-report-chat.{reportId}` at API-origin `POST /broadcasting/auth` with the existing JWT flow. For Echo use `private(REALTIME_CHANNELS.reportChat(reportId))` and listen to `.` + `REALTIME_EVENTS.chatMessageCreated` from `@istigaba/api-client`. `ChatMessageCreatedEvent.data` has only `id` and `report_id`. Check report and event IDs. Read REST on hint, subscription success, reconnect and foreground. Refresh closure separately via the existing status event. Leave on blur, report change, logout and access loss. Keep caches session-scoped and clear them on logout or denial. No polling or chat notifications. Active sockets may receive ID hints until disconnected (S6-D8).
- **G7.** No idempotency key. On timeout, transport failure or 5xx keep the draft and reconcile by GET before any user-directed resend. Never automatically resend or collapse identical texts. Display only the citizen projection (`is_mine`, `sender_role`). No personal operator details, raw chat logs or persisted drafts. Warn about voluntary identity disclosure.

**Evidence and remaining work.** Run `php vendor/bin/pest --group=FR-025` from `apps/api` against the isolated test database. See ChatHistoryTest, SendChatMessageTest, ChatPrivacyTest, ChatEventsTest, ChatSerializationTest and ChatExamplesTest. From root run `pnpm --filter web-ops test`. With Prism running, set process-only `PRISM_URL=http://127.0.0.1:4010` and run `pnpm --filter mobile-citizen exec jest 'chat(-flow)?\.prism' --maxWorkers=2`. Both existing suites passed. Add named fixture assertions in B. For real acceptance run local Laravel, PostgreSQL, Reverb, a worker on `broadcasts` and Web Ops. Developer selects the real mobile target outside sync. Follow S9-mobile §11 with fictional reports. A verified real REST ↔ Web Ops and socket recovery. B mobile P4-RT and joint device sign-off remain open. No field or admin chat.

## S10 — Contract Notes for Track B

After publication run `/sync-track-a`. Keep P0–P2. No breaking API change, mobile dependency change or new S10/S11 migration. Run `composer install` in `apps/api` for the Carbon 3.17.0 lockfile. Local API owners start Reverb and `php artisan queue:work --queue=broadcasts,notifications,alerts,default` with the local queue connection. Use fictional data only.

| Operation | Contract | Backend | Tested |
|---|---|---|---|
| listMyAreaAlerts | Yes | Yes | Yes |
| createGeographicAlert | Yes | Yes | Yes |
| listGeographicAlerts | Yes | Yes | Yes |
| getGeographicAlert | Yes | Yes | Yes |

- G1–G4 and G7. GET /me/area-alerts is newest first with page and per_page (1–100). Use the existing notification list filtered to unread geographic alerts for the badge. Keep the approved lookup fallback. Malformed pagination returns 400. No new endpoint or mobile type required. Use `Prefer: example=areaAlerts` on this list and `Prefer: example=geographicAlert` on GET /me/notifications for the linked, fictional Prism pair. Read requests share the authenticated limit (120/min by default, 429 with Retry-After). Alerts use the existing maximum of 50,000 m.
- G5–G6, G9 and N-G6. Active users including field representatives need consent and their own recent personal fix at send (default 15 minutes inclusive). Unit GPS does not count. Radius is inclusive, maximum 50 km by default. Recheck consent and activity at delivery. No retroactive backfill. Recipient count is a snapshot, not a delivery receipt. Preserve the authored language. History follows the caller's notification even if read or subsequently out of range. Existing retention may remove read notifications older than 90 days.
- G8. Use the existing authenticated private user subscription and notification.created to refresh badge and list. geographic_alert.received also carries public alert fields and notification_id on that same channel. Reconcile by REST on reconnect, foreground and focus. Avoid double increments. No OS push. Operations consumes an ID-only alert.created hint and authorizes its own fetch. Use `REALTIME_EVENTS.geographicAlertReceived` with `GeographicAlertReceivedEvent` and `REALTIME_EVENTS.alertCreated` with `AlertCreatedEvent` from `@istigaba/api-client`. The second event is for Web Ops only. Full deployment and queue notes are in [S10](../plans/S10.md).
- **Closed on 27 December.** B fixed the separate dispatcher session in `2b8b1ae`. A independently ran the checked-in P2-10 suite on `efbc394` with Laravel, PostGIS and the real worker. All four cases passed with the shared authentication policy unchanged. Repeat the joint flow on the phone with Web Ops as sender.

**26 December baseline.** The shared client removed the manual bearer override on an empty session. Three cases failed while sending and one expected the missing notification. A separate authenticated loopback check passed delivery, newest-first pagination, mark-read decrement and the consent-off case. The API rejected unauthenticated sends.

## S11 — Contract Notes for Track B

Dispatcher Web Ops only. No mobile routes, dependencies, models, environment changes or permissions to add. The existing three operations are implemented and locally tested. Shared config and web audit labels cover report.export. The optional development API setting RATE_EXPORT_PER_HOUR defaults to 5. See [S11](../plans/S11.md) for metric and format limitations.

| Operation | Contract | Backend | Tested |
|---|---|---|---|
| getStatisticsOverview | Yes | Yes | Yes |
| getStatisticsHeatmap | Yes | Yes | Yes |
| exportReports | Yes | Yes | Yes |

## 31 December 2026 · New citizen registration and identity review

Owner approved the mobile changes in this checkout too. Sync the generated API types, i18n, config and both clients together. Existing sign-in is unchanged. The old signup payload is incompatible. Request a six-digit code over `POST /auth/registration-code` (204), then include `otp`, `id_front`, `id_back` and optionally `portrait` in `POST /auth/register`. The images are bare base64, not data URIs. Each source must be JPEG, PNG or WebP, up to 4 MiB and 16 megapixels. No automatic replay. Request and registration limits each apply per IP (15/hour and 45/day). A code lasts ten minutes with five guesses and a 60-second resend cooldown.

Use `GET /me/identity` for legacy, pending, approved or rejected. A rejected user may replace both sides with `POST /me/identity` using the current revision. A stale decision returns 409. Reporting stays enabled after registration independently of the administrator's decision. Only the authorized admin reads the document images and decides via `/admin/users/{userId}/identity`. Use `GET /operations/reports/{reportId}/citizen` for an identified report only, never for Field or anonymous reports. This returns a profile with status, optional portrait and paginated identified report history, without ID sides. Do not put this material into persistent stores, analytics or error reports.

Run the additive migration before serving the updated clients. See [S1 local verification setup](../plans/S1.md#local-verification-setup--31-december-2026) for the private SMTP test fixture and owner mail setup. No secrets or real images in tests.
