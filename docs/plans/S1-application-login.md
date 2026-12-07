# S1 follow-up — Application role checks at sign-in

Status: implemented for owner review. The owner approved the plan, OpenAPI change, and scoped `packages/mobile-auth` update on 2026-12-07. Scope is FR-002, FR-003, FR-004, NFR-006, NFR-007 and NFR-011.

## Root cause

`POST /api/v1/auth/login` is public. `LoginRequest` accepts only `email` and `password`, and `AuthController` supplies those values and the IP to `LoginAction`. After the rate limit, lockout, password and active-account checks, `IssueTokenPairAction` stores a hashed refresh token and creates the JWT. The request contract carries no application identity.

The Admin login page calls the shared web session, which stores the pair and calls `GET /api/v1/me`. When `establish()` sees a role mismatch, it calls `revokeQuietly()`, which posts to `/auth/logout`, then clears local state and raises `wrong_app_role`. Laravel revokes the refresh token and denylists the JWT. Web Ops uses the same web session. Both mobile apps use `mobile-auth`, which also checks `/me` after login and revokes mismatched issued sessions. Axios retries only eligible authenticated 401s and excludes `/auth/login` from refresh. The route guard redirects signed-out users.

## Proposed contract and rollout

Add an optional `application` enum to the JSON login body. Laravel resolves the user's single stored role and compares it with the following mapping after credential and active-account checks. The submitted value identifies which application the user intends to enter.

| Application value | Allowed role |
| --- | --- |
| `web-admin` | System Administrator |
| `web-ops` | Dispatcher |
| `mobile-citizen` | Citizen |
| `mobile-field` | Field Unit Representative |

- Active accounts with verified credentials that fail the mapping receive 403 `account_not_allowed_for_application` using the existing top-level `{code, message, request_id}` envelope. No JWT or refresh-token record is created. Unknown email and wrong password remain indistinguishable 401s for a valid login request. Verified disabled accounts retain 403 `account_deactivated`.
- If supplied, an unrecognized, empty or null application is a 422 validation error. Omission preserves existing platform login for previously released clients. As a result, role-at-login enforcement applies when the request supplies `application`. Retiring omission requires a separate rollout decision after old clients migrate.
- The successful `TokenPair` shape, refresh rotation, explicit logout, and protected route role and permission checks continue to apply. `/me` remains the current-user endpoint. Web clients keep their post-issuance role check for restored sessions and any session that actually received a token. A login 403 reaches the form before token handling or `/me`.
- Track A wires both web clients to the enum and updates OpenAPI, generated types, the error catalog, Arabic and English messages, and Track B contract notes. The approved `packages/mobile-auth` exception covers auth wiring, the exhaustive error mapping, and relevant tests. The rebuilt mobile clients derive the fixed identifier from their existing per-app configuration.

## Implementation and verification

1. Write failing Pest coverage against the proposed role matrix and verify that rejected requests leave refresh-token rows untouched. Cover indistinguishable 401s, disabled accounts, omitted and invalid identifiers, and all four allowed pairings. Implement the mapping with the Identity module's `Role` constants, update `LoginRequest`, `AuthController` and `LoginAction`, and add the localized domain exception. Update `docs/api/openapi.yaml`, regenerate `packages/api-types`, and classify the new code in the client catalog and localization resources.
2. Write failing shared web session and Admin form tests for the submitted identity, localized 401 and role-specific 403, no credential persistence or follow-up requests on rejection, and navigation after successful sign-in. Wire `packages/web-ui/src/auth/session.ts`, the Admin and Ops `src/lib/api.ts` files, and related tests. Check session bootstrap, refresh, explicit logout and protected access. Coordinate the mobile auth package changes and verify mobile client regressions.
3. Run the per-app gates, including PHP and JS test suites, privacy, contract validation, OpenAPI lint, generated type drift and schema drift. Use a disposable PostgreSQL/PostGIS test database for Laravel tests and browser fixtures. In Chrome DevTools, verify the Web Admin Citizen rejection, invalid credentials, and administrator success. Verify legitimate Ops, Citizen and Field sign-ins and record which applications were exercised through a running client. Record only statuses, endpoint sequence, UI results, token-field presence and refresh-row counts. Update `docs/progress.md` and `docs/api/CONTRACT_NOTES_TRACK_B.md` with observed results.

The [Track A progress log](../progress.md#s1-follow-up--application-role-checks-at-sign-in-2026-12-07) records the automated and runtime evidence.
