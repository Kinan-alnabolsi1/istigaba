# Progress

## Current slice

**S0 Foundation**: complete. Verified locally and green in GitHub Actions (2026-11-26). Only open item: the local dev database reset (see Blockers).

## Done (S0)

- Plan `docs/plans/S0.md` approved with owner decisions B1–B8 and Q1–Q4.
- Reference docs copied byte-identical into `docs/` (B1).
- Root tooling: pnpm 12 workspace + catalogs, Node 26.13.1 pins, LF line endings, editorconfig, Prettier, base tsconfig, root scripts, `pnpm doctor`.
- `packages/api-types` generated from the unchanged `openapi.yaml`; `packages/api-client` (typed Axios with Bearer, Accept-Language, Idempotency-Key, single-flight refresh + queued retry, error normalisation); `packages/i18n`; `packages/config` (tokens + generated web CSS + NativeWind preset); `packages/web-ui` (shadcn Button, theme/language stores, inline head script, CSP plugin, switchers); `packages/ui` (NativeWind v4 ThemeProvider, tokens, Text/Num).
- `apps/api`: Laravel 13 with 10 module skeletons, architecture tests, request id, error envelope with contract codes in ar/en, locale, security headers, CORS, JSON logs with redaction, `/health` (B5), local-only Telescope; base migrations for all 19 DBML tables; DB setup script; schema-drift check.
- `apps/ai-service`: FastAPI skeleton (health, X-Internal-Key protected-router factory, request id, allowlist-only JSON logging), hashed locks, committed OpenAPI snapshot.
- `apps/web-ops`, `apps/web-admin`: Vite shells with the structures from their CLAUDE.md; verified in the browser in ar/en and Light/Dark.
- `apps/mobile-citizen`, `apps/mobile-field`: Expo 57 shells with the structures from their CLAUDE.md; Android JS bundles export.
- ESLint boundary/frontend rules proven by fixtures; traceability script + `docs/traceability/implemented.json`; Redocly lint; gitleaks config; GitHub Actions `ci.yml`.

## Next

- S1 Identity: write `docs/plans/S1.md` (FR-001..004) for approval.

## Blockers

- None for code. One pending owner action: approve `migrate:fresh` on the local **dev** database `istigaba`. It was migrated before the timestamp-precision fix, so its timestamps are `timestamp(0)`. It holds no data; the test database is correct.

## Open decisions

- Framework tables (`cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `migrations`) are allowlisted in the drift check (B2). Telescope's tables exist only in the local dev DB: its migration is loaded from the package when `APP_ENV=local`.
- GIST indexes on geography columns: deferred to S10 (B7).
- `report_types` category for "SOS عام": still open (seed-proposal.md), needed in S2.
- Contract quality (no change made, `openapi.yaml` is frozen). Redocly reports 18 `no-invalid-media-type-examples` warnings:
  - examples for `GET /field/assignments/{assignmentId}` and `POST .../assignments/active/reassign` lack required properties;
  - a `discriminator` on the boolean `is_anonymous` (operations report schemas) is invalid for OpenAPI discriminators.
  - Prism serves these examples, so the mock returns them as written. An owner-approved contract fix is needed before S3/S7 screens rely on them.
- Placeholder app identifiers `example.istigaba.citizen` / `example.istigaba.field` in `app.json`: the real bundle ids are needed before the first EAS build (S3).
- `GET /report-types` and `GET /settings/public` require a bearer token in the contract (global `bearerAuth`), so the `Public` resource prefix (Q1) means "reads for every authenticated role", not anonymous access.

## Deviations from the S0 plan (all minor)

- pnpm settings live in `pnpm-workspace.yaml` instead of `.npmrc` (pnpm ≥ 11).
- A wrong HTTP method returns 404 `not_found` (the contract defines no 405 code).
- Dev DB precision: Laravel's `timestampTz` defaults to precision 0; `Schema::defaultTimePrecision(null)` makes it match DBML `timestamptz`. The drift check caught this.
- The test-DB guard lives in `TestCase::refreshApplication()`: trait methods override parent methods, so `beforeRefreshingDatabase()` was not usable.
- Web theme/language stores, the head script and the CSP plugin are shared from `packages/web-ui` instead of being duplicated per app. The CSP meta is inserted right after `<meta charset>`.
- React: web apps use 19.2.9 (react-router 8.5 peer); mobile keeps Expo's 19.2.3.
- `react-native-css-interop` is a direct dependency of the mobile apps (Metro under pnpm isolated installs); no hoisting was needed (R4).
- ai-service tests were written right after the code instead of before it. Their bite was proven by mutating the log formatter (NFR-014 tests went red).
- The CI commit-message check (optional in the plan) was not added: the three pre-S0 commits on `main` carry no IDs.

## Verification log

| Date | Command | Result |
|---|---|---|
| 2026-11-26 | `pnpm doctor` | All toolchain checks ok (PHP 8.4.22 via Herd after `source ~/.bashrc`) |
| 2026-11-26 | `composer test` (apps/api) | 112/112 passed (Architecture 76, Feature/Unit, Database incl. eloquent-spatial on PostGIS 3.7, Contract spike, Privacy placeholder) |
| 2026-11-26 | Architecture rules bite | 6 deliberately violating classes produced 6 red rules; removed, back to green |
| 2026-11-26 | `composer lint -- --test`, `composer analyse` | Pint ok; Larastan level 6: 0 errors |
| 2026-11-26 | `pnpm schema:drift` | No drift: 19 tables, 8 enums (it first caught `timestamp(0)`, now fixed) |
| 2026-11-26 | `pnpm test` | 108 JS tests passed (root scripts + ESLint fixtures 37, packages 55, web 6, mobile 10) |
| 2026-11-26 | `pnpm lint`, `pnpm typecheck` | Clean |
| 2026-11-26 | `pnpm test:ai`, ruff, mypy strict | 22 passed; clean. NFR-014 tests proven by mutation |
| 2026-11-26 | `pnpm traceability` | 61 SRS IDs; S0 NFR-008/012/014/021/022 each covered |
| 2026-11-26 | `pnpm openapi:lint` | Valid, 0 errors, 18 warnings (see Open decisions) |
| 2026-11-26 | `pnpm api-types:check`, `pnpm tokens:check`, AI snapshot | Current |
| 2026-11-26 | Web builds; built CSP | Both build; CSP meta right after charset (byte 56); inline script hash matches |
| 2026-11-26 | Browser (web-ops, web-admin) | ar/RTL and en/LTR, Light and Dark, admin chrome override, only `istigaba-theme`/`istigaba-lang` in storage, no console errors |
| 2026-11-26 | `expo export --platform android` (both apps) | Exported (Hermes bundle ~4.1 MB); native EAS builds not part of S0 |
| 2026-11-26 | Audits | composer: none; pip-audit: none; pnpm: 0 high after overrides (1 dev-only high ignored, 2 moderate) |
| 2026-11-26 | Prism `pnpm mock:api` | Serves at root (no `/api/v1`); bearer-protected examples returned |
| 2026-11-26 | GitHub Actions run 45719398255 (`c8cff40`) | JS, API (incl. schema drift on `postgis/postgis:18-3.7`) and AI green; secret scan flagged the dummy ai-service test key |
| 2026-11-26 | gitleaks 8.30.1 locally (checksum-verified) | Finding located and reviewed: test key in `apps/ai-service/tests/conftest.py` (not a secret). Tests now generate the key at runtime; historical fingerprint in `.gitleaksignore`. History and tree: no leaks |
| 2026-11-26 | GitHub Actions run 45720158785 (`b7442ed`) | **All 4 jobs green** (Secret scan, JS, API, AI): https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/45720158785 |

---

# S1 Identity (FR-001..FR-004), Track A — 2026-11-27

**Status: complete on Track A** (plan `docs/plans/S1.md`, approved with Q1–Q7). Pushed at Checkpoint 1 (`0c44255`) and Checkpoint 2 (`31a8248`); Checkpoint 3 (web) committed locally, push pending owner confirmation.

## Done (S1)

- **Contract** (`a9c4941`, owner-approved §9): login 401 `invalid_credentials`, 403 `account_deactivated`, 429 `rate_limited|account_locked`; refresh 401; 409 `email_taken|phone_taken` on register/profile/createUser/updateUser; E.164 on every writable `phone`; logout and consent texts. `packages/api-types` regenerated in the same commit.
- **api-client** (`2376951`): no refresh on public auth calls or token-less requests (`noRefreshPaths`), offline refresh keeps the session, 204 typed `void`, `isApiError`, `ApiErrorCode`.
- **i18n**: S1 error codes (`0c44255`); `auth`, `profile`, `password`, `validation` namespaces with full Arabic plural forms (Checkpoint 3).
- **api** (`4a37aa5`, `31a8248`): jwt-auth 2.10.0; register (Citizen only), login (any role), refresh rotation with reuse detection, logout `jti` denylist, lockout (5 failures / 15 min per email and per IP, audited without PII), `/me`, profile, password (revokes all sessions), location consent (D-15) and `PUT /me/location`, `role`/`permission` middleware (also rejects deactivated users), admin roles/permissions API (audited), RBAC seeders (20 D-34 codes = contract) and first admin from env, Argon2id, named rate limiters, ar/en validation messages, minimal append-only Audit writer.
- **web** (Checkpoint 3): `@istigaba/web-ui` primitives (Input, Label, Card, Alert, TextField, PasswordField), `@istigaba/web-ui/auth` (session factory: access token in memory, refresh token in `sessionStorage`, single-flight refresh/bootstrap, reject-and-log-out on a role mismatch; Login/Profile/ChangePassword forms with RHF + Zod). web-ops (Dispatcher) and web-admin (System Administrator): `/login`, guarded routes, `/profile`, `/profile/password`, header account menu. ESLint: `sessionStorage` banned in apps; inside web-ui only `auth/token-storage.ts` (refresh token) and `theme/storage.ts` (preferences) touch storage.
- `docs/traceability/implemented.json`: S1 = FR-001..004, NFR-006, NFR-007, NFR-010, NFR-011. FR-027 is only partly done (consent + location write) and is not declared.

## Next

- Push Checkpoint 3 and tell Track B (shared `@istigaba/web-ui` is web-only; i18n namespaces added).
- S2 Administration (FR-034..036): write `docs/plans/S2.md` for approval. The web-admin role/permission editor UI belongs there (S1 shipped the API only).

## Blockers

- None for code. Still pending from S0: owner approval for `migrate:fresh` on the local **dev** DB `istigaba`. After it: set `JWT_SECRET` (`php artisan jwt:secret`) and `ADMIN_*` in `apps/api/.env`, then `php artisan db:seed`.

## Open decisions

- **Q8**: `PUT /me/location` enforces 10/min but the contract lists no 429 for it (`CLAUDE.md` §10: ask before adding). The 429 test checks the envelope only.
- Reuse detection: a duplicated browser tab (copied `sessionStorage`) or a lost refresh response makes the next refresh look like reuse and signs that user out everywhere (safe; documented in S1.md R1).

## Deviations from the S1 plan

- Route-authorization test lives in `tests/Feature/Security` (needs the booted app; the Architecture suite runs without it).
- Architecture rule "DB facade only in Actions/Queries/Support" now also allows `Database\Seeders` and `Database\Factories`.
- `IdentitySeeder` grants role → permission pairs only for codes it creates, so a re-seed never re-grants a pair an admin removed (the plan said "insert missing pairs", which would have undone audited admin changes).
- The login/profile/password forms live in `@istigaba/web-ui/auth` (shared by both consoles) instead of being duplicated per app; each app keeps routing and data wiring. `@hookform/resolvers` pinned to 7.0.6 (newest ≥ 2 weeks old) in the pnpm catalog; `axios-mock-adapter` moved into the catalog.
- No `UserPolicy`: `/me*` always acts on the token's own user, so the policy would have no decision to make. `RolePolicy` guards `replaceRolePermissions` behind the middleware.

## Bugs found and fixed during S1

- jwt-auth `show_black_list_exception=false` silently disables the blacklist check itself (not just the message): kept `true`.
- PostgreSQL session timezone was the server's local offset while the app is UTC: naive timestamps were stored 3 h off. `config/database.php` pins `timezone = UTC`.
- React StrictMode ran the session bootstrap twice, presenting the same refresh token twice, which the API (correctly) treated as reuse and revoked every session. Bootstrap and the session's refresh are now single-flight (test added first).

## Verification log (S1)

| Date | Command | Result |
|---|---|---|
| 2026-11-27 | `composer test` (apps/api) | 220/220 (S1 suites red first, then green) |
| 2026-11-27 | `composer lint -- --test`, `composer analyse` | Pint ok; Larastan level 6: 0 errors |
| 2026-11-27 | Bite checks | Seeder map mutation → 2 red; route test with a missing `permission:` / `throttle:` → red; web role-gate mutation → red |
| 2026-11-27 | curl smoke vs `php -S` (test DB) | register 201/409/422, login 401/200, `/me` 200, admin 403/200, rotation, reuse → family revoked, logout → access token 401, lockout 429 `Retry-After: 899` |
| 2026-11-27 | `pnpm schema:drift`, `pnpm openapi:lint`, `pnpm api-types:check`, `pnpm traceability` | No drift; valid (18 known warnings); current; S1 IDs covered |
| 2026-11-27 | `pnpm lint`, `pnpm typecheck`, `pnpm test` | Clean; api-client 27, i18n 7, web-ui 54, web-ops 14, web-admin 14, mobile 5+5, root 40 |
| 2026-11-27 | Web builds, `pnpm audit --audit-level high` | Both build; audit unchanged (2 moderate, 1 ignored high) |
| 2026-11-27 | Browser vs real API (web-ops on :5183, web-admin on :5174) | Wrong password → localized 401, no refresh; Citizen in web-ops / Dispatcher in web-admin → rejected and `logout` 204; login → name in header; reload → exactly one refresh; profile 409 on field; password change → new pair; sign out → old refresh token 401; ar/RTL + en/LTR, Light + Dark; storage: `istigaba-theme`/`istigaba-lang` in localStorage, only `istigaba-refresh` in sessionStorage |
| 2026-11-27 | GitHub Actions run 46019755161 (`0c44255`) | All 4 jobs green |
| 2026-11-27 | GitHub Actions run 46025221169 (`31a8248`) | All 4 jobs green |

---

# Track A → Track B sync workflow (tooling) — 2026-12-02

**Status: implemented in worktree branch `claude/track-a-sync-workflow-5bf965`, not committed** (plan `docs/plans/track-sync.md`, owner decisions D1–D4).

## Done

- `@istigaba/api-client`: `API_ERROR_CODES` / `ApiErrorCode` / `isApiErrorCode` (29 codes: 23 from `openapi.yaml`, 4 only in `STATE_TRANSITIONS.md`, 2 client). Drift test `scripts/error-codes/lib.test.mjs` against both docs and `apps/api/lang/*/errors.php`.
- `@istigaba/i18n`: ar/en messages for the 11 added codes; `packages/web-ui/test/error-codes.test.ts` fails typecheck/test on any untranslated code.
- `@istigaba/config`: `PHONE_E164_PATTERN`, `PHONE_MAX_LENGTH`, `PASSWORD_MIN_LENGTH`, `FULL_NAME_MAX_LENGTH`, `EMAIL_MAX_LENGTH`, `isE164Phone`, pinned to `openapi.yaml` by test; `web-ui` auth schemas use them.
- `docs/api/CONTRACT_NOTES_TRACK_B.md` (S1 section with per-operation status), `docs/engineering/TRACK_SYNC.md`, `docs/engineering/API_ENVIRONMENTS.md`.
- `/sync-track-a` (`.claude/commands/sync-track-a.md`), SessionStart hook (`.claude/settings.json` → `scripts/track-sync/cli.mjs hook`, Track B only), `pnpm sync:status`, `pnpm sync:mark`.
- `pnpm mock:api:lan`, `pnpm dev:api:lan`, `pnpm dev:web-ops:mock`, `pnpm dev:web-admin:mock` (Vite `--mode mock`, `VITE_MOCK_API_BASE_URL`).

## Next

- Commit in the four commits listed in the plan, push, tell Track B (handoff prompt in the session).

## Open decisions

- Resolved (owner, 2026-12-02): i18n `validation.passwordMin` keeps the literal "8" in ar/en. Switch to interpolation only if the rule ever becomes configurable.
- Resolved (owner, 2026-12-02): `openapi.yaml` `/me/password` 429 now documents `account_locked` beside `rate_limited`. This was already confirmed by S1 Q4, `ChangeMyPasswordAction` and `PasswordTest` (contract-validated). `packages/api-types` was regenerated in the same commit.

## Verification log

| Date | Command | Result |
|---|---|---|
| 2026-12-02 | `pnpm lint`, `pnpm typecheck` | Clean (10 workspaces) |
| 2026-12-02 | `pnpm test` | root 57, api-client 30, config 14, i18n 7, web-ui 59, web-ops 14, web-admin 14, mobile 5+5 |
| 2026-12-02 | Bite checks | catalog missing / invented code → drift test red; untranslated code → web-ui tsc red; en key removed → i18n red; password min 10 → config red; restored |
| 2026-12-02 | `pnpm openapi:lint`, `pnpm api-types:check`, `pnpm traceability` | Valid (18 known warnings); current; pass |
| 2026-12-02 | `vite build --mode mock` vs default (web-ops, real URL in env) | mock: bundle + CSP use :4010 only; default: :8000 only |
| 2026-12-02 | Browser: `pnpm mock:api` + `dev:web-admin:mock` | Terminal "API target: Prism mock http://127.0.0.1:4010"; login → /me → logout all to :4010 |
| 2026-12-02 | `composer test` (apps/api, after the `/me/password` 429 contract change) | 220/220 passed, 2454 assertions (PasswordTest asserts `account_locked` against the contract) |
| 2026-12-02 | `cli.mjs` in a scratch clone | Track unknown/A silent; Track B no-baseline notice once per HEAD; change notice groups areas; status/mark round-trip |

---

# S1 design fix (web, Track A) — 2026-12-03

**Status: implemented locally, push pending owner confirmation.** Plan and owner decisions: `docs/plans/S1-design-fix.md`. Visual changes only (no behaviour, API, contract or route change).

## Done

- `lucide-react` 1.75.0 pinned in `catalog:web` and recorded in `docs/engineering/VERSIONS.md`.
- `packages/config`: the DESIGN_TOKENS §8 base layer is generated into `css/theme.web.css` (body 14 px, 2 px focus outline with 2 px offset, placeholder, `.num` / `.code`, reduced motion). No token value changed. `pnpm tokens:check` produces no diff.
- `packages/i18n`: new `web` namespace with the console copy from the PDFs. No existing key or value changed (mobile reads many shared keys). English name **Istigaba**; `tooling/brand-name.test.mjs` fails on the retired spelling in `apps/` or `packages/`.
- `packages/web-ui`:
  - Input, Button, Card and Label per §8.1.
  - Password eye toggle inside the field (Eye/EyeOff, 40x40).
  - Theme radio group (Monitor/Sun/Moon) and the short "عربي / EN" language toggle.
  - `BrandMark`, `AuthLayout`, `AppShell` and `UserBlock`.
  - `LoginForm` with the design copy.
- `apps/web-ops` and `apps/web-admin`:
  - login in the split frame;
  - signed-in pages in the shell, with a 228 px sidebar, user block and 60 px top bar;
  - `data-app` on `<html>`;
  - favicons.

## Open items

- **Brand mark:** the web uses the mobile PNG (raster), copied from `033bf53`. A vector original has been requested from Track B. Follow-up: replace it with an SVG when available (one file: `packages/web-ui/src/components/brand-mark.tsx` plus the asset).
- **No design, needs review:** `/profile`, `/profile/password`, and all dark-mode screens.
- `tw-animate-css` is deferred to S2 (first dialogs).
- The `BrandMark` tile uses `--text-on-chrome` as its constant white (`#FFFFFF` in both modes). The token doc has no dedicated "always white" token.

## Remaining differences against the designs (per screen)

| Screen | Difference | Why |
|---|---|---|
| Login (Ops p01/p12, Admin p01/p13) | Brand mark is the mobile PNG on a white tile (PDF: white pulse on navy tile) | Owner decision |
| Login | Extra brand mark above the form title | Owner asked for the mark in the form header |
| Login | Theme radio group next to the language toggle | Owner decision (CLAUDE.md §9 requires system/light/dark) |
| Login | Eye toggle inside the password field | Owner decision (accessibility) |
| Login | English brand name "Istigaba" (PDF: old spelling) | DESIGN_TOKENS §1 |
| Login, below 1024 px | Hero is a compact band above the form; description and access note hidden | The PDFs only show desktop |
| Shell (Ops p02/p13, Admin p02/p14) | No navigation items | They arrive with S2/S3 screens |
| Shell | No live indicator or notification bell in the top bar | S6 |
| Shell | No "منطقة محظورة" (restricted area) section in the admin sidebar | S4 (identity reveal) |
| Shell | Theme control in the top bar | Owner decision |
| Profile, password | No design frame | Needs review |
| All, dark | No design frame; token dark values | Needs review |

## Verification log

| Date | Command | Result |
|---|---|---|
| 2026-12-03 | Brand mark | Mobile PNG copied byte-identical (sha256 `c1ff84ef…`); PDF pages confirmed raster-only (pdf.js operator list: one image, no paths) |
| 2026-12-03 | `pnpm lint` | Clean |
| 2026-12-03 | `pnpm -r --workspace-concurrency=1 typecheck` / `test` + root vitest | 0 type errors. Tests: config 17, i18n 8, api-client 30, mobile-auth 41 (+16 skipped), web-ui 71, mobile-citizen 33, mobile-field 22, web-ops 15, web-admin 15, root 58 |
| 2026-12-03 | Parallel `pnpm typecheck` / `pnpm test` on this Windows machine | Flaky: `packages/ui` / `mobile-*` time out or miss modules under load. Each passes alone and sequentially; `main` CI is green with the same Track B code |
| 2026-12-03 | `pnpm tokens:check`, `api-types:check`, `traceability`, both web builds, `pnpm audit --audit-level high` | No diff; current; covered; build; no high (3 moderate, 1 ignored) |
| 2026-12-03 | `tooling/brand-name.test.mjs` bite check | Red with a planted file containing the old spelling; green after removal |
| 2026-12-03 | Browser, real API (test DB) | web-ops and web-admin login in ar/RTL light and en/LTR dark, compared with PDF p01/p12/p13; Dispatcher and Admin shells in light and dark; profile and password pages; 375 px login with no horizontal scroll. Found and fixed: the eye button sat over the text on an LTR password input in an RTL page, and the hero band stretched on phones |

---

# Design PNGs and S1 login re-check (web, Track A): 2026-12-03

**Status: committed locally, not pushed.**

## Done

- The design exports are now `docs/design/web-ops/` (11 screens) and `docs/design/web-admin/` (12 screens), named `<NN>-<slug>.<en|ar>.png`. There is a per-app `INDEX.md` (screen, route/feature, slice) and a `docs/design/README.md`. Rules are in root `CLAUDE.md` §9 "UI design references", with a pointer in each web app's CLAUDE.md. The PDFs are no longer read.
- `docs/plans/S1-design-fix.md` §0 maps the old PDF page numbers to the PNG files.
- web-ops login was re-compared with `01-login.{ar,en}.png` at 1440 × 900 (PNGs are 2×). It was checked in ar/RTL and en/LTR in light mode, and in en/LTR in dark mode (token values; no dark PNG).

## Decision

- **Login control heights stay at the token values (owner, 2026-12-03).** `01-login` draws the inputs at about 48 px and the button at about 52 px. DESIGN_TOKENS §8.1 says `h-10` (40 px), and the S2 table filters in `web-admin/02-user-management` are 40 px. We keep 40 px; the PNG sizes are not used.

## Login differences against the PNGs

| Item | PNG | App | Status |
|---|---|---|---|
| Split, hero padding, hero heading 40/700, form heading 26/700, footer position | — | Match | OK |
| Form width | en 400 px (ar ~429 px, export quirk) | 400 px | OK (en is the layout reference) |
| Input / button height | ~48 / ~52 px | 40 / 40 px | Kept: token values (decision above) |
| Language toggle | 148 × 38 px, 24 px from top, 48 px from the side | 114 × 36 px, 16 / 20 px | Open: shares the corner with the theme control (owner decision C4); not changed |
| Form heading position | y ≈ 271 px | y ≈ 311 px | Brand mark above the form (owner decision) |
| Brand tile | 48 px pulse tile | 34 px mobile PNG mark | Owner decision (brand mark) |
| Dark mode | No page | Token dark values; computed input `#131C2B`, primary `#8AB4F8` | Needs review (no design) |

## Not verified

- **Signed-in shells against `02-*.png`.** The dev server on :5173 used the real API, and there was no Dispatcher or Admin test account. The Prism mock's example `/auth/login` user has neither role, so the role guard correctly refused it in both apps. The shells were last compared against the same frames in the PDFs (entry above).
- web-admin login was not re-measured. It renders the same `AuthLayout`/`LoginForm`, and a visual check in en/light showed the same structure.

---

# S2 Administration, Part A (Track A): 2026-12-04

**Status: committed locally, not pushed.** Plan: `docs/plans/S2.md` (revision 3, approved 2026-12-03).

## Done

- **A0 (contract, shared packages):**
  - 409 `cannot_modify_self` and `report_type_taken`; no-op deactivate/reactivate return `invalid_state_transition`.
  - `StaffRef` wording.
  - Password `maxLength` 128 on register, createUser and change password (not login).
  - Same commit: `api-types` regenerated, catalog, API lang, i18n, `PASSWORD_MAX_LENGTH`, web-ui `.max()`, and the "S2 A0: actions for Track B" notes.
  - One Track B file (`packages/mobile-auth/src/errors.ts`) was touched for typecheck only, with owner approval.
- **Password policy:**
  - `PasswordRules` (8–128, length only) is used by register, change password and createUser.
  - Login refuses a password over 128 characters with 401 `invalid_credentials`, before hashing and counted toward the lockout.
  - Tests pin that passwords keep leading and trailing spaces. S1's `trimStrings(except: ['new_password'])` was already correct.
- **Audit:**
  - `AuditAction` enum (13 actions).
  - Citizen-actor guard: only `user.*` and `auth.*` actions accept a Citizen actor; any other refuses and rolls back.
  - `AuditLog` refuses update/delete per row and in bulk (`AppendOnlyBuilder`).
- **FR-034 user management:**
  - `listUsers`, `getUser`, `createUser`, `updateUser`, `deactivateUser`, `reactivateUser`.
  - Field-unit rule on the resulting state (422).
  - Own role/unit change or own deactivation: 409 `cannot_modify_self`.
  - Role/unit change and deactivation revoke refresh tokens.
  - Audit rows `user.create`, `user.update`, `user.disable`, `user.enable` with no email, phone or password values.
- **RBAC checks:**
  - Every route permission is seeded for every role that route allows.
  - The re-seed test covers `field_unit.manage`, `role.manage` and `user.manage` removals (D-08).
  - Recovery runbook `docs/engineering/RBAC_RECOVERY.md` (SQL checked on the test DB in a rolled-back transaction).

## Execution notes (differences from the plan text)

- **Invalid list query values are 400 `malformed_request`, not 422.** `listUsers`, `listFieldUnits` and `listAuditLogs` document 400 ("malformed query string") and no 422, so the contract wins. The plan text is corrected.
- **Email lower-casing and race-safe 409s were already in S1** (register, login, profile update), so the plan's "existing data" step needed no code. createUser/updateUser reuse it.
- `listUsers` orders oldest first (`created_at`, then `id`), as on design page 02. The contract does not specify an order.
- `AppendOnlyBuilder` lives in `app/Support/Database`, because the architecture test allows only models in `Models/`.

## Next

- Owner: approve the push of Part A. Then notify Track B (two new codes; `mobile-auth` register and change-password schemas need `.max(PASSWORD_MAX_LENGTH)`).
- Part B-1: report types, settings, public settings, seeds.

## Verification log

| Date | Command | Result |
|---|---|---|
| 2026-12-04 | `composer test` | 292/292, 2767 assertions |
| 2026-12-04 | `composer lint`, `composer analyse` | Pint passed; Larastan 0 errors |
| 2026-12-04 | A0: `pnpm lint` (ESLint), `pnpm openapi:lint`, `pnpm api-types:check`, `pnpm traceability`, `pnpm schema:drift` | Clean; valid (18 known warnings); current; pass; no drift |
| 2026-12-04 | A0: typecheck per workspace | 0 errors everywhere except the 3 pre-existing expo-router route-type errors in `mobile-citizen`; `mobile-auth` 0 |
| 2026-12-04 | A0: tests per workspace | root 58, config 18, i18n 8, api-client 30, mobile-auth 41 (+16 skipped), web-ui 76, mobile-citizen 33, mobile-field 22, web-admin 15, web-ops 15 |
| 2026-12-04 | Bite checks | drift test red with the codes in the contract only; web-ui/config tests red before `PASSWORD_MAX_LENGTH`; route-authorization test red with `permission:user.manage` removed |
| 2026-12-04 | `pnpm lint` noise | `.claude/worktrees/*` (gitignored copies from old sessions) make the root ESLint/Prettier run fail locally; the repo itself is clean. Not in CI |

---

# S2 Administration, Part B-1 (Track A): 2026-12-04

**Status: committed locally, not pushed.** Part A was pushed on 2026-12-04 (`8864da7`).

## Done

- **`@istigaba/config` `FIELD_UNIT_TYPES`:** the four DBML unit types, pinned to the DBML note by test.
- **Report types (FR-008, FR-036):**
  - `listReportTypes`: `manual_report` hides `SOS عام`; `purpose=all` is Dispatcher/Admin only (403 for others); an unknown purpose is 422; code-point order (category, name).
  - `createReportType` / `updateReportType`:
    - text stored trimmed with whitespace collapsed (`Normalize::singleLine`), and maxLength checked after that;
    - reserved SOS name compared with `Normalize::key` (NFKC, no format marks or tatweel, no whitespace, case-folded): 409 `protected_report_type`;
    - the SOS type keeps its name and category, while its authority stays editable;
    - duplicates (also DB-raised) are 409 `report_type_taken`;
    - audited `report_type.create` / `report_type.update`.
- **Settings (FR-036, FR-006, D-12):**
  - `listSettings` with the `updated_by` StaffRef.
  - `updateSetting` takes a canonical integer string within the Q10 ranges (3–30 / 1–1440 / 100–50000). An unknown key is 404. Audited `setting.update` with old and new value.
  - `getPublicSettings` returns `{sos_cancel_timeout_seconds: int}` only.
- **Seeds:**
  - `ReportTypeSeeder` (13 types; never recreates a renamed type; restores only a missing SOS type);
  - `SystemSettingSeeder` (insert-if-absent);
  - `DemoSeeder` (dev only; refuses production; skips without `DEMO_USER_PASSWORD` of 8+ characters);
  - `DatabaseSeeder` runs the demo seeder only in `local`;
  - `DEMO_USER_PASSWORD` documented in `.env.example`.
- **Cross-module:** Identity `GetUserAccessAction` lets Reporting check the caller's role for `purpose=all` without importing Identity internals.
- **Docs:**
  - `CONTRACT_NOTES_TRACK_B.md` "S2 B-1" section;
  - demo accounts in `API_ENVIRONMENTS.md`;
  - the seed commands in `apps/api/CLAUDE.md`.

## Execution notes

- `Normalize::key()` removes all whitespace instead of collapsing it. The owner's required case `"SOS‏عام"` has a bidi mark as its only separator, so collapsing could not match it. Side effect: names differing only by spaces count as duplicates.
- Shared request normalization is an abstract `ReportTypeTextRequest` (not a trait), because the architecture test allows only FormRequests in `Http/Requests`.
- The demo seeder was verified by tests on the test database only. It was not run on the local dev DB, which still needs the pending `migrate:fresh` approval from S0.

## Next

- Owner: approve the push of B-1, then send the Track B notice: `GET /report-types`, `GET /settings/public`, the seed data, `FIELD_UNIT_TYPES` and the demo accounts.
- Part B-2: field units, `listFieldUnits`, audit-log read, audit coverage test, S2 privacy tests.

## Verification log

| Date | Command | Result |
|---|---|---|
| 2026-12-04 | `composer test` | 388/388, 3074 assertions |
| 2026-12-04 | `composer lint`, `composer analyse` | Pint passed; Larastan 0 errors |
| 2026-12-04 | `@istigaba/config` vitest + typecheck | 20 passed; 0 type errors |
| 2026-12-04 | Bite check | reserved-name check disabled: 8 of 36 report-type tests red; file restored byte-identical, 36/36 |

---

# S2 Administration, Part B-2 (Track A): 2026-12-04

**Status: committed locally, not pushed.** B-1 was pushed on 2026-12-04 (`450264b`).

## Done

- **Field units (FR-021, D-37):**
  - `listFieldUnits` for Dispatcher/Admin with `field_unit.view`: filters `availability` and `unit_type`; an unknown availability is 400.
  - `createFieldUnit` / `updateFieldUnit` with `field_unit.manage`:
    - name and type stored trimmed and collapsed;
    - availability defaults to `available`;
    - a location sets `location_updated_at`, and GeoPoint rules apply (range, no extra keys, not null);
    - any contract-valid `unit_type` is accepted (Q13);
    - no delete route.
  - Audited `field_unit.create` (`has_location`) and `field_unit.update` (changed fields; location only as `location_changed`, no coordinates).
- **Audit log read (FR-035):**
  - `listAuditLogs` with `audit.view`: newest first, paginated, filters actor, action, entity type and id, and `from`/`to` (inclusive, UTC; `Z`, offsets and milliseconds accepted).
  - Invalid query values are 400. The actor is `{id, full_name}` or null (Q9). Only GET exists on the path.
- **Exit criterion "audit entries for every admin write":** `AuditCoverageTest` runs the 10 S2 admin write operations, each writing exactly one row with its action. A meta-test reads `openapi.yaml` and fails if a non-GET `/admin` operation lacks a scenario (excluded: `revealAnonymousReporterIdentity`, S4).
- **Privacy (`tests/Privacy/AdminAuditPayloadTest.php`):**
  - H6: no email, phone, password or token value in any audit row after the admin and own-account flows plus a lockout.
  - H1: sweep for report rows with a Citizen actor.
  - H1: no identity key in field unit, report type or public settings responses.

## Execution notes

- The field unit resource is `OperationsFieldUnitResource`: the architecture test allows only the audience prefixes Citizen/Operations/Field/Admin/Public, and the admin writes reuse the operations read schema.
- `from`/`to` accept both `Z` and `+00:00`. Laravel's `date_format` round-trips the value, so both PHP `p` and `P` formats are listed.
- List order for field units is creation order (`id`); the contract defines none.
- `field_unit.updated` is not broadcast yet (Q14, S6).

## Next

- Owner: approve the push of B-2.
- Part C: web-admin screens (Prism first, then real API), `packages/web-ui` primitives, i18n, `tw-animate-css`.

## Verification log

| Date | Command | Result |
|---|---|---|
| 2026-12-04 | `composer test` | 438/438, 3332 assertions |
| 2026-12-04 | `composer lint`, `composer analyse` | Pint passed; Larastan 0 errors |
| 2026-12-04 | `pnpm traceability` | pass (FR-021, FR-035, NFR-010 covered) |
| 2026-12-04 | Bite check | `UpdateUserAction` writing the email value into its audit row turns the H6 privacy test red; restored identical to HEAD |

---

# S2 Administration, Part C final verification (Track A) 2026-12-07

**Status: locally verified on the code candidate.** Synchronization and publication await owner approval. CI for the eventual published S2 revision is pending.

## Tested revision

- Clean detached candidate `44a1df97cb3d7810831127b6b51d58b7ca52cee1` includes the archived-worktree lint exclusion (`2d01b36`), the named `/me` Prism examples (`41edf6c`), and the Create User role-order correction and regression test (`44a1df9`). The clean checkout excludes the unrelated working-tree audit-log edit.
- The earlier Part C runtime checkpoint used the working tree at `2d01b36` with the verified `/me` examples. The final focused Prism check used the corrected Create User dialog in the working tree. The local audit-log edit was outside that check.
- Upstream advanced to `039f85c` during verification. Its four GitHub Actions jobs passed. The combined revision needs validation after the owner approves synchronization.

## Runtime and design

- **Prism:** GET `/me` defaults to Citizen. The named Administrator example returns the expected seven permissions. The Web Admin sign-in flow rejects Citizen, accepts an Administrator session and restores it after reload. OpenAPI lint and API-type verification passed with no generated type diff.
- **Laravel:** The previous browser and API checkpoint verified seeded sessions, role and permission guards, user lifecycle, role-permission changes, settings, report types, field units and audit filters. It matched all 25 audit rows and checked that the audit payloads omitted protected values. The audit route exposes GET and HEAD only. The earlier POST probe expected 405, while Laravel intentionally maps a method mismatch to 404 `not_found`.
- **References 02–08:** Compared the approved English LTR and Arabic RTL light-mode PNGs with the authenticated screens. Inspected both languages in dark mode against the theme tokens. The three edit dialogs were reviewed against the established design system in both languages and themes. The design index records the mappings.
- **Reference 03:** The follow-up checked English LTR and Arabic RTL in light and dark. The Create User cards follow reading order Dispatcher, Field Unit Representative, System Administrator, Citizen. Dispatcher remains selected by default, and the field-unit selector still appears for the Field Unit Representative role. Before-and-after captures and the focused regression test support the correction.

## Automated gates

| Command | Result |
|---|---|
| `pnpm lint` | PASS |
| `pnpm typecheck` | PASS. The mobile typechecks automatically generated 12 Citizen and 9 Field routes and produced no tracked diff. |
| `pnpm test` | PASS on retry, 843 passed, 63 skipped, zero failed. The first run hit a Windows Jest transform-cache `EPERM`. The retry used a separate temporary cache and the same test command. |
| `pnpm --filter web-admin run build` and `pnpm --filter web-ops run build` | PASS with external output directories. Both reported bundle-size warnings. |
| `pnpm tokens:check` | PASS, no generated CSS diff. |
| `pnpm audit --audit-level high` | PASS under the existing audit policy. One high advisory was already ignored. One low and four moderate findings remain. |
| `pnpm openapi:lint` | PASS with 18 warnings. |
| `pnpm api-types:check` | PASS, no generated declaration diff. |
| `composer test -- --configuration <temporary-phpunit-xml> --do-not-cache-result` (in `apps/api`) | PASS, 438 passed, 3,332 assertions, zero failed or skipped. Architecture, unit, feature, contract, database, privacy, authorization and security coverage ran. |
| `pnpm lint:api` | PASS. Pint passed and Larastan reported zero errors. |
| `pnpm schema:drift` | PASS. 19 tables and eight enums matched the ERD. |
| `pnpm traceability` | PASS. 16 requirements declared, including FR-034, FR-035 and FR-036. |
| `git diff --check` | PASS. |

The full Pest suite used a disposable `istigaba_s2_pest_test` database in a separate local PostgreSQL and PostGIS cluster on `127.0.0.1:15477`. The name satisfies the Laravel test bootstrap's `_test` guard. The runner verified `current_database()` before executing the suites. Read-only fingerprints of the development and seeded browser databases matched before and after. The disposable cluster was then stopped.

The skipped JavaScript cases are opt-in mobile integration checks against Prism or the real API (16 in Mobile Auth, 16 in Mobile Citizen, 31 in Mobile Field). Part C requires the authenticated Web Admin browser flows against both backends. Those ran separately. Jest also reported worker teardown warnings.

## Traceability

S2 registers `FR-034` for audited user administration, `FR-035` for the filtered read-only audit log, and `FR-036` for audited system settings and report types. `FR-004` and the relevant `NFR-006`, `NFR-007`, `NFR-010`, `NFR-021` and `NFR-022` coverage remain in the existing S0 and S1 declarations. The S2 work on `FR-008` and `FR-021` covers dependencies only. The plan preserves the pre-Q18 findings and records the approved 8–128 character rule for new passwords and the existing overlength login behavior.

## S1 follow-up — Application role checks at sign-in (2026-12-07)

**Status: implemented and ready for review.** The owner approved the [implementation plan](plans/S1-application-login.md), OpenAPI change, and scoped `packages/mobile-auth` exception. Public login formerly issued a pair after checking credentials and activation. The web session then loaded `/me` and explicitly called `/auth/logout` on a role mismatch. Laravel now checks the stored role for the supplied application before issuing a pair. All four clients send their fixed identifiers. Omission preserves legacy platform sign-in. The localized 403 uses the existing error envelope and the Track B handoff records the contract.

| Verification | Result |
| --- | --- |
| Laravel `composer test` against disposable PostgreSQL/PostGIS | 453 passed, 3,442 assertions. Includes Identity, privacy, route authorization, lockout, refresh rotation, logout and OpenAPI response tests. The focused login matrix passed 27 cases after failing against the old implementation. |
| `pnpm test` with Prism enabled | 954 passed, 24 opt-in live Laravel cases deferred to separate runs. Jest reported existing worker teardown warnings. |
| `pnpm lint`, `pnpm typecheck`, `pnpm lint:api`, both web builds | Passed. |
| `pnpm openapi:lint`, `pnpm api-types:check`, `pnpm schema:drift`, `pnpm traceability` | Passed. OpenAPI lint reported 18 warnings. Generated types matched a fresh regeneration against the candidate. |
| Gitleaks, `composer audit`, `pnpm audit --audit-level high` | Passed. The JS audit retains the configured high-severity exception and reports four moderate and one low advisory. |
| Chrome DevTools Protocol against Laravel | Citizen on Web Admin returned 403 with no token fields, no refresh-token row, and no `/me`, refresh or logout. Arabic RTL in light and English LTR in dark showed the localized restriction. Unknown email and wrong password returned 401 with no token fields or refresh rows. A disabled account returned `account_deactivated` with no pair or refresh row. Admin and Ops returned `200 → /me 200` with the correct roles and reached their authenticated pages. Admin refresh and `/me` restored the dashboard on reload. |
| Mobile against Laravel | All 12 shared auth integration cases passed. Citizen and Field screen sign-in and logout passed in the React Native test runtime. Two opt-in profile assertions failed. The Citizen phone includes a left-to-right mark and the Field screen renders the unit name and type in separate labels. Native-device verification was outside this run. |

## S7 P8a — Prism examples for field missions and sign-in (Track A, 2026-12-08)

Ready for review. The approved example-only change resolves S7-G2 (FR-031) and the missing Field Unit Representative `/me` example (FR-002, FR-004). The [Track B handoff](api/CONTRACT_NOTES_TRACK_B.md#s7-p8a--contract-notes-for-track-b-2026-12-08) records selectors, assignment IDs, and the approval to use the field profile `Prefer` header on `GET /me` against Prism only. Track B's P8a device run and the S7-G9 Laravel implementation are pending.

Prism with `--errors` returned nine schema-valid HTTP 200 responses covering every named and default selection. The first run against the original contract reproduced the assignment 500 and the missing profile example's 404. OpenAPI lint passed with 14 pre-existing warnings. The parsed contract matched the baseline outside the approved examples, and repeated API-type regeneration was byte-identical after removing the obsolete generated example comment. Schema drift, traceability, workspace lint and typecheck, and Pint and Larastan passed. The JS suite with Prism enabled passed 954 tests, with 24 opt-in live Laravel cases skipped. Pest passed 453 tests and 3,442 assertions, including privacy, after retrying with a 512 MiB PHP CLI memory limit.

## S3 A02 — Local contract close-out (2026-12-08)

**Status: locally verified and approved for publication.** Baseline `10fcbb397797ff5e98b394b4fd72c2a043ce195f`. The owner approved the initial G-01 OpenAPI/type patch and the G-09 catalog/locale patch. The one-time G-09 exception authorized only the `payload_too_large: null` map entry in `packages/mobile-auth/src/errors.ts` and the focused form-level 413 regression in `packages/mobile-auth/test/errors.test.ts`. The exhaustive `Record<ApiErrorCode, FormField | null>` check remains in place. Track B retains ownership. The [S3 plan](plans/S3.md#a02-checkpoint--local-approvals-and-publication) records both patch hashes, and the [Track B handoff](api/CONTRACT_NOTES_TRACK_B.md#s3-a02--contract-notes-for-track-b) records the six operations and fixture/runtime status.

### Verification

| Check | Result |
| --- | --- |
| Mobile Auth tests and typecheck | 64 passed, 16 opt-in network tests skipped. The targeted typecheck reproduced TS1360 and TS7053 before the map entry and passed after it. |
| Citizen report submission | 33 tests passed across the report form, attachments, attachment limits and report translations. The first in-band Jest run retained an open handle after passing its assertions. The worker-mode rerun exited successfully with a teardown warning. |
| Citizen Prism smoke and contract fixtures | All four opt-in Citizen smoke tests passed. The approved contract previously passed 26 named/status Prism fixture checks, including the G1 controls. |
| Workspace `pnpm test`, `pnpm typecheck`, `pnpm lint` | Passed. The test run reported 913 passed and 74 skipped, with mobile test teardown warnings. Both mobile app typechecks also passed in the focused run. |
| `pnpm openapi:lint` | Passed with zero errors and 12 existing S7 warnings. |
| Generated type freshness | `openapi-typescript` 7.13.0 regenerated into a temporary file. The output matched the approved working-tree declaration byte for byte, SHA-256 `fef811586af521281874cf31c4f5d9a7e5d320bdf54bbaeb2bc59f276f99c3c6`. |

### Runtime limitations

- The local Laravel probe returned false for omitted multipart anonymity and `0`, and true for `1`. The actual manual POST and all three Q7 GETs returned 404. The probe preserved the raw query string, and Laravel's normalized `status` retained the last value. End-to-end multipart persistence, query parsing and dates still require implemented routes and real HTTP coverage.
- Nginx 1.25.2 with the default 8 KiB buffer forwarded raw queries of 4,095, 4,096 and 4,097 bytes unchanged to PHP FastCGI. With a 4 KiB buffer, the full HTTP/1.1 request line exceeded the limit and returned 414. The proposed 4,096-byte raw-query cap requires evidence from the production ingress and PHP-FPM and separate owner approval. Laravel currently renders a generic `PostTooLargeException` as `413 internal_error`. The production upload cap and localized `413 payload_too_large` behavior remain runtime work.
- Next: share the published revision and have Track B record `/sync-track-a` and reachability. M1 remains open pending its handoff and compatibility evidence.

## S3 A03 — JSON manual report creation (2026-12-08)

Track B confirmed synchronization to `14bb589c37b368eb7277de1346c96416879767d1` and compatibility with both mobile applications. No requests for Track A remain from that handoff.

**A03 implemented locally.** `POST /api/v1/me/reports` accepts JSON from an active Citizen. It derives ownership from authentication, defaults omitted anonymity to false, and rejects caller-supplied identity, status, attachments and the protected SOS type. The initial `received` timeline entry and report commit together. The internal `ReportCreated` event carries only the report ID and dispatches after commit. The per-Citizen defaults are 10 per hour and 30 per day, configurable via `RATE_MANUAL_REPORT_PER_HOUR` and `RATE_MANUAL_REPORT_PER_DAY`.

| Verification | Result |
| --- | --- |
| A03 tests-first check | The three creation variants initially returned 404. They passed after the route and write path were implemented. |
| Focused Pest and route authorization | 44 passed, 312 assertions. Covers ownership, anonymity, staff/inactive denial, WGS84 persistence, malformed and invalid input, rollback, after-commit dispatch, localized errors, and both quota windows. |
| Full Laravel suite | 494 passed, 3,750 assertions, including architecture, contract, privacy, and database checks. |
| Pint, Larastan, error-catalog parity and traceability | Passed. |
| Real HTTP and schema drift | Loopback Laravel returned `201` for identified and anonymous JSON. A separate connection to disposable PostgreSQL/PostGIS verified both committed owners, report statuses, incident location presence and both system-authored timeline rows. Schema drift passed for 19 tables and 8 enums. The smoke database cluster was stopped. |

Next planned task is A04. Media validation and storage are separate work, with G-04/G-05 approval required for the toolchain and provisioning scope. A03 leaves multipart, read endpoints, and broadcast delivery to their owning tasks. OpenAPI, generated types, DBML, Identity and Track B source are unchanged.

## S3 A04 — Approved candidate qualification (2026-12-08)

The owner approved G-04/G-05 for Intervention Image 4.4.3 with GD, traceable FFmpeg 9.1 builds, and the Nginx/PHP upload baseline. **A04 remains open.** The same-format JPEG path failed the required image-fidelity checks. All qualification ran outside the checkout. The A03 JSON endpoint remains the implemented write path.

| Qualification | Result |
| --- | --- |
| GD JPEG fidelity | On Windows PHP 8.4.22, Intervention/GD with quality 100 stripped EXIF and rotated the 137×103 orientation-6 JPEG to 103×137. Re-encoding changed 14,068 of 14,111 decoded pixels, with a maximum channel delta of 45. The orientation-1 re-encode also changed pixels. Removing only the synthetic APP1 segment from the orientation-1 control changed zero pixels. |
| Lossless output control | GD PNG and lossless WebP preserved all decoded pixels and stripped EXIF in the orientation fixtures. The smaller rotated JPEG produced a 47,779-byte PNG and a 36,274-byte WebP. The 2,200×1,900 JPEG was 4,068,208 bytes and its oriented PNG was 14,053,683 bytes, while its WebP was 10,609,152 bytes. Both exceeded the approved 10 MiB output cap. Large-image processing took about 1.23 s for PNG and 1.70 s for WebP, with a 126 MiB PHP heap high-water mark in the fixture process. |
| Composer | Resolving against an isolated copy of the API manifest and lock added `intervention/image` 4.4.3 (`659a5cd661cc323467b141178940b6714ab80629`) and `intervention/gif` 5.0.2 (`1a7ff8a0784a32d97f9374fbe625ea5db5f8ef12`). Both are MIT. Zero existing package version changes or removals. Installed and checked platform requirements in scratch, with no advisories reported by Composer. |
| FFprobe fixtures | Verified Windows x64 and Linux x64 artifacts against the pinned release checksums and GitHub asset digests. FFprobe `n9.1-12-g79619c55e3-20261207` gave identical results across 12 PCM, AAC, MP3 and MP4 fixtures. The 16 kHz WAV and M4A boundaries matched exact source times. The 16 kHz MP3 decoded results included 529 additional samples at each boundary. Nine additional Windows 48 kHz fixtures matched all three source times for WAV, MP3 and M4A. The probe recognized a video track under an `.m4a` name and the fixture check caught truncated PCM. The local-only protocol whitelist rejected the HTTP negative control. Full playable-time validation and deployed process isolation remain open. |
| Windows HTTP baseline | Disposable Nginx 1.25.2 + PHP 8.4.22 FastCGI verified `252 MiB`, `51M/253M/256M`, six visible uploads and `display_errors=0` for the harness. Fixed and chunked exact-cap requests passed. Cap plus one returned 413. A synthetic validator returned 422 for six files, a truncated seven-file request with a visible sixth file, and `UPLOAD_ERR_INI_SIZE` for a part over the PHP ceiling. This harness bypasses Laravel and does not establish localized 413/422 or database rollback behavior. |
| Intake measurements | Two simultaneous cap-sized loopback requests took 2.66 s and 3.47 s with one PHP worker. PHP peak working set was about 40 MiB, Nginx about 12 MiB, and the sampled combined temp-disk peak was 754 MiB. The scratch upload and buffering directories contained zero files after shutdown. These figures exclude production media processing and persistence. |
| Laravel regression | Pest passed all 494 tests and 3,750 assertions. Pint and Larastan passed. The A04 candidate was not integrated into the Laravel runtime or CI. |

FFprobe provenance is the independently traceable LGPL-shared build from [release `autobuild-2026-12-07-13-42`](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-12-07-13-42). The builds report LGPL v3 or later with GPL and nonfree flags absent.

| Platform | Archive SHA-256 | FFprobe executable SHA-256 |
| --- | --- | --- |
| Windows x64 | `0a815b30835695c08bdcc280ae288378d636f3d42f1421521ce74df3ce9e0a4c` | `a28e3625c806a4a05e18daf2443637360d900aea5f8acc205ea28dca466a9ab0` |
| Linux x64 | `647c6a422e06b41b7eae442b3d89fcb3272b3d4ff730acaf4374141bcef4a47d` | `9d3e4f5dedf3664e8e5c7f2a35b0c7c44eb87737f27a3c1b97de4b24813e6396` |

The smallest tested alternative uses metadata-only stripping for JPEGs with no orientation transform and a verified lossless WebP or PNG output for rotated RGB JPEGs that fit the existing output cap. Review the stored MIME change and the supported color cases before adopting it. If rotated inputs must remain JPEG, qualify a coefficient-domain transform and an explicit path for partial JPEG blocks without cropping. Full image and playable-audio validation, Linux Nginx/PHP-FPM HTTP evidence, localized Laravel multipart errors, CI provisioning and production rollout remain open. A05, shared adoption under G-09 and private media delivery under G-07 remain separate.

## S3 A04 — Scan-preserving and coefficient-path investigation (2026-12-08)

**Status: blocked on image fidelity.** This scratch investigation used already-present tools. It leaves the A03 JSON implementation and approved runtime limits in place.

| Investigation | Evidence |
| --- | --- |
| JPEG metadata-only path | Six positive JPEG controls retained dimensions, every decoded pixel and all scan bytes. The progressive fixture retained ten scans and 31 stuffed bytes after two EXIF segments were removed, including one between scans. The CMYK control retained four ICC segments and its Adobe APP14 marker. The restart control retained all 31 restart markers. Four malformed or truncated controls and an orientation-6 input were rejected by this proof. Complete corruption validation and production metadata policy still require integration tests. |
| JPEG orientation | Source inspection of libjpeg-turbo 3.2.1 confirmed that some transforms require right and/or bottom iMCU alignment. The 2,200×1,900 4:2:0 orientation-6 fixture has a partial bottom iMCU and fails the source-derived eligibility condition for perfect 90° clockwise rotation. Trimming would discard pixels. No approved transform executable was present for decoded-pixel qualification. |
| Color and alpha | GD PNG/WebP outputs gave zero normalized RGB differences for seven RGB orientations but dropped profiles in all 14 outputs. Both alpha source formats lost ICC and changed 7,055 of 14,111 alpha values through GD. GD changed the CMYK interpretation. Same-format scratch PNG and WebP EXIF removal preserved the coded payload, ICC and all RGBA values and rejected the two animation controls. A separate small RGB-to-lossless-WebP proof retained ICC and decoded pixels, but the previously tested large WebP exceeds 10 MiB, JPEG-to-WebP changes stored MIME, and YCCK remains unverified. |
| Playable audio | VBR MP3 packet accounting reproduced the 529-sample delta in the 16 kHz files. The encoded gapless tag explains the effective delay, so all three 16 kHz MP3 files play beyond 60 seconds. The 48 kHz MP3 fixtures give pass/pass/fail at 59.999, 60.000 and 60.001 seconds. Checked a normal M4A edit and a shortened edit against exact decoded samples. An independent WAV chunk check caught two incomplete, frame-misaligned inputs that produced no FFprobe diagnostics under stream inspection. Production fail-closed media validation remains open. |
| FFprobe isolation | Verified the pinned Linux executable with a local-only protocol allowlist, private staged input, network namespace, eight-second wall budget, four-second CPU budget and 1 GiB address-space ceiling in WSL. The 16 MiB address-space negative control failed as expected. Windows worker-level CPU/memory enforcement, bounded pipe capture and deployed sandbox verification remain open. |
| HTTP and CI | Prior Windows intake and Laravel regression evidence remains applicable to those same paths. Direct renderer checks returned localized English and Arabic 422 envelopes with a field error and request ID, but the synthetic Laravel oversize exception returned 413 with the generic `internal_error` code. Linux Nginx/PHP-FPM, live multipart 413/422 and request-ID correlation, processing and cleanup under concurrency, and A04 CI coverage remain outstanding. |

The smallest next qualification step is an exact G-05 review for scratch-only libjpeg-turbo 3.2.1 artifacts and decoded comparisons across aligned and partial-edge cases. Final adoption of a different image approach remains under G-04. Any stored MIME change requires G-01. Private delivery under G-07, cross-track or shared adoption under G-09 and A05 remain separate.

## S3 A04 — Final lossless image qualification (2026-12-08)

**Status: blocked.** Isolated qualification ran on Windows and Ubuntu WSL. The approved image policy and 10 MiB cap still apply.

| Candidate | Evidence and disposition |
| --- | --- |
| PNG metadata-only | The ICC/RGBA control went from 59,457 to 59,241 bytes. The indexed palette/transparency control went from 10,030 to 9,987 bytes. All decoded pixels and retained chunk bytes matched. The prototype stripped EXIF and text (including compressed text and XMP in iTXt), checked every CRC and critical ordering, and rejected ten negative controls. EXIF orientations requiring a transform were rejected by this isolated path. |
| WebP metadata-only | EXIF/XMP removal dropped 98 bytes from each of the VP8L and VP8 + ALPH controls. ICC, compressed image and alpha chunks, and all decoded RGBA values matched. RIFF size and VP8X flags were updated. Nine negative controls were rejected, including animation, a rotated EXIF input, mismatched dimensions and invalid flags or padding. |
| Large lossless WebP encode | The 4,068,208-byte orientation-6 JPEG decoded to identical oriented pixels in all five WebP settings. The best tested output was 10,609,650 bytes, 123,890 over the cap. Maximum effort produced 10,620,452 bytes in 10.8 seconds with about 270 MiB peak process working set on Windows. A separate sRGB-tagged full-size variant preserved ICC and reached 10,623,622 bytes. The oversized outputs require item-level 422. |
| JPEG orientation-only | Rewriting EXIF to one canonical Orientation tag removed other EXIF/GPS and the tested XMP, IPTC and comments. All eight orientations preserved compressed scan bytes, physical dimensions, ICC and decoded pixels. The large fixture shrank to 4,068,117 bytes and displayed as 1,900×2,200 in an orientation-aware decoder with its original 2,200×1,900 stored dimensions. CMYK and YCCK Adobe transforms and a generated grayscale ICC profile passed byte and color-managed comparisons. Retaining Orientation conflicts with Q2/D-23 and requires explicit approval and native device evidence. |
| Platform and consumer checks | Ubuntu replay produced 19 byte-identical outputs and 19 identical before/after decode comparisons using its installed GD, with 23 expected rejections. Chrome and Edge honored all eight orientations and rendered WebP metadata-only before/after identically. The exact cross-format alpha control showed no alpha differences but a one-level maximum RGB difference after compositing over black or white. The current Citizen detail displays attachment metadata and the Field viewer uses React Native Image. Native Android/iOS and actual Web Ops authenticated delivery remain unverified. |

Proceed toward same-format metadata removal only after G-04 review of the accepted chunk/marker policy and full corruption, resource and privacy fixtures. Coefficient-domain rotation remains unqualified and cannot cover the required large partial-edge JPEG with jpegtran's perfect mode. Explicit owner review under Q2/D-23 and G-04 is needed for any orientation-only exception. G-01 remains separate for a stored MIME or other protected contract change. New tooling and provisioning remain under G-05, and G-07/G-09 and A05 remain separate. Existing Laravel and HTTP/CI evidence was carried forward without closing the outstanding runtime checks.

## S3 A04 — Emergency-first image preparation and local verification (2026-12-08)

**Status: implemented in part and locally verified. A04 remains open.** The owner-approved plan addendum supersedes the earlier orientation rejection decision. Image intake now removes all EXIF, GPS and Orientation and accepts the verified original raster when no qualified orientation transformer is available. Output retains the actual source MIME and coded image data. No orientation re-encoder was selected.

| Work | Result |
| --- | --- |
| Track A image preparation | Added bounded JPEG, PNG and WebP preparers. JPEG scans and ICC/Adobe markers are retained, with metadata removed even between progressive scans. PNG checks chunk framing and CRCs and independently validates exact inflated scanline length before decoding. WebP checks RIFF length, flags, ordering and canvas and preserves compressed image and alpha chunks. GD is used to validate decode only. The service reads at most 10 MiB plus one byte and uses a 16 Mi-pixel decode safety budget. It creates no additional temporary files. |
| Independent fidelity | Windows and Ubuntu ran the same 43 fixture invocations. Both accepted 27 (including rotated images and images with discardable malformed EXIF) and rejected 16 malformed/animated controls. Accepted files matched byte for byte across platforms. An independent Pillow comparison found zero decoded pixel differences, unchanged ICC/alpha and JPEG scan bytes, and no retained EXIF/GPS. The 4,068,208-byte large JPEG retained its 2,200×1,900 raster and produced 4,068,081 bytes, SHA-256 `7960e02a765ba804aefeae570f25f17941ce6dec2971030be419f6727f8479ef`. Windows preparation peaked at 65.4 ms and 44 MiB PHP allocated heap on the fixture set. The Ubuntu run on a mounted Windows volume peaked at 206.2 ms. |
| Laravel and Windows HTTP | The manual-report multipart ingress guard rejects declared bodies over 252 MiB before routing. The central renderer maps 413 to localized `payload_too_large`. Windows Nginx 1.25.2 and PHP 8.4.22 FastCGI, with a scratch Laravel harness, accepted 264,241,152-byte fixed/chunked bodies and returned localized 413 at cap plus one with matching trusted request IDs. EN/AR 422 field errors, sixth-file detection, PHP per-file overflow, and actual prepared JPEG intake passed. Two cap-sized requests took 1.42/2.11 s. Two prepared-image requests took 110/219 ms. Sampled temp disk peaked at 790,626,304 bytes. PHP and Nginx peak working sets were 89,239,552 and 13,557,760 bytes. Remaining temp bytes were zero after settling. This harness exercised HTTP and Laravel without report persistence. |
| FFprobe and playable duration | Reverified both previously pinned LGPL archives and executables. The Windows Job Object and Linux network namespace and process limits produced the same decisions on 28 fixtures each. Both passed CPU, wall-time, memory, bounded-output and protocol negative controls with zero residual staged files. The 48 kHz WAV, MP3 and M4A cases measured 59.999/60.000/60.001 s exactly, with pass/pass/fail and zero tolerance. The 16 kHz MP3 cases retained the expected 529-sample coded-gapless discrepancy. A trimmed M4A measured 59.876 s. A renamed MP4 was correctly identified by its video stream. Four additional malformed MP3, M4A and MP4 controls returned FFprobe exit zero and were rejected by scratch structural checks. The fail-closed audio/video checks are not integrated into Laravel. Windows process limits and whitelist passed in scratch, while OS-level network isolation there remains unverified. |
| Gates | Windows full Pest passed 518 tests and 4,007 assertions. Ubuntu focused Pest passed 24 tests and 257 assertions. Pint, Larastan, schema drift (19 tables / 8 enums), traceability, isolated generated-type freshness and Composer audit passed. OpenAPI lint passed with 12 existing warnings on the unchanged file. Remote CI did not run this unpublished tree. |

No configured physical rotation is qualified. The separate [scratch G-05 request](plans/S3-A04-G05-jpegtran.md) pins the proposed libjpeg-turbo inputs. Linux production-equivalent Nginx/PHP-FPM was unavailable in the checked environment. A04 still needs deployed ingress verification, Laravel audio/video integration with general corruption handling and worker isolation, and acceptance on the publication candidate. A05 storage, report persistence and delivery were not exercised. Existing A03 and Track B sources are preserved.

## S3 A04 — G-05 qualification and Linux runtime verification (2026-12-08)

**A04 remains open.** The owner accepted the emergency-first metadata-only evidence and approved the exact G-05 scratch request. Verified its SHA-256 before downloading. This session used non-privileged Linux scratch extraction and synthetic fixtures. Windows artifact acquisition and signature verification completed. No transformer is integrated or adopted.

| Check | Result |
| --- | --- |
| libjpeg-turbo provenance | Upstream tag `3.2.1` resolves to `7b4993786d856cbccabfc0ed2f923ba000e326cc`. Windows installer SHA-256 `1f05bc3ed1585e6b12a8b0c24c8c5f07b1f6d90d01b4b709b331bedc9d6e5838` and Authenticode passed. Cert subject was Darrell Commander. Linux amd64 package SHA-256 `21c7af6e505386dda0fa05e9eab5a8d288947f2e09ade8d7a48ff393ed08182d` and the pinned detached signature passed. Package version `3.2.1-20261027`. The extracted jpegtran SHA-256 is `6378c0ae39d8f03311fdf1ce6e2918892a0d016532c8cd80d8400d936c128afc`. It depends on the bundled libjpeg.so.62 and system libc. Package notices cover IJG, BSD and zlib. Windows execution is blocked by the lack of a disposable Windows x64 environment with the approved network isolation. |
| Linux JPEG scratch qualification | Tested 59 cases spanning EXIF 1–8, complete and partial iMCUs, progressive input, grayscale, RGB, CMYK, YCCK, ICC and Adobe markers. Thirteen were pixel-exact. Twenty-three exited zero but failed decoded equality. Twenty-one rejected partial blocks under `-perfect` and two rejected malformed input. The 2,200×1,900 orientation-6 fixture rejected on alignment. An allowed transpose changed 560,398 decoded pixels, maximum channel delta 3. Four concurrent transposes ran in 85–103 ms, with up to 26,880 KiB RSS per child and 8,136,422 staged input/output bytes per case. Memory, CPU, wall, diagnostic-output, file-size, and network namespace controls passed. Scratch staged case files were removed. |
| Laravel audio and video | Added the Reporting service with WAV bounds and PCM sample checks, MP3 frame/Xing gapless checks, and MP4 brand, box, track and edit-list checks before the native probe. The pinned Linux runner enforces a network namespace, forced demuxer, disabled MOV external references, CPU/address-space/wall limits, private staging and a 2 MiB output cap. Diagnostics are discarded. The actual Laravel service ran 39 fixtures, accepted 19 and rejected 20. It accepted valid audio at 5 MiB and H.264/AAC video at 50 MiB, rejected the above-limit controls, and rejected six independent corruption controls. The 48 kHz WAV/MP3/M4A boundary remains 59.999/60.000/60.001 seconds with pass/pass/fail and zero tolerance. At the 50 MiB video cap the fixture run used about 78 MiB of PHP allocated heap. |
| Linux Nginx/PHP-FPM | Verified a loopback Ubuntu stack using signed Nginx `1.24.0-2ubuntu7.21` and signed PHP-FPM `8.4.28` (Noble PPA). Verified 252 MiB fixed/chunked exact cap, 51M/253M/256M and the six-file PHP intake baseline, localized EN/AR 413 at cap plus one with matching edge request IDs, localized Laravel 422, real image and audio preparation, and temporary directory cleanup. The original internal FastCGI 413 handoff did not produce a response for the headers-only probe. The verified scratch variant responds at the edge before the fixed oversized body is sent. It covers the project's explicit en/ar client headers. Two concurrent cap-sized uploads took 3.13/3.20 s. Four concurrent verified WAV uploads took 1.49–2.31 s. Peak sampled aggregate temp disk was 528,128,088 bytes. Peak sampled aggregate PHP-FPM process-tree RSS was 248,840,192 bytes. Temp bytes were zero after completion, failed validation and an interrupted upload. No production configuration was deployed. |
| Quality gates | Windows full Pest passed 533 tests and 4,046 assertions. Ubuntu focused Pest passed 39 tests and 296 assertions. Pint, Larastan, schema drift, traceability, Composer audit and isolated generated-type freshness passed. OpenAPI lint passed with 12 unchanged warnings. Remote CI lacks a run for the unpublished candidate. |

The A04 audio/video service is available for a configured Linux media worker using `REPORT_MEDIA_FFPROBE_PATH` set to the absolute verified executable in its approved bundle. The runner requires POSIX, timeout, prlimit, and unshare. No native Windows Laravel runner was selected. Remaining acceptance items are the approved Windows JPEG scratch run and any subsequent G-04 decision, final environmental acceptance of the ingress configuration, and CI on an authorized publication. The original A03 JSON path, exact G-05 request, Track B and protected contracts were preserved. A05 has not started.

## S3 A04 — Release-readiness review (2026-12-08)

**Open.** Rechecked artifact digests and the Windows installer signature, reviewed the complete Linux matrix, and reconciled the scratch ingress evidence against the available configuration inventory. The three pixel-exact nonidentity results were vertical flips. No eligible disposable Windows x64 environment or final ingress configuration was available. The unpublished worktree remains based on `14bb589c37b368eb7277de1346c96416879767d1`. A release candidate SHA and matching remote CI are still pending publication authorization. The [release verification record](plans/S3-A04-release-verification.md) contains the proposed G-04 disposition, per-case pixel differences, ingress evidence matrix, release commands and exact remaining gates. The original G-05 approval record remains byte-identical.

## S3 A04 — G-04 owner decision recorded (2026-12-08)

**OWNER DECISION RECORDED — DECLINED.** The owner declined production adoption of libjpeg-turbo 3.2.1 `jpegtran`. The completed Linux G-05 run covered 59 cases. It recorded 13 pixel-exact results (10 identities and three vertical flips), 23 successful transforms with decoded-pixel differences, 21 partial iMCU edge rejections and two malformed-input rejections. Both malformed inputs produced scratch output before exiting unsuccessfully. Those bytes were discarded. [Authoritative S3 decision](plans/S3.md#g-04-owner-decision--decline-jpegtran-adoption-2026-12-08)

The emergency-first metadata-only fallback remains **ACCEPTED**. Strip all EXIF/GPS, including Orientation, and accept otherwise valid images when qualified orientation correction is unavailable. Preserve compressed image data, MIME type, dimensions and color information on fallback. Existing limits and the implementation are unchanged.

**A04 remains OPEN.** Windows G-05 execution and final ingress verification remain **BLOCKED**. Release candidate verification and remote CI remain **NOT RUN**. **A05 remains ON HOLD.** [Release verification record](plans/S3-A04-release-verification.md)

## S3 A04 — Acceptance update and upstream review (2026-12-08)

**Windows jpegtran execution: NOT REQUIRED — G-04 ADOPTION DECLINED.** The owner removed this rejected tool's Windows execution requirement. The installer and fixture matrix remain unexecuted. The Windows checksum and Authenticode result, Linux qualification, evidence archive and original G-05 request were preserved. The request and evidence archive hashes matched their recorded values. Windows HTTP, CI and Linux verification still apply to the adopted pipeline. [Authoritative owner decision](plans/S3.md#owner-decision--windows-jpegtran-execution-no-longer-required-2026-12-08) · [Release checklist](plans/S3-A04-release-verification.md#owner-decisions-and-release-checklist)

Confirmed the advertised `origin/main` SHA `fdbc332846ac19f6b5b5a3166dfad996633f61fe` against the cached tip. Reviewed all five incoming commits from local base `14bb589c37b368eb7277de1346c96416879767d1`. Their 23 paths are confined to the two mobile apps and Track B documentation, with zero path overlap against 40 local changed or untracked paths. Candidate preparation calls for a clean isolated checkout on the refreshed upstream tip and explicitly authorized A03 and A04 changes. [Incoming review and synchronization plan](plans/S3-A04-release-verification.md#incoming-commits-and-synchronization-plan)

**A04 remains OPEN.** Final ingress verification is blocked on the effective Nginx/proxy and FPM configuration, the provisioned worker and an approved production-equivalent target. Recorded Linux scratch HTTP results remain applicable to that scratch configuration. The Laravel audio/video runner is Linux-only. Windows FFprobe scratch results and Windows image/HTTP checks do not establish Windows HTTP acceptance of the integrated audio/video path. Candidate-specific verification and matching remote CI remain **NOT RUN**. A05 remains on hold. [Runtime acceptance and publication approval request](plans/S3-A04-release-verification.md#publication-approval-request)

## S3 A04 — Local delivery and fixture verification (2026-12-09)

**A04 remains OPEN.** The owner narrowed current acceptance to local delivery. Production TLS, proxy and ingress checks, capacity, AppArmor acceptance, deployment configuration and security certification are **NOT VERIFIED** and deferred. The existing Ubuntu WSL2 replica is the local Linux target. A minimal boot and a distro-scoped retry returned `HCS_E_CONNECTION_TIMEOUT`. Runtime installation and the Linux HTTP/worker rerun remain blocked. [Updated local checklist](plans/S3-A04-release-verification.md#local-a04-delivery-checklist-2026-12-09)

- ExifTool 13.66 matched the CPAN archive checksum and preserved pixels, alpha and ICC in 19 valid fixtures. Its metadata writer returned success on 13 structural and animation rejection cases. Retained the existing sanitizer and GD decode validation with no additional image tool. The current Windows sanitizer passed an independent comparison for all 27 accepted outputs out of 43 fixtures and rejected the remaining 16. JPEG orientation fallback remains in force.
- Fresh Windows Pest passed **533 tests and 4,046 assertions**, including A03 database rollback. Focused media and upload-size tests passed **39 tests and 296 assertions**. Pint, Larastan, schema drift, traceability and Composer audit passed. OpenAPI lint passed with 12 warnings and regenerated types matched the tracked output byte for byte.
- Fresh sequential loopback Nginx/PHP CGI verified the exact fixed and chunked body cap, English and Arabic 413/422 and request-ID correlation on errors, and the large orientation-6 fallback. Combined temporary disk usage peaked at about 502 MiB and dropped to zero. The HTTP fixture exercises intake and preparation. Multipart persistence and attachment retrieval are still A05 work.
- Verified the maintained DEB.SURY.ORG Noble PHP 8.4 package index signature and digest. APT should resolve ordinary dependencies in the existing replica once it boots. The signed metadata supplies a candidate, and installed versions remain to be recorded. The prior PHP PPA assessment and Stage A evidence remain historical records.

## S3 A04 — Windows-native runner qualification (2026-12-09)

**A04 remains OPEN.** The owner designated Windows as the sole local development and testing environment. The disposable replica remains historical evidence. Fresh Windows verification passed 533 Pest tests and 4,046 assertions, Pint, Larastan, schema drift, traceability, Composer audit, OpenAPI lint and generated-type freshness. The image fixture replay accepted 27 of 43 and rejected 16, with independent preservation checks across all accepted outputs.

The 28-case pinned Windows FFprobe run passed the exact 48 kHz WAV/MP3/M4A duration boundaries, MP4 stream identification and the recorded safety controls. A Windows Job Object and capability-free AppContainer combined successfully in scratch, denied an unstaged file and prevented the pinned executable from contacting a loopback endpoint that it reached outside containment. Two concurrent scratch invocations passed with distinct disposable profiles. The existing Nginx/FastCGI HTTP fixture passed fixed and chunked cap checks, localized 413/422 and cleanup. It does not exercise the Windows audio/video path through Laravel.

Windows launcher integration requires approval of one native helper with per-request staging and explicit handle inheritance. Keep the Laravel probe fail-closed until that path is verified under FastCGI. Production is **NOT VERIFIED / DEFERRED**. A05 stays on hold. [Windows checklist](plans/S3-A04-release-verification.md#windows-native-a04-acceptance-2026-12-09)
## S3 status review and Track A agent switch (2026-12-09)

**Docs only. No code, contract or Track B file changed.**

- Reviewed S3 against the plan, `main` and the Codex worktrees. A01, A02 and M1 are done on `main` (Track B recorded its A02 sync in `48622ee`). A03 is implemented and tested but only on the unpublished branch `codex/s3-a03-a04-release-candidate` (`be4f892`). A04 is open and has grown beyond D-23/D-24, including an uncommitted C# Windows FFprobe launcher with no approval record. A05–A16 and B01–B03 have not started.
- Recorded the findings, the recommended simplification (owner decision pending) and the remaining task order in [S3 §0](plans/S3.md#0-status-review-2026-12-09). Marked A02 and M1 done and removed the agent names from the ownership tables.
- Track A is back on Claude Code. `CLAUDE.md` §12.6, `AGENTS.md`, `docs/engineering/TRACK_SYNC.md` and the [track-sync plan](plans/track-sync.md#track-a-returns-to-claude-code-2026-12-09) keep Codex usable on Track A and make the repository the handoff between agents.
- Next: owner decision on the simplification, then publish A03 after a fresh full Pest run.

## S3 A03 published and A04 closed (simplified), Claude Code (2026-12-09)

- Restored the Codex stash `On main: codex changes s3 a04` (owner request) onto the current `main`. The stash entry itself is kept.
- A04 simplification (owner-approved, [S3 §0](plans/S3.md#0-status-review-2026-12-09)): `ReportMediaProbe` now runs FFprobe through Laravel's `Process` on any OS. The pinned-hash check, `unshare`/`prlimit` sandbox and the C# Windows launcher are dropped. New `tests/Unit/Reporting/ReportMediaProbeTest.php` covers the command, timeout, staging cleanup and failure mapping. `REPORT_MEDIA_FFPROBE_PATH` is documented in `apps/api/.env.example`.
- Real check: the previously verified FFprobe 9.1 Windows build (SHA-256 `a28e3625…a9ab0`, matches the recorded hash) measured a 3 s 8 kHz WAV as 24,000 samples through `InspectReportAudioVideo`.
- Gates (`apps/api`, local `istigaba_test`): Pest 538 passed / 4,057 assertions, Pint passed, Larastan 0 errors.
- `.codex/hooks.json` (Codex SessionStart hook for track sync) is committed so a Codex session finds the same setup.
- Next: A05 (multipart storage and authenticated download).

## S3 A05–A13 implemented by Claude Code (2026-12-09)

- **A05:** multipart attachments stored on the private disk inside the report transaction (files removed on any failure), `downloadMyReportAttachment` and `downloadOperationsReportAttachment` (owner-approved contract addition, api-types regenerated). The local disk's public `serve` route is turned off.
- **A06–A10:** citizen list/detail and dispatcher queue/map/detail, a raw-query parser for repeated `status` keys, strict RFC3339 date bounds, `bbox`, the advisory priority order and a privacy sweep for anonymous reports (`tests/Privacy/ReportSurfacesPrivacyTest.php`).
- **A11–A13:** Web Ops live map + priority queue, reports list with filters and pagination, identified and anonymous details, authenticated attachment preview/download. Leaflet 1.9.4 and react-leaflet 5.0.0 added (as pinned in `docs/engineering/VERSIONS.md`), tile origins added to the CSP `img-src`.
- **Fixes found on the way:** the contract test helper ignored OpenAPI 3.1 `const` (now mapped to `enum`); real multipart uploads failed with a 500 because PHP's Symfony upload objects were passed on unconverted (caught by a real HTTP check, now fixed with a regression test).
- **Gates:** Pest 596 passed / 4,347 assertions, Pint, Larastan 0 errors, `pnpm typecheck` and `pnpm lint` clean, Web Ops Vitest 22 passed, OpenAPI lint 12 existing warnings, api-types check clean. `pnpm test` has one failure on `main` from a Track B file (`apps/mobile-citizen/design/INDEX.md` retired spelling); not changed here.
- **Real HTTP (local dev DB, `php -S` with 51M/253M/6 upload limits):** JSON and multipart creation, anonymous flag, JPEG stored, owner download 200 `image/jpeg`, no Bearer 401, bracket query 400, repeated status keys filtered.
- **Not verified:** Web Ops screens in a browser with a real dispatcher session (the Prism mock has no Dispatcher `/me`), Track B B01–B03.
- **Commit attribution:** from 2026-12-09 commits carry no Claude co-author line (owner request; `CLAUDE.md` §8).

## S3 Web Ops visual check against designs 02–05 (2026-12-09)

Real Laravel (local dev DB) with a dispatcher signed in by the owner, at 1440 × 900, in Arabic RTL dark and English LTR light.

- **Fixed during the check:** the map layer toggle overlapped Leaflet's zoom buttons (zoom moved to the bottom corner); Reports and Units are now two independent toggles, both on, as in p02; the anonymous badge and timeline status pill no longer stretch full width; English user text in RTL (and Arabic in LTR) keeps its own direction; p04/p05 "Incident and location" card with labelled rows, the image-metadata note and the timeline time at the row end; the detail header is start-aligned; the queue title isolates the Arabic type name so English shows "type · place".
- **Verified:** queue in advisory order with chips, real report and unit markers with localized labels, `status=closed` filter request and empty state, pagination summary, anonymous detail with no identity, identified detail with name and phone, authenticated image preview (200 from the operations download route, Blob), no console errors.
- **Remaining differences (later slices or data):** no Edit/Close/Assign buttons, assignment card or chat (S6/S7/S9); no "Live · Updated" indicator or notification bell (S6); the detail page has no mini map; priority shows "—" and severity "Unclassified" until a later slice classifies reports; dark mode uses the light OSM tiles because `VITE_MAP_TILE_URL_DARK` is empty; native date inputs follow the browser locale.

# S3 close-out (A14), Track A, 2026-12-09

**S3 is closed for Track A.** Track B verification (B01–B03) is handed off; see [S3 §0](plans/S3.md#0-status-review-2026-12-09) and the [Track B notes](api/CONTRACT_NOTES_TRACK_B.md#s3-close-out--contract-notes-for-track-b-2026-12-09).

## Done
- A01–A13 on `main`. A15 deferred and A16 left unscored by the owner-approved simplification.
- Traceability: `S3` in `docs/traceability/implemented.json` registers FR-007, FR-009, FR-010, FR-019, FR-020, FR-021, FR-022, FR-023, NFR-013, NFR-016, NFR-017, NFR-019, NFR-020. Coverage that later slices complete: FR-009 (reveal S4, chat S9, field S7), FR-019 and FR-021 (live updates S6, unit writes S7), FR-022 (scores once severity is set in S5/S6), FR-020 area values (A15, deferred). NFR-001 timing and NFR-002/004 live performance stay open for B01 and S6.
- Restored green CI: with the owner's approval, one line in Track B's `apps/mobile-citizen/design/INDEX.md` no longer quotes the retired product spelling (`tooling/brand-name.test.mjs`). CI on `main` had been red since `654e01b`.

## Release gates (local, final commit)
| Check | Result |
| --- | --- |
| Pest (`istigaba_test`) | 596 passed, 4,347 assertions |
| Pint, Larastan | Passed, 0 errors |
| `composer audit`, `pnpm audit --audit-level high` | No advisories / passed |
| `pnpm lint`, `pnpm typecheck` | Passed |
| `pnpm test` | Passed after the known Windows Jest transform-cache `EPERM` retry with a separate cache: Citizen 534 passed, Field 240 + profile suite 5 passed; web, packages and tooling passed |
| `pnpm openapi:lint`, `pnpm api-types:check` | Passed, 12 existing warnings, no type diff |
| `pnpm schema:drift`, `pnpm tokens:check`, `pnpm traceability` | Passed (29 declared IDs) |
| `web-ops` and `web-admin` builds | Passed |
| Real HTTP and browser | Recorded in the A05–A13 and visual-check sections above |
| GitHub Actions on `5dae1f3` | **Green**: API, JS, AI service and secret scan (run 48299199773). First green `main` since `654e01b`. |

## Next
- Track B: B01–B03.
- S4 (identity reveal and the complete report privacy suite): write `docs/plans/S4.md` for approval.

## S3 Web Ops design audit and map rework (2026-12-09)

Owner request: close the visual gap to designs 02–05 (map, markers, details), basemap muted and theme-aware, no CSS filters, G-06 unchanged. Verified on real Laravel with the owner's dispatcher session at 1440 × 900 in Arabic RTL light, Arabic RTL dark and English LTR dark.

**Differences found:** colourful OSM basemap, light in dark mode; plain grey circles for every report and plain squares for units (no category icon, reports and units easy to confuse); plain-text popup; map not filling the height; detail page without map preview, header bar, assignment card or design timeline; attachments as rows; doubled card padding; severity pill with an extra icon.

**Changes:**
- Basemap: CARTO now answers every keyless tile with "API KEY REQUIRED", so with the owner's approval local development uses **Esri World Light Gray / Dark Gray Canvas** with their label layers (no key, credited on the map), swapped on theme change. `VITE_MAP_TILE_URL(_DARK)` still overrides per deployment; G-06 unchanged. CSP `img-src` allows only the tile host.
- Shared map layer `apps/web-ops/src/components/map/` (`BaseMap`, `MapPreview`, `markerIcons`, `tiles`): one implementation for the live map and the details preview; re-measures on resize (fixed blank tile areas).
- Markers per DESIGN_TOKENS §10.2/§10.3: report = circle, icon = category (flame, car, shield, heart-pulse, siren), fill = severity (neutral grey when not classified), critical halo, selection = separate outline ring; unit = rounded square with a car icon, fill = availability. Every marker has an `aria-label`; selection updates `aria-pressed` in place.
- Live map: map beside the queue filling the viewport, opens fitted to reports and units, independent Reports/Units toggles, design popup card (type, severity, status, waiting, reporter or anonymous badge, place and coordinates, Open report), map and queue share one selection.
- Report details: design header bar (type, reference, severity, status, then category · suggested authority · source · created · priority · waiting), Incident and location card with labelled rows and map preview, attachment tiles with image preview, reporter card with avatar, assignment card (unassigned state and suggested authority from the real type catalog), timeline rail with dots, role and name.
- Shared: severity pill text-only like the designs; Leaflet popup, zoom and attribution styled from tokens in both themes.

**Checks:** Web Ops Vitest 25 passed (new `map-markers.test.ts`), typecheck, lint, Prettier and build clean.

**Remaining differences:** actions, assignment details, AI data and chat (S6/S7/S8/S9); live indicator, notification bell and sidebar count (S6); Field units, Geographic alerts and Statistics screens (S7/S10/S11); markers stay grey until reports get a severity (S5/S6); popup has no nearest-unit line (S7).

# S4 — Identity reveal and the complete REST privacy suite, Track A (2026-12-09)

Plan: [docs/plans/S4.md](plans/S4.md), approved by the owner with decisions Q1–Q3.

## Done
- **Owner decisions:** Q1 failed attempts → `identity.reveal_failed` audit rows for staff, one JSON log line (user id, status) for a Citizen; Q2 the confirmation dialog says the server records the IP (it does, from the request); Q3 `reason` is bounded at **1000 characters** (code points, after trimming) in `openapi.yaml`, the FormRequest and the web-admin schema. `packages/api-types` regenerated in the same commit; Track B told in `CONTRACT_NOTES_TRACK_B.md` (no mobile impact).
- **A01 backend:** `POST /admin/reports/{reportId}/reporter-identity/reveal` (Reporting module). One transaction: anonymity check → `identity.reveal` audit row (actor, report, reason, IP; `old_value`/`new_value` null) → identity read. An audit-write failure returns 500 with nothing revealed and no SQL bindings in logs (`RevealNotRecorded`). `Cache-Control: no-store` on every response including 401 (`no-store` middleware ahead of auth in the priority list). Rate limit 10/hour per admin (`RATE_IDENTITY_REVEAL_PER_HOUR`). D-29 recorder wraps throttle, role and permission and records 403/404/409/422/429/500 outcomes. `AuditCoverageTest` now has no admin write left for a later slice.
- **A02 privacy suite (P1–P9):** another citizen's access (P2), dispatcher error bodies (P3), audit log after a reveal (P4), every failed reveal response (P5), log output for success, Citizen attempt and audit failure (P6), events, queued jobs and cache (P7), a route coverage guard that fails when a later slice registers a report route without a privacy case (P8), and a contract guard that `RevealedIdentity` has exactly one user (P9).
- **A03 shared packages:** `AUDIT_ACTIONS` mirrors the two new actions; i18n strings for pages 09–11 in ar/en, audit action labels and the `report` entity type. `packages/web-ui` `DialogContent` gained an optional `overlayClassName` (used for `bg-scrim-sensitive`).
- **A04 web-admin:** `/identity-reveal` with the restricted strip, request card (UUID check), confirmation dialog (mandatory non-blank reason with a 1000-character counter, mandatory statement, server-recorded IP note), result card (shown once, dropped on "Hide and close", new request or leaving the page; mutation `gcTime: 0`, no retry, no store, no storage) and the "Previous disclosures" panel from `listAuditLogs?action=identity.reveal` (only with `audit.view`). "Restricted area" nav section only with `identity.reveal`. The audit log page reads `action` and `entity_id` from the URL ("View entry in the audit log").
- **Traceability:** `S4: FR-037` in `docs/traceability/implemented.json`.

## Checks (local)
| Check | Result |
| --- | --- |
| Pest (`istigaba_test`) | 632 passed, 4,704 assertions (incl. 26 reveal feature tests and the privacy suite) |
| Pint, Larastan | Passed, 0 errors |
| `pnpm lint`, `pnpm typecheck` | Passed |
| `pnpm test` | Passed: web-admin 54 (8 new), web-ops 25, packages, Citizen 637, Field 245 |
| `pnpm openapi:lint`, `pnpm api-types:check` | Passed, 12 existing warnings, no type diff |
| `pnpm schema:drift`, `pnpm tokens:check`, `pnpm traceability` | Passed (30 declared IDs) |
| web-admin build | Passed |
| Real HTTP (local dev API, minted token) | 200 with the four identity fields and `no-store`; 409 named report; 422 blank and 1001-character reason; 403 Dispatcher; 401 no token — all `no-store`. Audit rows 20–24 in the dev DB hold reason and outcome, no identity. Today's dev log has no reporter identity value and no reason text. |

## Browser check of pages 09–11 (owner signed in, 2026-12-09)
Real Laravel (local dev DB) at 1440 × 900: Arabic RTL light and English LTR dark, with two real reveals of the dev anonymous report (audit rows #25 and #26 in the dev DB).
- **Matches the designs:** restricted strip with `identity.reveal`, request card with the three facts and the end-aligned red button, "Restricted area" nav group with the lock, confirmation dialog (sensitive header, audit warning, facts table, 2 px justification border, statement, cancel/submit order), result card (confidential header, "Not stored in the browser", identity rows, report/time/audit entry, recorded reason, notice, two actions), "Previous disclosures" refreshed after each reveal, and "View entry in the audit log" opening the audit log filtered to the action and the report. Dark mode uses the dark sensitive tokens with readable contrast. No console errors.
- **Fixed during the check:** English reasons in RTL (and Arabic in LTR) now keep their own direction (`dir="auto"`, the period was on the wrong side); the character counter read "1000 / 0" in RTL (now LTR-isolated); the statement checkbox now has `aria-labelledby` (the Vitest suite selects it by that name).
- **After "Hide and close":** no identity value in the DOM, `localStorage` or `sessionStorage` (only theme, language and the refresh token).
- **Remaining differences (accepted):** the IP row shows the server-recorded note instead of an address (owner decision Q2); the dialog keeps the corner close button (the design has none; kept for keyboard and screen readers); phone numbers are shown as stored, without the design's digit grouping; the demo admin's name is "System Administrator", so the actor line repeats the role.

## Open items
- Manual report `description` (`text`) is unbounded in the contract and in validation (seen while choosing the Q3 bound). Needs a decision in a later slice; not changed in S4.
- Privacy cases for WebSocket, notifications, chat, field and export arrive with S6, S7, S9 and S11; the P8 guard forces each new report route to add one.

## Next
- S5 (SOS) plan.

# S5 — SOS report, Track A (2026-12-09)

Plan: [docs/plans/S5.md](plans/S5.md), approved by the owner. Q1: SOS score row 195 / 295 / 395 / 495 (checked against D-11, D-25, I-10: a gap, not a conflict). Q2–Q5 as recommended.

## Done
- **Contract (own commit):** `createSosReport` description now states the idempotency rules (per user, 24 h, missing/non-UUID key → 400, replay ignores a different body and returns the current state, parallel request waits, only successes remembered, replays not rate-counted, score 495). Examples: SOS 201 with/without location, 200 replay, 422 `anonymous_sos_not_allowed`, `PublicSettings` `{ "sos_cancel_timeout_seconds": 5 }`. No schema change; `packages/api-types` regenerated. Track B told in `CONTRACT_NOTES_TRACK_B.md` (answers S5-G1, G2, G4; G3 stays open).
- **Support:** `IdempotencyStore` (cache only, stores the report id only, per-user scope, lower-cased key, cache lock 15 s / wait 10 s, `config/idempotency.php`); named limiter `sos` (3/min, 10/hour per user, `Limit::none()` for a stored key).
- **Reporting:** `POST /me/reports/sos` → `CreateSosReportRequest` (JSON object → 400, key → 400, `is_anonymous` → 422 `anonymous_sos_not_allowed`, strict GeoPoint) → `CreateSosReportAction` (seeded type by name, `is_anonymous = false`, `severity = critical`, `priority_score = 495.00`, first timeline row, internal `ReportCreated`) → `CitizenReportResource` (201 / 200). `anonymous_sos_not_allowed` added to `lang/{ar,en}/errors.php`.
- **H6 central fix (owner decision during S5):** P10 showed that a failed `reports` INSERT logged the SQL with its values: `reporter_id`, description, and the coordinates, which the spatial cast writes into the SQL text itself. Manual reports, anonymous ones included, had the same leak. `QueryFailureReport` now logs `database.query_failed` with SQLSTATE, connection and the SQL template with every quoted literal and number masked; the driver message is dropped. `tests/Privacy/QueryFailureLogTest.php` covers the anonymous manual report.
- **Privacy:** P10 (`SosPrivacyTest`): SOS identified to the dispatcher; a key reused by another citizen never returns the first citizen's report; no SOS body or coordinates in the key cache or logs (also on a failed insert). P8 map entry for `createSosReport`.
- **Web Ops (found in the browser check):** when markers overlap, a unit marker could hide a critical SOS. `reportMarkerZIndex` now stacks selected > critical > high > other reports and units (Vitest).
- **Traceability:** `S5: FR-006` in `docs/traceability/implemented.json`.

## Checks (local)
| Check | Result |
| --- | --- |
| Pest (`istigaba_test`, `memory_limit=512M`) | 679 passed, 4,977 assertions (incl. 31 SOS feature, 2 queue, 9 store/limiter unit, P10 and the H6 log case) |
| Pint, Larastan | Passed, 0 errors |
| `pnpm lint`, `pnpm typecheck` | Passed |
| Web Ops Vitest, build | 26 passed; build passed |
| `pnpm openapi:lint`, `pnpm api-types:check` | Passed, 12 existing warnings, no type diff |
| `pnpm schema:drift`, `pnpm traceability` | Passed |
| `pnpm test` | Web, packages and tooling passed. Mobile suites hit the known Windows Jest transform-cache `EPERM`; rerun with a separate cache: Citizen 637 passed (69 skipped), Field 219 passed + `missions.transitions` 26 passed in band |
| Real HTTP (dev API, minted citizen token) | 201 with `critical`, type `SOS عام`, location; 200 replay with the same id; 400 without key; 422 for `is_anonymous: false`; 429 + `Retry-After` on the 4th attempt in a minute (400/422 count); a replay still 200 while limited. DB row `severity = critical`, `priority_score = 495.00`. Today's dev log has no SOS coordinates. |
| GitHub Actions on `8438df1` | **Green**: API, JS, AI service and secret scan (run 48400414206). The first S5 push was red on the secret scan: two Pest constants named `*_KEY` hold made-up UUIDs (`generic-api-key`). A local gitleaks 8.30.1 run (checksum-verified, owner-approved download) confirmed the two findings; their fingerprints are in `.gitleaksignore`, as for the S0 and S7 cases. |

## Browser check (owner signed in, 2026-12-09)
Real Laravel (dev DB), 1440 × 900, Arabic RTL dark, English LTR dark and light, Arabic RTL light; two SOS reports (with and without location).
- **Queue:** both SOS first with 495.0, "Critical"/"حرجة" pill (text), source SOS, reporter name; unclassified manual reports after them.
- **Map:** the SOS with location is a critical marker (siren icon, red fill, halo, 34 px, label "SOS عام · Critical"); the SOS without location is not on the map. Popup: type, Critical, Received, waiting, reporter, coordinates, Open report; selection syncs with the queue.
- **Detail (no location):** header `SOS عام #A36C1D40`, Critical, Received, source SOS, priority 495.0, "No incident location was sent.", identified reporter with name and phone, timeline Received · System.
- **Fixed during the check:** a unit marker drew over the critical SOS when markers overlapped (see Done).
- **Remaining (later slices):** no live update when an SOS arrives; the dispatcher sees it on reload, refocus or "Refresh" (`report.created` broadcast, S6, owner decision Q4).

## Open items
- Manual report `description` maximum length: still open, to decide in S6 with `updateOperationsReport` (owner decision Q5).
- S5-G3 (`location` on `CitizenReportSummary`): open on Track B's side (their S5 Q4 (a)).
- The 12 manual-type priority rows: S6, when dispatcher classification sets severity.
- Local Pest needs `memory_limit` above 128M for the S3 media tests.
- Uncommitted local changes in Track B files (`apps/mobile-citizen/package.json`, `pnpm-lock.yaml`) were present during this session; not touched or committed by Track A.

## Next
- Track B: wire the mobile SOS flow to the real endpoint (contract notes S5).
- S6 (operations workflow, notifications, realtime): write `docs/plans/S6.md` for approval.

# S6 — Operations workflow, notifications and realtime, Track A (2026-12-10)

Plan: [docs/plans/S6.md](plans/S6.md). The owner delegated the whole slice for one unattended session ("plan, choose the suitable decisions, fix what is wrong, finish S6"). Every decision is recorded in S6.md §1 (S6-D1 … S6-D25) for review.

## Done
- **Contract (own commit):** manual and operator `description` ≤ 4000 characters (S5 Q5 → S6-D2); `close_reason` ≤ 1000; documented 409 codes (`invalid_state_transition`, `report_closed`, `report_already_closed`), idempotent review and mark-read, `unread_count` always sent, Arabic stored notification text. `packages/api-types` regenerated.
- **Notifications module:** `/me/notifications` list (own only, newest first, `is_read`/`type` filters with 400 on bad values, `meta.unread_count`), mark read (idempotent, 404 for another user's id), read all; `CreateNotificationAction` (row + `notification.created` on `private-user.{id}` after commit); `notifications:purge-read` scheduled daily (read rows older than 90 days, from `created_at`: the DBML has no `read_at`).
- **Workflow (Operations):** `POST …/review` (received → under_review; under_review is a 200 no-op; else 409), `PATCH …` (changed fields only, recalculated priority, one `report.edit` audit row with old/new values, `report_closed` 409, SOS type 422), `POST …/close` (every open state, reason 1–1000, `report.close` audit row with the reason, closure notification whose body is the reason, `report_already_closed` 409). Row lock per transition; a failed audit write rolls back report, timeline and notification and nothing is broadcast. D-03 (cancel the active assignment) stays with S7 (S6-D11).
- **Priority (FR-022):** the approved 12 × 4 table (S3 G-02) in `config/priority.php`, keyed by `report_types.id` (dev DB ids 1–12 verified), env-overridable per deployment; SOS keeps its own row; unmapped type → unclassified.
- **Realtime:** `laravel/reverb` 1.15.0; `POST /broadcasting/auth` outside `/api/v1` (Bearer JWT, `private-` names only); channels `operations` (active Dispatcher with `report.view`), `user.{id}` (own, every role), `field-unit.{id}` (own unit); events `report.created` (manual and SOS, via the internal `ReportCreated`), `report.status_changed` (operations and reporter projections), `notification.created`; envelope `{event, event_id, occurred_at, data}`, queue `broadcasts`, after commit. Events never carry a reporter name or phone, also for identified reports (S6-D4). Client events refused.
- **Privacy:** P11 `RealtimePrivacyTest` (every S6 WebSocket payload and its serialized job, channel targeting, no staff identity to the reporter) and P12 `WorkflowNotificationPrivacyTest` (review/edit/close success and error bodies, notifications reach only the reporter, audit rows) — the SLICES exit criterion "privacy suite covers WebSocket + notifications". P8 map entries for the three new routes; channel authorization tests (`ChannelAuthorizationTest`).
- **Shared packages (own commit):** `@istigaba/api-client` `authorizeChannel`, `broadcastingAuthUrl`, channel and event names, typed envelopes; `report_already_closed` moved to the contract codes; `@istigaba/config` `AUDIT_ACTIONS` + `report.edit`/`report.close`; `@istigaba/i18n` Web Ops strings (live indicator, bell, actions, edit and close dialogs) and audit labels, ar + en.
- **Web Ops:** live connection on `private-operations` and the dispatcher's own channel (events invalidate report, map and notification queries; refetch after reconnecting); top bar live indicator ("مباشر · آخر تحديث …", dot + text) and notification bell (unread badge, panel, mark read / all); detail header actions: Start review (received only), Edit data (design 07, changed fields only, previous severity), Close report (design 08, common reasons, reporter-visible reason, warning); close reason shown on closed reports; sidebar open-report count. Gated by `/me` permissions; 409/422 localized.
- **No new frontend dependency (S6-D23):** installing `laravel-echo`/`pusher-js` would have rewritten `pnpm-lock.yaml`, which holds uncommitted Track B changes; the stash route was refused by the safety guard. Web Ops uses its own Pusher-protocol client on the browser WebSocket (tested). Switching to Echo later is optional.
- **Docs:** REALTIME_EVENTS §1.1 (implementation), CONTRACT_NOTES_TRACK_B S6 (answers RT-G1…G5, N-G1…G3, N-G7), API_ENVIRONMENTS (Reverb + queue worker, emulator), VERSIONS, design index, `.claude/launch.json` `reverb` entry; traceability `S6: FR-011, FR-024, FR-028, FR-038, NFR-002, NFR-004`.

## Checks (local)
| Check | Result |
| --- | --- |
| Pest (`istigaba_test`, `memory_limit=1G`) | 774 passed, 5,780 assertions |
| Pint, Larastan | Passed, 0 errors |
| Web Ops Vitest, typecheck, build | 43 passed (17 new: workflow, bell, realtime client); typecheck and build passed |
| web-admin Vitest; api-client, config, i18n | Passed (api-client 35 incl. 4 realtime) |
| `pnpm lint`, `pnpm typecheck` | Passed |
| `pnpm openapi:lint`, `pnpm api-types:check`, `pnpm schema:drift`, `pnpm traceability`, `pnpm tokens:check` | Passed (12 existing lint warnings; 37 declared IDs) |
| Root scripts Vitest (error-code catalog drift) | 59 passed |
| `pnpm test` (whole workspace) | Passed: web-ops 43, web-admin 54, web-ui 83, api-client 35, config 21, i18n 8, mobile-auth 64, Citizen 709 (78 skipped), Field 245 (42 skipped); no Jest EPERM this run |

## Browser check (real Laravel + Reverb + queue worker, dev DB, dispatcher test account, 2026-12-10)
- **Live:** with Web Ops open on the live map, a citizen report created over the API appeared in the queue and the sidebar count went 6 → 7 within ~2 s, no reload (NFR-002/004). The indicator showed "مباشر · آخر تحديث" and moved with each event.
- **Workflow on an anonymous gas-leak report:** Start review → "قيد المراجعة" + timeline row by the dispatcher; Edit (severity High, area) → priority 390.0 (300 + 90), orange marker, "تم حفظ التعديلات"; Close with "مكرر" → "أُغلق", actions hidden, timeline row. Citizen side over the API: two notifications (status update, closure with body "مكرر"), report closed with the reason. Queue worker log shows each event broadcast in < 10 ms after commit.
- Checked in Arabic RTL dark and English LTR light; bell panel open/close (Escape).
- **Fixed during the check (own commits):** `/broadcasting/auth` had no CORS headers (preflight failed; Pest case added); the close reason was not shown on a closed report; the sidebar count was invisible on the active item; the live time used Latin digits.
- **Fixed in review:** the transition row lock (`FOR UPDATE` on a join) also locked the report type row; now `FOR UPDATE OF r`.
- **Remaining differences (accepted / later):** Start review has no design page (S6-D18, needs review); the bell panel has no design (needs review); chat column (S9) and "Assign to unit" (S7) not shown; selected severity buttons use the badge tokens with a solid border instead of the design's solid fill (contrast in dark mode).

## CI and dependencies
- `main` was already red before S6 was pushed: CI's `composer audit` failed on new advisories (Laravel 13.44.1, Carbon 3.15.1, Guzzle 8.6.0), first on Track B's runs 48449347191 and 48571960749. Fixed in its own commit: Laravel **13.46.0**, Carbon **3.15.2**, Guzzle **8.6.5** (no major bump). Two Laravel advisories publish malformed ranges that match every release ≥ 12 (PKSA-8qx3-n5y5-vvnd, PKSA-4hy6-m98j-dz9f); both are fixed in 13.46.0 and are listed in `composer.json` `config.audit.ignore` with the reason, to remove once upstream corrects them. Pest 774, Larastan, Pint green after the update.
- **GitHub Actions on `010b729`: green** (run 48590353617: API incl. dependency audit, JS, AI service, secret scan).
- Found after the rebase: Vitest read the local `apps/web-ops/.env` (now with a Reverb key) and opened a real socket when Reverb was running, so one test saw extra requests. The test config pins `VITE_REVERB_APP_KEY` empty (guard test added).

## Open items
- **D-03** early close cancelling the active assignment, and unit notifications: S7 (S6-D11).
- **S6-D8 residual risk:** an open WebSocket of a user deactivated mid-session stays open until it drops (re-subscription is refused; payloads are identity-free).
- **Local `.env` (not committed):** `apps/api/.env` now has `BROADCAST_CONNECTION=reverb` and generated `REVERB_*` values; `apps/web-ops/.env` has the matching `VITE_REVERB_*`. Without `reverb:start` + `queue:work` the API still works; events wait in the `jobs` table.
- Track B's uncommitted `apps/mobile-citizen/package.json` / `pnpm-lock.yaml` were left untouched and never staged.
- Optional: replace the Web Ops Pusher client with `laravel-echo` + `pusher-js` once the lockfile is clean (owner call).

## Owner decisions after review (2026-12-11)
- **Echo now (S6-D23):** Track B had committed its lockfile change (`1963607`), so `laravel-echo` 2.6.3 + `pusher-js` 8.6.0 went into Web Ops on a clean lock (diff: those two plus `tweetnacl`). The interim client is gone; channel auth still goes through `@istigaba/api-client` (`channelAuthorization.customHandler`); `onConnectionChange` drives the indicator. Browser check against Reverb: a new report reached the queue (6 → 7) without reload.
- **Events without name or phone (S6-D4):** confirmed; REALTIME_EVENTS §3.1 now says so.
- **Notification language (S6-D9):** translate on read. Rows stay Arabic; `GET /me/notifications` returns system texts in `Accept-Language` (verified on yesterday's rows: en "Your report was closed", ar "تم إغلاق بلاغك"); the close reason stays as written; events carry the stored text. Contract description updated, `packages/api-types` regenerated, Track B told (N-G1). Note: Symfony test requests default to `Accept-Language: en-us`, so Arabic expectations in Pest send `ar` explicitly.
- **Start review button:** kept as is.
- Checks: Pest 776, Pint, Larastan, Web Ops Vitest 43, typecheck, lint, build; `pnpm audit --audit-level high` clean.
- CI: run 48673851688 failed one Web Ops test on timing (first page render over Testing Library's 1 s default on the runner); `test/setup.ts` now allows 5 s. **GitHub Actions on `37f9f5b`: green** (run 48674377990).

## Next
- Track B: wire realtime and notifications to the real API (Contract Notes S6).
- S7 (assignments and field module) plan.

# S7 — Assignments and the field module, Track A (2026-12-11)

Plan: [docs/plans/S7.md](plans/S7.md). The owner delegated the whole slice for one unattended session ("plan, choose the suitable decisions, fix what is wrong, finish S7"). Every decision is recorded in S7.md (§1 answers to Track B S7-G1…G9 and N-G4, §2 S7-D1…S7-D19).

## Done
- **Contract (own commit, `packages/api-types` regenerated, Track B told):** `getMyFieldUnit` (S7-G1); three signed downloads that were missing for field reps and field action evidence (S7-D1); `FieldAssignmentSummary.completed_at/cancelled_at` (S7-G4); `listFieldAssignments` `report_id` filter, `active` and order (S7-G3, N-G4); `action_taken` ≤ 4000 and D-24 attachment limits (S7-G7); reassignment note ≤ 1000; 404/409/422 codes of every S7 operation; complete `reassignReport` example. The four assignment error codes moved to the contract list in `@istigaba/api-client`.
- **Assignments (FR-026, D-01, D-02):** assign (only from `under_review`; `active_assignment_exists` / `invalid_state_transition`; a partial-unique-index collision is `concurrent_assignment` with nothing stored), reassign (A cancelled and kept, B created, report back to `assigned`, note in timeline and audit reason, `same_unit`), history and active reads, `active_assignment` on the operations report. One `report.assign` audit row per write; a failed audit write rolls everything back (H4). Lock order is always report → assignment (S7-D2).
- **D-03 (deferred from S6):** `closeReport` cancels an active, not yet completed assignment in the same transaction, notifies the unit's representatives, sends `assignment.status_changed` (`cancelled`, `closed`) and names the assignment in the close audit row.
- **Field module (FR-021, FR-031–FR-033):** own-unit list (severity order for the Active tab, history, report filter), detail with the D-19 reporter (display name only; anonymous label), en route / on site / completed with both lifecycles, timeline and the reporter's notification in one transaction (`assignment_not_active` for cancelled missions), field action reports (on site / completed only, report media checks with EXIF strip, 30/hour), signed downloads, own unit read and update (`field_unit.updated`, location limiter 10/min). A representative without a unit gets 403.
- **FR-039:** `AuthorityGateway` with the simulation bound by default (replaceable), a queued after-commit exchange that logs an identity-free payload (no reporter field at all) with the report type's authority; a gateway failure never touches the assignment. Admin list `GET /admin/simulated-integration-logs`.
- **Notifications:** reporter `assignment` (assigned / reassigned) and `status_update` (en route / on site / completed); unit `assignment` (new mission, cancelled by reassignment, cancelled by closure). Stored Arabic, translated on read; matching now uses title and body (two cancellation texts share a title).
- **Realtime:** `assignment.created`, `assignment.reassigned`, `assignment.status_changed`, `field_unit.updated` (also on the admin unit writes) and the field form of `report.status_changed`. Operations assignment events leave `assigned_by` out (S7-D18).
- **Privacy:** P13 `FieldPrivacyTest` — the whole S7 flow over REST and WebSocket, notifications, audit rows and simulated payloads, for anonymous and identified reports; P8 map entries for the 8 new report routes.
- **Exit criteria:** `TransitionTableTest` runs every dispatcher operation against every report state and every mission operation against every mission state, plus a full lifecycle walk with a reassignment; `ActiveAssignmentIndexTest` proves the partial unique index.
- **Shared packages:** realtime names and payload types for the S7 events, `report.assign` in `AUDIT_ACTIONS`, Web Ops strings and the audit label (ar + en).
- **Web Ops:** design p06 dialog (assign and reassign; suggested-authority filter, distance from the unit's last location, offline and current units disabled, note, localized 409 codes), assignment card (active unit, mission badge, stage times, history, field action reports and attachment), D-03 warning in the close dialog, design p09 field units page (counts, filters, table, map), sidebar entry, live refresh on the S7 events.
- **Docs:** REALTIME_EVENTS (S7 events, S7-D18), STATE_TRANSITIONS (approved permission codes, unit notification on D-03, field action errors), Track B notes (S7 section), design index, `apps/api/CLAUDE.md` rate-limit row, traceability `S7: FR-026, FR-031, FR-032, FR-033, FR-039`.

## Checks (local)
| Check | Result |
| --- | --- |
| Pest (`istigaba_test`, `memory_limit=1G`) | 950 passed (≈175 new S7 tests) |
| Pint, Larastan | Passed, 0 errors |
| Web Ops Vitest, typecheck, build | 53 passed (10 new in `dispatch.test.tsx`), typecheck and build passed |
| api-client, config, i18n, root scripts | 35, 21, 8, 59 passed |
| `pnpm lint`, `pnpm openapi:lint`, `pnpm traceability` | Passed; OpenAPI lint now has **0 warnings** (the 12 earlier ones all came from the incomplete `reassignReport` example, S7-D19) |
| GitHub Actions on `4826d09` (backend + contract) | **Green** (run 48682092318) |
| GitHub Actions on `b12672c` (whole slice) | **Green** (run 48683590563). Run 48683272513 on `d70a638` failed the error-code catalog check: a STATE_TRANSITIONS row put state names in backticks in the 409 column; fixed in `b12672c`. |

## Browser check (owner's dispatcher session, real API + dev DB, 1440 × 900, 2026-12-11)
- **Design 09** (`/field-units`): counts, filters, table and map with legend; Arabic RTL light and English LTR dark. Matches the page; the dev unit `test` at (22, 132) pulls the map to world zoom (data, not code).
- **Design 06 flow** on the anonymous theft report #A36B5B68: Start review → "إسناد لوحدة" → dialog with the suggested authority (Police) preselected, distances, availability badges, side map and info callout; submit disabled until a unit is chosen → assigned to شرطة المزة 2: status "حُوّل إلى وحدة", card with unit, "مُسندة" badge and time, timeline row by the dispatcher, button switched to "إعادة الإسناد", reporter still the anonymous label.
- **Reassign dialog:** current unit disabled and labelled "الوحدة الحالية", optional note with counter, reassign info. Cancelled (no reassignment made).
- **Design 08 + D-03:** the close dialog shows "ستُلغى المهمة النشطة لوحدة شرطة المزة 2 ويُبلَّغ ممثلوها." Not closed.
- **Fixed during the check:** unit radios were announced as their id ("2") instead of the unit name (now `aria-label`, Vitest added); distances and times used Latin digits in Arabic (now `ar-SY` like the rest of the console); the counts showed 0 while loading (now "—"); a success notice stayed in the old language after a language switch (the notice now keeps its key, also for the S6 notices).
- **Not checked:** live updates (Reverb on :8080 was not reachable from the pane during the check: "Offline/Connecting"); en route / on site need the field app or the API.

## Open items
- **O-1 decided (2026-12-11):** 429 documented on `PATCH /field/unit` (`x-rate-limited`, `TooManyRequests`), `packages/api-types` regenerated, Track B told. `PUT /me/location` still lists no 429.
- Track B: S7-mobile P5b (own unit read), P6 (notification → mission via `report_id`), P7 (field realtime) can start on the real API.
- Field-unit page legend shows units only (design 09 also lists report severities because its map shows reports); no design for the assignment card's history and field action list.

## S7 integration verification (owner request, 2026-12-11)

Stack: Laravel API (`php -S` on 127.0.0.1:8000), Reverb on 8080, `queue:work --queue=broadcasts,notifications,alerts,default`, Web Ops (Vite, 5173), dev DB with `DemoSeeder` data. Web Ops ran as the owner's dispatcher session; the API calls of the demo dispatcher, field representatives (`police.rep`, `civil.rep`) and citizen used short-lived access tokens minted locally for those demo users (no passwords). A Node pusher-js client subscribed like the real apps (`/broadcasting/auth`, Bearer) to `private-operations`, `private-field-unit.2`, `private-field-unit.3` and the reporter's and both representatives' `private-user.*` channels, logging every event. Three new reports were created for the check ("S7 check: lifecycle / reassign / earlyclose"); no existing report was closed. Screenshots: `docs/verification/S7/`.

**1. Full field lifecycle (R1, identified, assigned in the Web Ops dialog to شرطة المزة 2):**
- API: assign 201; field list by `report_id` 200 (N-G4 path); detail 200 with `{is_anonymous: false, display_name}` only (D-19); en route / on site / completed 200 each; field action before on site 409 `invalid_state_transition`; skip to complete 409; field action on site 201 (multipart); repeat complete 409.
- DB: assignment `mission_completed` with `en_route_at`, `on_site_at`, `completed_at`; report `mission_completed`; timeline received (system) → under_review, assigned (Dispatcher) → en_route, on_site, mission_completed (Field Unit Representative); one `report.assign` audit row; one field action; one simulated authority log («الشرطة»).
- Notifications: reporter under review, assigned, en route, on site, completed (read back in English through `Accept-Language`); unit "new mission".
- WebSocket: per step `report.status_changed` (operations + reporter), `assignment.status_changed` (operations + unit 2), field `report.status_changed` (unit 2), `notification.created` (reporter); assignment `assignment.created` on operations, unit 2 and the reporter.
- Web Ops (no reload): status, mission badge, stage times, timeline and the field action report appeared within about a second of each step.

**2. Reassignment (R2, anonymous):** assigned to unit 2 and en route over the API, reassigned in the Web Ops dialog to دفاع مدني المزة 1 with a note. Web Ops: new unit active, old one "Cancelled" in history. Old unit: next step 409 `assignment_not_active`, can still read its cancelled mission (anonymous label only), history lists it; notification "Your unit's mission was cancelled … reassigned". New unit: mission listed, notification "New mission". Civil rep reading the police assignment: 404. Events: `assignment.reassigned` to operations (both assignments), unit 2 (cancellation only), unit 3 (new mission), reporter `{report_id, status}`.

**3. Early close (R3):** assigned to the civil unit, en route, closed in Web Ops (dialog showed the D-03 warning naming the unit). Report closed with the reason; assignment `cancelled`; audit `report.close` with `cancelled_assignment_id`; unit notification "… report closed"; reporter `closure`; `assignment.status_changed` (`cancelled`, `closed`) on operations and unit 3, field `report.status_changed` `closed`; civil rep next step 409 `assignment_not_active`, mission readable as cancelled; Web Ops open count 10 → 9 live.

**4. Realtime:** new reports reached the queue live (7 → 10); unit availability/location (`PATCH /field/unit`) reached the field units page live (counts and row). 79 captured payloads scanned: no reporter or staff name, phone, email or user id (only the fixed "Anonymous Reporter" label in one `report.created`). Channel auth refused the police rep on unit 3, operations, the citizen's channel and non-private names (403).
- **Reconnection:** Reverb stopped → Web Ops "Reconnecting…"; a unit change made while down was not shown; Reverb restarted → Web Ops "Live" again, re-subscribed and refetched (the change appeared); the listener re-authorized all six channels and received the next event.
- **Fixed during the check:** a broadcast that failed while Reverb was down was dropped (STATE_TRANSITIONS §2.3 says it is retried). Every enveloped event now carries `tries = 5`, `backoff = [2, 5, 10, 30]`, same `event_id` (test `EnvelopedBroadcastRetryTest`). Re-checked live: attempts 1–3 failed with Reverb down, attempt 4 delivered after the restart.

**5. Rate limit:** real HTTP: `PUT /me/location` returns 429 `rate_limited` with `Retry-After` on the 11th call in a minute (counted before validation). With the owner's approval it is now documented in `updateMyLocation` (`x-rate-limited`, `TooManyRequests`); `packages/api-types` regenerated; a Pest test proves one shared counter for `PUT /me/location` and `PATCH /field/unit`.

**Checks:** Pest 952 passed; Pint, Larastan 0 errors; Web Ops 53, web-admin 54, packages and root scripts passed; Field 245 and Citizen 850 passed; lint, typecheck, OpenAPI lint (0 warnings), `api-types:check`.

**Limitations:**
- **Field application UI not verified:** `mobile-field` runs only as an Expo dev client (no web build); its screens were not run here (Track B, S7-mobile P8a/P8b). The field side was verified through the real field API and the field WebSocket channel the app uses.
- A client that is offline for longer than the retry window (~47 s) misses events by design and resyncs over REST on reconnect (Web Ops does).
- Dev data changed by the check: the three "S7 check" reports (R1 mission completed, R2 assigned to دفاع مدني المزة 1, R3 closed) and the earlier #A36B5B68 (assigned to شرطة المزة 2). Unit 2 was restored to available and its original coordinates (its `location_updated_at` moved).
- "Location updated" shows the time only; a unit last seen on an earlier day reads like today (no design for the date).

## S7 Field-unit last seen (owner request, 2026-12-11)
- Web Ops field units page and assign dialog show "Location updated" as relative time: just now (< 1 min), N minutes ago (< 60 min, Arabic six plural forms), today HH:mm, yesterday HH:mm, otherwise date + time; "never" when no fix. `ar-SY` digits in Arabic, `en-GB` in English; re-renders every minute. Strings in `packages/i18n` (`web.ops.lastSeen.*`). Vitest `last-seen.test.ts` (6 tests, FR-021/NFR-022). Commits bcf783c, 9d82a5e; CI green. Replaces the "time only" limitation above.

## S7 Field app UI check (Pixel 8 emulator, 2026-12-11)

Setup: native debug build of `apps/mobile-field` (owner approved generating the git-ignored `apps/mobile-field/android/`; JDK 17 at `%USERPROFILE%\.jdks\ms-17.0.18`, NDK 27.1.12297006, CMake 4.1.2 via the ignored `android/local.properties`; no Track B file changed). Metro `start:api`; API on 127.0.0.1:8002 (`php -S` with `upload_tmp_dir`); owner signed in as a شرطة المزة 2 representative. Screenshots: `docs/verification/S7/mobile-field/`.

**Verified in the app (real API):**
- Sign-in by the owner; session restored after an app restart.
- Missions list (design 02): Active (1) with type, short id, severity label, status badge and "Assigned today 15:50"; empty state after completion.
- Mission detail (03): anonymous reporter label only, stepper with times, coordinates, Directions (opens Google Maps), report photo.
- En route (04) and On site (05): each step updates the stepper and header badge.
- Field action report (06) with one photo from the system photo picker: 201; stored file 7 371 bytes, JPEG, the planted `GPS-SECRET` EXIF removed (D-23); shown on the mission with author and "1 attachment".
- Mission completed: confirmation dialog, then the completed screen (07); server: assignment and report `mission_completed`, unit back to `available`.
- Unit (09): availability change saved (PATCH 200), the response fills "Unit location · updated 16:07" (13:07 UTC, correct local time) and coordinates; foreground-only location prompt (no "all the time"); with device location off the localized error is shown.
- Notifications (10): empty state. Correct for this account: it was created at 15:45, after the 12:50 assignment, so the "new mission" notice went to the unit's other representative.
- Language and theme: Arabic RTL (tabs, navigation, cards and chevrons mirrored, app restarts to apply) and English LTR; Dark and Light; choices persist across the restart. Restored to English + System afterwards.

**Not verified in the app:**
- Realtime and reconnection: the Field app has no WebSocket client (S7-mobile P7). Updates arrive only by REST on screen focus or refetch. The field channel itself was verified in the integration check above.
- A successful "Update location now": the emulator asks for Google Location Accuracy consent, which was declined (owner's decision to accept).
- A notification list with items and tap → mission (would need a new assignment; existing test data left as is).

**Track B gaps found (Field app, not Track A):**
1. No realtime client (`private-field-unit.{id}`), so no live mission/cancel updates (P7).
2. Unit screen never reads `GET /field/unit` (S7-G1, available): current availability is not shown or preselected and is forgotten after a restart; no map preview, no location shown until a PATCH.
3. History tab is a placeholder; `GET /field/assignments?active=false` is available (S7-G3).
4. Mission detail and completed screens: no map preview and no address line (design 03/07); banner without icon.
5. A 422 on submit shows a generic message instead of the field error; attachment size shows "0.0 MB" for files under 50 KB.
6. Dev-only: "API: Real API" badge covers the Missions tab label; a require-cycle LogBox warning at start.

**Environment note:** the shared dev API on :8000 (started without `-d upload_tmp_dir`) rejects every upload with "unable to create a temporary file" (422 `attachment`). Not an app or API bug; the `.claude/launch.json` entry "api (dev DB, uploads, 8002)" starts a correctly configured instance.

**S7 status:** Track A scope (API, contract, Web Ops, integration) done and verified. S7 is **not closed** while the Field app gaps 1–3 (Track B) remain and realtime is unverified on the device. Dev test records are kept (#A36B5B68 now `mission_completed` with one field action and photo; unit 2 `available`). S8 not started.

## S8 — plan approvals and S8a steps A9, A1, A2 (2026-12-14)

Plan: `docs/plans/S8.md` rev. 11 (technical content frozen at rev. 10; owner approvals in §7 and §5.1, dated log in §10). Feasibility study rev. 9. Track A only.

**Done (local commits on `main`, not pushed):**
- `be817aa` docs: S8 plan rev. 11 and feasibility study rev. 9.
- `635428e` **A9** `ApiError.fallback` in `packages/api-client` (`'manual_report' | undefined`; unknown values ignored). Tests first; JS gates green.
- `9e2459f` **A1** contract: 413 on the four AI draft writes (6 MiB audio, 32 KiB JSON), new 422 `input_too_long` (text create), `extracted_description` maxLength 4000, named examples on all six operations, error/expiry/timing/quota/terminology descriptions; `packages/api-types` regenerated; `input_too_long` in the error-code catalog and both locales; S8 Contract Notes for Track B. One Track B line (`packages/mobile-auth/src/errors.ts`, placeholder `input_too_long: null`) added with the owner's approval so `tsc` stays green; Track B owns the final `input_text` mapping. Redocly lint clean, drift test green, Pest 952/952, Track B Prism tests 27/27 against the new examples.
- `cb3e539` **A2** additive migration `2026_12_14_000001_add_s8_columns_to_ai_extractions` (`stt_model_version`, `nlp_model_version`, `expires_at` + index; backfill on non-confirmed rows); DBML and `erd-explanation.md` updated; migration test (up, down, backfill); "Database migration" item in the Track B notes. Pint, Larastan, Pest 955/955, `migrate:fresh` on the test DB and schema drift clean.

**Next:** owner approves the push; then tell Track B to pull, run `/sync-track-a` and `php artisan migrate` (A9 and A1 notes included). Remaining S8a steps with all gates approved: A0 (CLAUDE.md fixes only), A3, A4; then A5 → A6 (H1 sign-off as its exit criterion) → A7; A8 waits for G-METRICS / G-TESTPLAN.

**Blockers / open:** S8b items unchanged (people, rubric, data, gold, licenses). The local dev database still needs `php artisan migrate` (only the test DB was migrated). CI not yet run for these commits.

## S8 — steps A4 and A3 (2026-12-14)

**Done (local commits on `main`, not pushed):**
- `b868a0b` **A4** Laravel side: T-START (`ISTIGABA_START_NS` in `public/index.php`) and a monotonic `Deadline`; `bootstrap_ms` in the access log; `HttpAiServiceGateway` (only audio or `{text}` + request id + internal key; connect 1 s, total min(cap, remaining − 2 s), no call under 1 s; extract retried once only after a connect-phase failure or an early `busy` with ≥ 8 s left; transcription never retried; ERR-MAP classification); `AiComponentUnavailable` (503 + `fallback: manual_report`) and `AiInputTooLong` (422 `input_text`); `AiDraftQuota` (reserve before the call, release when no inference ran; U-4 resolved: native `RateLimiter::decrement`); redaction of descriptions/source text; `config/ai.php` (assistant off). Guzzle 8 reports "never connected" as a typed `ConnectException`, which is how the connect phase is detected. Pint, Larastan, Pest 1016/1016.
- `2d7fe21` `python-multipart==0.0.34` (G-DEP-S8A), locks regenerated, no other package changed, pip-audit clean.
- `669c57a` **A3** ai-service: `/transcribe` and `/extract` behind the internal key and the off-by-default gates; fakes in `tests/` only; temp audio deleted on every path; L-2 windows, L-3 48-window limit before inference, L-4 busy, L-6; registry with SHA-256 manifests; OpenAPI snapshot regenerated. ruff, mypy strict, pytest 58/58.

**Next:** owner approves the push. Then A0 (CLAUDE.md fixes, G-DOCS approved): `apps/api/CLAUDE.md` still states the old AI client rule (90 s / 30 s, 1 retry) and placeholder slugs and thresholds, and `apps/ai-service/CLAUDE.md` still lists placeholder slugs and "description = cleaned input text" from the ai-service; the code follows the approved plan (Q10, C1, A-4). Then A5 (draft endpoints).

**Open:** CI not yet run for these commits. Nothing in A3/A4 changes the contract or a shared package, so Track B needs no action.

## S8 — step A5 and housekeeping (2026-12-14)

**Done (local commits on `main`, not pushed):**
- Local dev DB `istigaba` migrated (`2026_12_14_000001_add_s8_columns_to_ai_extractions`, batch 2; additive, nothing destructive).
- `275ebc0` Track B notes: one ordered list of open actions at the top of `CONTRACT_NOTES_TRACK_B.md`.
- `f1ef7cc` `VERSIONS.md`: python-multipart (A3); the encoder is chosen on dev under C2, not pinned.
- `d7fbd9c` **A5.1** draft model, transition table, C1 slug map, T3 cleanup, body caps.
- `904a27f` **A5.2** text create; DB-TO write; D-1..D-10 on PostgreSQL 18 with real commits (D-7A backend terminated: no row, reconnect; D-7B client cut after COMMIT through a test-only TCP relay: row complete).
- `b0d72fe` **Reporting** (own commit, owner-approved scope): `ReportMediaProbeTimedOut` / `ReportMediaProbeUnavailable` extend `InvalidReportMedia`, optional probe timeout (default 8 s); existing Reporting and Assignments tests unchanged and green.
- `abf4f31` **A5.3** voice create with VAL-1 V-a guards; zero audio files and no staging folder on every path (success, transcribe failure, probe timeout, transcription timeout, ai-service unreachable, extract failure, DB failure, invalid media, probe start failure).
- `a3d298c` **A5.4** get/update/cancel, `CitizenAiDraftResource`, five routes; contract-validated HTTP tests; route authorization green.
- Gates before every commit: Pint, Larastan, full Pest (1141/1141 at the end).

**Next:** owner approves the push; then A6 (confirm → report, operations projection, privacy suite; H1 sign-off as its exit criterion) and A7 (purge job).

**Notes:** the AI create endpoints stay 503 + fallback until activation (`AI_ASSISTANT_ENABLED=false`). CI not yet run for these commits. Track B: nothing new beyond the ordered list.

## S8 — step A6 (2026-12-15)

**Done (local commits on `main`, not pushed):**
- `44ee5f5` **Reporting** (own commit): `CreateAiBotReportAction` (source `ai_bot`, status `received`, anonymity, T5 description, severity, device location, location text, PriorityMatrix score, first timeline row, `report.created` after commit; SOS refused).
- `0e4084d` **Contract fix** (owner-approved): confirm 422 schema `oneOf` → `anyOf` (the PHP validator ignores `unevaluatedProperties`, so a `validation_failed` body matched both); `api-types` output unchanged.
- `0e2498b` **Confirm**: row lock, 404 after the lock for expired/foreign, replay 200 with nothing created, 409 cancelled, 422 `report_type_required` (new ar/en message), SOS 422, description > 4000 → 422; draft `confirmed`, `report_id`, `confirmed_at`, `expires_at` NULL. Shares `throttle:manual-report`; replay exempt through a hook registered by AiDrafts. Privacy map + P14 started.
- `98f386f` **Operations projection + privacy suite**: `ai_extraction` (input mode, type, severity, location text, T5) on operations responses for AI reports, null otherwise; P14: no source text, transcript, model version, confidence, expiry or identity on operations REST, field REST, WebSocket and notifications; T5 equals `reports.description`.
- Track B notes: "AI draft operations — what the app shows" (all six operations, every error and its UI, 503 fallback, 168 h expiry and 404).
- Gates before every commit: Pint, Larastan, full Pest (1171/1171 at the end).

**Owner action:** A6's exit criterion is the **H1 privacy review sign-off**, recorded after the privacy tests pass (they do: `tests/Privacy/AiDraftPrivacyTest.php` P14 and the P8 coverage map). Until it is recorded, A6 isn't formally closed.

**Next:** A7 (purge job and R-MON health check). CI not yet run for these commits.

## S8 — H1 sign-off and step A7 (2026-12-15)

**Done (local commits on `main`, not pushed):**
- `2a36da5` H1 privacy review sign-off recorded in `docs/plans/S8.md` §10 (owner, 2026-12-15, based on the passing `tests/Privacy` P14 and the P8 coverage list). A6 closed; G-OPS-PRIVACY fully approved.
- `ffc16d0` **A7.1** purge: batches of 1000, oldest first, `FOR UPDATE SKIP LOCKED`, per-batch statement timeout (60 s), 10-minute budget checked between batches, heartbeat on completion, `ai_drafts.purge.failed` on failure. Tests P-1, P-2 (real lock on extra connections), P-3, P-5.
- `f9ab294` **A7.2** R-MON: oldest-eligible age and heartbeat age on the DB clock; OK / WARNING 45 / CRITICAL 75 / BREACH 120; log line `ai_drafts.purge.health` (counts only). Schedule: health every 5 min registered before the purge every 30 min (`withoutOverlapping(20)`, `runInBackground()`). Tests: levels, P-4, log line, schedule.
- Gates before every commit: Pint, Larastan, full Pest (1196/1196 at the end).

**Not done here:** P-6 (capacity on a production-class database) is S8b (B10). On the production host (U-10, U-23): run the scheduler every minute, route the `ai_drafts.purge.health` levels to a person, and alert when no health line appears for 15 minutes.

**Next:** A8 needs G-METRICS / G-TESTPLAN (still Pending). A10 (S8a close-out) after A8. CI not yet run for these commits.

## S8b — synthetic dataset pilots (2026-12-15 / 2026-12-16)

**Done (draft only, nothing committed or pushed):**
- `docs/plans/S8b-synth.md` (draft v3): synthetic-data design, 14-governorate stratification, splits, honest NFR-005 wording, injury and illness scale v0.5, dialect review results, scale-up run plan (§14, **not approved**), decision log (§15).
- Pilots outside git (`%USERPROFILE%\istigaba-ai-data\`): pilot 1 (130 items, kept 90.8 %), pilot 2 (210 items, 14 governorates, kept 94.3 %), pilot 3 (70 items, tools v2, kept 95.7 %). Dialect review of pilot 2 (ChatGPT, AI-assisted): 179 general Syrian / 29 local / 2 no.
- Tools v2 (`synth-tools-v2`, outside git) with the review rules, pilot-3 findings F-1..F-5, IS-1..IS-6 and the theft levels; dry-run checked, no text generated with them after pilot 3.
- Decision register: `docs/plans/S8.md` §7.2 (G-D5, GP-0, C4) and the fifth owner record in §10.

**Pending:** SEV-U/H/R; generator terms of use; the theft `critical` anchor clarification; GeoNames download and gazetteer v2; the role of the 100 ChatGPT supplementary examples; approval of the §14 scale-up plan.

**Next:** Colab preparation and the Whisper benchmark (next stage, in parallel); A8 still waits on G-METRICS / G-TESTPLAN.

**Update (2026-12-16):** theft clarification recorded: armed robbery currently in progress = `critical` (takes precedence), weapon or explicit threat otherwise = `high`, in progress or within the last hour = `medium`, discovered later = `low`. Rubric row (feasibility §5.8), card hints and verifier text aligned through one rule module; 12 tests pass; sampler dry-run only. No longer pending: the theft clarification.

**Update (2026-12-16, theft evidence fix):** `theft_level()` now requires all stated evidence for `low` (later discovery, offender gone, nobody hurt) and never infers it; unknown time is not "later". Patterns outside the approved policy (U1 unknown time, U2 offender present or not stated as gone, U3 injury without weapon/threat, U4 injury status not stated) are exposed as uncovered: no theft default-severity or resolved cards are sampled, and the verifier marks them `theft_uncovered`. 20 tests pass; sampler dry-run only. **Open:** owner decision on U1–U4 and on the theft type default.

**Update (2026-12-16, SEV-U/H/R):** owner approved SEV-U = U-a, SEV-H on, SEV-R = R-b. Recorded in `docs/plans/S8.md` (register and fifth owner record), feasibility §5.8 (options, examples 19 and 21) and `S8b-synth.md` (§12, §14.1, §15, §16). Tools v2: rules in `rubric_rules.py`, three new card scenarios, verifier text; 37 tests pass (17 SEV, 20 theft); dry run only. No pilot label changes (the pilots already used these options). **Rubric not fully closed:** theft patterns U1–U5 need owner decisions (§16.3); SEV-E remains a separate pending item.

**Update (2026-12-16, SEV-E and theft U1–U5):** owner approved SEV-E and theft U1–U5. Test-first: new tests failed before implementation (theft 35 of 36, SEV 17 of 35), then all 71 pass. Shared rules in `synth-tools-v2/tools/rubric_rules.py` (`apply_escalator`, `theft_decision` with basis flags, `THEFT_SCENARIOS`, `ESCALATION_CASES`); sampler and verifier text derived from them; `theft_uncovered` removed. Dry run 672 cards × pilot/train/dev/test: 0 rule mismatches, 0 leaks. Docs: `S8.md` register, feasibility §5.8, `S8b-synth.md` §11.3, §14.1, §15, §16. Pilot outputs untouched. Remaining: C4 formal sign-off; two rule interactions to confirm; stratified theft/SEV scenario quotas proposed for §14; generator terms; GeoNames; supplementary examples' role; §14 approval.

**Update (2026-12-16, rubric corrections before C4 closure):** owner confirmed the two rubric interactions. Corrections A (resolved theft with injury → step 3b), B (U4 `low` wording and three `low` paths), C (SEV-H not-knowing enforced), D (SEV-U with E1–E3) implemented test-first (theft 7 of 49, SEV 10 of 41 failed first; quota tests couldn't import), now 102 of 102 pass. Quota design E (`tools/quotas.py`, sampler `--quotas`) proposed with exact counts; dry runs for pilot/train/dev/test: 0 mismatches, 0 leaks, SEV quotas exact, 1 re-leveled dev card. Feasibility study now marks the human-annotation route as superseded. C4 stays pending owner approval; §14 not approved.

**Update (2026-12-16, consistency audit before C4 / §14):** A conflicting resolved + in-progress theft → `insufficient` (rubric step 8), actual armed robbery stays `critical`; B rubric v0.5 synchronized (feasibility §5.8, shared scale in `rubric_rules.py`, verifier generated from §5.8; 21 worked examples re-evaluated, example 2 → `high`); C quotas = minimum kept quotas with binomial issuance (4,858 cards at 95 %, 4,984 at 99 %, vs 4,592 in §14) and deterministic max-flow selection with top-up; D re-level fallback reviewed, quota-aware sampling recommended; E `S8.md` reconciled with the synthetic route. Test-first; 111 of 111 pass (102 recorded for the previous step). Dry runs only. C4 and §14 pending.

**Update (2026-12-17):** owner closed C4 (rubric v0.5 approved as a whole). Recorded in `S8.md` (register, G-RUBRIC, §7.4, owner record), feasibility §5.8 heading and `S8b-synth.md` (§3 risks, §8, §14.1, §15, §16.9). Tests re-run before recording: 111 of 111 pass. Still pending: §14 scale-up plan (issuance option, quota-aware sampling), generator terms, GeoNames, supplementary examples' role. No generation, training, commit or push.

**Update (2026-12-17 / 2026-12-18, §14 approved):** owner approved the S8b-synth §14 scale-up plan with 95 % per-cell issuance (3,486 / 630 / 742 = 4,858 cards) and one targeted top-up batch per split. Implemented test-first: quota-aware severity planning (quota cards reserved before severity sampling; re-level fallback removed); 3 of 15 new quota tests failed first, now the complete suite passes 114 of 114. Updated §14.3 (issuance table, exact governorate allocations), §14.7 (≈ 13–16 h, 5–7 sessions, ≈ 21 M tokens), §14.1, §15, §16.10, `S8.md`. Dry runs only (0 re-levelled cards). Supplementary examples stay excluded. Next prerequisites: generator terms-of-use check (owner), GeoNames download and gazetteer v2.

**Update (2026-12-18, P-4 done):** GeoNames `SY.zip` (CC BY 4.0) downloaded outside git; gazetteer v2 built with `tools/build_gazetteer_v2.py` (715 places, 47–56 per governorate; v1 kept as backup; foreign-place, generic, military and land-parcel names excluded). Partition dry run: 9–11 test-only places per governorate. 114 of 114 tests pass on v2; quota dry runs 0 leaks, 0 re-levelled cards. Remaining before generation: P-3 generator terms-of-use check (owner).

**Update (2026-12-18, P-3 checked; Colab and Whisper plan drafted):** the owner checked the generator terms of use; P-3 recorded as **checked by the owner** (owner's own check) in `S8b-synth.md` (status, §14.1, §15, §16.12) and `S8.md` (header, B3 row, sixth owner record). All §14.1 preconditions are met; **scale-up generation not started** (needs the owner's go); the 100 supplementary examples stay excluded. Drafted `docs/plans/S8b-colab-whisper.md` (B5 Colab preparation, B8 Whisper dev benchmark): gate check (G-DEP-TRAIN, G-DEP-INF blocked on G-D9 + compatibility report; G-DL blocked per item on G-D8 + M-LIC; G-SPEECH pending, and its speech gold set conflicts with the no-external-participants decision; M-WER pending), Colab/Drive guard design, local-only benchmark (SYRA can't go to Drive), tests-first list. Nothing installed, downloaded, uploaded or run. **Next:** owner answers Q-1..Q-10 of that plan.

**Update (2026-12-19/20, S8b execution: Colab preparation, Whisper benchmark, B3 in progress):** owner approved the plan Q-1..Q-10, G-D9, G-DEP-TRAIN/INF, G-D7, G-SPEECH (research evaluation), M-WER, scoped G-DL, and B3 generation (S8.md seventh owner record); owner accepted the SYRA license. Done here (uncommitted): compatibility report; separate speech-bench and train-local environments; training scaffold (`apps/ai-service/training/`: resumable multi-task training, ONNX export with parity, Drive upload guard, generated Colab notebook, runbook); speech tooling (`apps/ai-service/eval/speech/`). Local smoke: resume reproduces the uninterrupted weights exactly; ONNX parity passes. Whisper (local RTX 4050, SYRA): 72 configurations, no OOM; VAD removes non-speech hallucination; selected large-v3 CUDA fp16 beam 5 VAD `ar`; held-out WER 0.299 / cross-source 0.326; not emergency speech (limitations in `docs/ai-service/whisper-benchmark-s8b.md`). B3 (separate session): test and dev frozen; train in progress (1,576 kept after 8 of 17 waves), with owner decisions on S-4, S-2 and the dev 1/2 exception. **Next:** finish B3 train; owner runs the Colab smoke, then real training per candidate; dev comparison (G-D2). Nothing committed or pushed.

**2026-12-20 — Track A S8b continuation [FR-013..018, NFR-003, NFR-005, NFR-014].** Resumed the existing w17 blind files. B3 train frozen at 3,000 with one 11-card Codex top-up and independent fresh verifier, no shortfalls. S-8 owner spot-check requested (local AI_DATA_DIR/S8-B3-owner-spot-check.md). See S8b-synth §17.4 for hashes, terms and limitations. Test/dev unchanged. Colab code-only notebook uploaded, GPU smoke and owner Drive authorization next. See S8b-colab-whisper §9. Added gated offline Whisper and ONNX adapters. No trained candidate or final quality claim. 101 AI tests, ruff, format, strict mypy, AI snapshot, 241 AI draft/privacy/contract Pest tests, schema drift, API lint and traceability passed. Frozen tools discovered 134 passing tests. Existing Starlette TestClient deprecation warning. Work remains uncommitted on main by owner instruction, no push, no activation. No new worktree, stash or branch.

**2026-12-20 — Track A S8b cloud runs and dev integration [FR-013..018, NFR-003, NFR-005, NFR-014].** Hosted Colab T4 smoke passed. Only guarded frozen train/dev transferred. Mix, DA, XLM-R base and research-only MARBERTv2 each finished 376 steps and passed three-head ONNX parity on 500 dev rows. Mix leads on dev (12-type macro-F1 0.9855). Verified Mix checksums and reproduced its score on Windows. The calibrated dev bundle returned 492/500 correct types and 428/500 exact locations via the authenticated route, with 11/94 critical cases underestimated and one critical abstention. One local SYRA dev clip passed Whisper → Mix with no temp audio left. See S8b-colab-whisper §9 for metrics, provenance and safety limitations. AI checks passed (116 pytest, one existing TestClient warning, ruff, format, strict mypy and unchanged OpenAPI). G-TESTPLAN, GP-7 and host acceptance remain open. No restricted test run, activation, commit or push. Changes remain in the existing dirty main checkout by owner instruction, no new branch, worktree or stash.

**2026-12-20 — Track A critical severity [FR-016, NFR-005].** Completed the owner's two dev-only attempts without retraining. The new Mix dev candidate keeps 442/450 labelled messages covered and 405 correct. Critical underestimates fell from 11 to 8 of 94 with one abstention unchanged. False critical alerts rose from one to five. See S8b-colab-whisper §9 for both attempts and the original baseline. Checks passed (125 AI tests, one existing TestClient warning, ruff, format, strict mypy, traceability, unchanged OpenAPI). Restricted test untouched. No commit, push or activation. Work remains uncommitted on the existing main checkout by owner instruction, no new worktree, branch or stash.

**2026-12-20 — Track A GP-7 readiness [FR-016, NFR-005].** Owner selected Mix Attempt 2. Verified candidate, export and train/dev hashes and loaded ONNX offline without scoring. Added `docs/ai-service/gp7-readiness.md` and `gp7-attempt2.draft.json`. Restricted test expectations were copied from the existing S8b-synth §17.2 record only. No restricted files accessed or run consumed. Pending classification protocol and metrics approval, local commits/tag and one-run custodian authorization. The evaluator and final plan remain gated under S8 §§4–5. Owner prohibited commits, push and activation. Work remains on dirty main, no new branch, worktree or stash.

**2026-12-20 — GP-7 approval and evaluator [FR-016, NFR-005, NFR-014].** Owner approved I-1, safety benchmarks, GP-7, GP-9, synthetic composition, local scoped commits and annotated freeze tag, and exactly one aggregate-only local run by Codex after all checks. No push or activation. Added classification plan v1, A8 scorer and one-shot evaluator. Rehearsed on fixtures and eight permitted dev messages. No previous restricted run in the handoff or local history. See the GP-7 ledger for subsequent execution.

**2026-12-21 — S8b GP-7 classification and S8a engineering checks [FR-013..018, NFR-003, NFR-005, NFR-014].** Owner-approved local classification run 1 completed by Codex after all integrity, isolation and freeze checks. Code `6f37e6b`, annotated tag `s8b-gp7-syr-synth-v1-mix-a2`, freeze `c227f8a`. [Results](ai-service/gp7-results.md) and [run ledger](ai-service/gp7-runs.json). Synthetic I-1 passed at 584/600, minimum 42/45 per type. All separate targets passed with critical underestimation 9/113 (two more abstentions), κ 0.9462 and location F1 0.9475. No restricted reruns authorized. Keep the reservation, weights and calibration unchanged.

**Local follow-through.** Included the existing speech selector required by A8 tests in `893e28f`. AI suite 134 passed, one existing warning. Ruff, format, strict mypy, snapshot and isolated Attempt 2 route checks passed. A10 FR-013–018 engineering traceability passes with 48 IDs declared, five traceability tests green. Remote CI, paired speech and end-to-end acceptance and G-D11/host latency remain open. NFR-003 and NFR-005 unclaimed. No push or activation. Standalone speech fetch scripts, benchmark dependency files and Whisper research report remain outside the scoped commits on local main. See S8 §10.

**2026-12-21 — Track A S8 development demonstration [FR-013..018, NFR-003, NFR-005, NFR-014].** [Walkthrough](ai-service/s8-expo-demo.md) and [local results](ai-service/s8-local-results.md). Twelve SYRA development pairs, 202.129 s, disjoint from the benchmark clips, WER 30.52%, CER 16.41%, voice P50/P95 2.40/4.44 s. Shared abstentions dominate agreement. No incident accuracy claim. Separate text and M4A rehearsals passed on the real local models and test DB (101 assertions), with anonymous review, replay protection, operations readback, rollback and zero residual audio. Fixture follow-up checked the actual listener and queued private payload. No changes to Attempt 2 or restricted access.

**Checks and handoff.** 141 AI tests passed with the existing TestClient warning. Ruff, format, mypy, Pint, Larastan, 243 API tests, then 13 focused flow/realtime/privacy tests with the queue assertions, Web Ops typecheck and 23 tests, three launcher tests, five traceability tests and the 48-ID check passed. The local launcher verified the AI, Laravel health, Web Ops HTML and Reverb handshake. Five-service mode started and stopped. Remaining device walkthrough, suitable labelled incident speech, target host and remote CI stay separate. Local changes on main are uncommitted. Prior five untracked Whisper files preserved. No Track B edits, push or activation.

**2026-12-21 — Final S8 Track A pre-publication audit [FR-013..018, NFR-003, NFR-005, NFR-013, NFR-014, NFR-017].** [Audit](ai-service/s8-track-a-audit.md) and [Track B checklist](api/CONTRACT_NOTES_TRACK_B.md#s8-mobile-integration-checklist). Removed identifying audio filenames and moved upload cleanup to transcription exit. Aligned demo PHP settings with the approved Windows baseline and shared validation with the 4,000/255-code-point edit limits. Completed the A0 reference guides. Preserved all standalone Whisper work. Local tests passed, including 1,199 Pest tests (10,238 assertions, 1 GiB CLI override), 141 AI tests, schema and generated types, Track A package and frontend checks. No restricted access, benchmark repetition, training, Track B change, commit, push or activation.

**Next.** Local working changes remain on main by instruction. Before authorized publication reconcile the divergent upstream, preserve the original annotated freeze tag, publish shared config separately and verify CI. Track B then runs `/sync-track-a`. Formal speech, production-class latency and capacity, hosting and activation still require evidence and decisions unless the owner explicitly defers them for graduation. NFR-003 and NFR-005 remain unclaimed in traceability.

**2026-12-21 — S8 paired speech feasibility.** [Source comparison and pilot limits](ai-service/s8-speech-feasibility.md). GigaSpeechBench, SYRA and Arabic 911 do not establish the required paired evidence. A proposed nine-speaker pilot would require changing the no-participants decision. No data collection, restricted access or benchmark runs. Formal speech evidence remains open.

**2026-12-21 — S8 owner scope decision and publication [FR-013..018, NFR-003, NFR-005].** [Register](plans/S8.md#72-register) and [handoff](api/CONTRACT_NOTES_TRACK_B.md#s8-mobile-integration-checklist). Owner authorized scoped publication and graduation engineering closure after green CI. Formal multi-speaker emergency speech and outstanding production-class B9–B12 acceptance move to deployment. No external participants or annotators. Original GP-7 history, aggregate evidence and limitations retained. NFR-003 and NFR-005 stay open. Track B integration and joint mobile acceptance pending. Production disabled.

**2026-12-21 — S8 Track A graduation engineering closed [FR-013..018, NFR-003, NFR-005].** [CI run 50860431371](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/50860431371) passed all four jobs on `2fa7a4c` after the [publication corrections](ai-service/s8-track-a-audit.md#publication-corrections). Both histories preserved through merge `f150d49`. Verified the original annotated GP-7 tag on origin. No restricted replay or model changes. [Track B](api/CONTRACT_NOTES_TRACK_B.md#s8-mobile-integration-checklist) pulls main and runs `/sync-track-a`. Joint Expo acceptance remains pending. Production disabled. B9–B12 deployment obligations, evidence limitations, open NFRs and the exclusion of external participants remain in force.

**2026-12-21 — S8 J6 [FR-013, FR-015].** Verified [real API reachability](plans/S8.md#2026-12-21-joint-phone-test-j6--real-api-reachability) with a synthetic 4,600-character punctuation string and frozen Attempt 2. The 4,617-byte request produced 49 windows and HTTP 422 `input_too_long` on `input_text`. Physical phone behavior remains a joint check. No model, limit, contract or Track B changes.

**2026-12-22 — S8 J4 [FR-014, FR-007, NFR-019].** [Android AAC timing](plans/S8.md#2026-12-22-joint-phone-test-j4--android-m4a-validation). Fixed false rejections in the shared Laravel media validator without rounding the 60-second cap. A Samsung phone reached a pending voice draft on the real local backend. Temporary diagnostics removed. Pest passed 1,209 tests (10,258 assertions) including privacy and contract suites with a process-only PHP memory override. Pint, PHPStan, OpenAPI lint and schema drift passed. Complete the remaining physical review, recording cleanup, confirmation and Web Ops checks. Local changes only, production disabled.

**2026-12-24 — S8 Android development checks [FR-013–FR-018, NFR-003].** [Pixel 8 emulator results](plans/S8.md#2026-12-24-local-android-emulator-checks--s8-mobile-212). Text and voice review, anonymous confirmation, realtime Web Ops delivery, assigned field view, long-input handling and expiry worked locally. J7 failed twice during automatic offline fallback with an Android view-parent error. Track B needs to fix and retest the transition with the original text preserved. Physical acceptance and visual review remain open. No Track B source or frozen model changes. Production remains disabled.

**2026-12-24 — S8 joint test follow-up [FR-014–FR-017, NFR-003, NFR-005].** [S8 issue register](plans/S8.md#s8-issue-register) tracks open defects, setup incidents and prior fixes. Separate the short sample's misheard landmark from the 30 s sample's partial-word location despite a correct district in the transcript. Both were corrected before anonymous local confirmation. The respective tap-to-report times were 56.70 s and 84.96 s. The longer recording used a late prompt. See the register for limitations and retest steps.

**2026-12-24 — J9 interrupted [FR-014, NFR-003].** S8-13 in the [issue register](plans/S8.md#s8-issue-register). The emulator stopped responding during the 59 s attempt. Host microphone shutoff could not be verified at the intended time. Terminated the emulator, recovered with audio disabled and removed the sole zero-byte cache placeholder. No new draft or report appeared. The real API home screen recovered. J9 remains incomplete. Prefer a supervised physical phone for the long sample.

**2026-12-24 — J9 emulator timing completed [FR-014, FR-017, NFR-003].** After the stall and an extra 55 s sample, the [supervised 59 s retry](plans/S8.md#s8-issue-register) reached automatic stop, review and one received anonymous report. The short, medium and near-limit runs took 56.70, 84.96 and 108.20 s from tap to report creation (median 84.96 s, maximum 108.20 s). The host microphone was disabled and the app audio cache was empty. Physical J9, J7 fallback and formal latency acceptance remain open.

**2026-12-24 — Background speech [FR-014, FR-017].** The owner confirmed unrelated speech was audible during the long emulator sample. It reached the draft and was removed before confirmation. [S8-14](plans/S8.md#s8-issue-register) records the privacy and accuracy risk, a proposed Android capture comparison and its limits. Speaker isolation remains open.

**2026-12-25 — S8 Track A follow-up [FR-014, FR-015, FR-016, FR-018].** [Results and limits](plans/S8.md#2026-12-25-track-a-follow-up-to-the-android-checks). The service now rejects broken location words and recovered the district and landmark in all three fictional reproductions. Frozen GP-7 sources and model remained unchanged. Added an [opt-in audio filter](ai-service/s8-expo-demo.md#optional-audio-check) for stationary noise. The local stack passed with CUDA and silent input. Base suite 155 passed, both optional tests passed separately. Real noisy speech, proper names and competing voices remain open. Track B retains J7 and navigation. No production activation or publication.

**2026-12-25 — S8-14 [FR-014, FR-016, FR-018].** [Paired microphone check](plans/S8.md#s8-14-paired-microphone-check). Two supervised emulator captures compared the same samples before and after filtering. The first normalized transcripts matched. With deliberately added noise and speech, script distance improved by one word edit but an ambulance term lost its exact match. The second capture ended early. No report confirmed. Keep filtering off by default and speaker isolation open.

**2026-12-25 — S8-14 final colloquial trial [FR-014, FR-016, FR-018].** [Evidence and feasibility](plans/S8.md#s8-14-final-dialect-check-and-speaker-isolation). A single 25.054 s input produced equal edit counts and the same matched phrase groups with and without filtering. The filtered draft distorted the symptom and basement terms. Microphone off, audio cleanup verified, no report confirmed. Normal local stack restored, filter off. No speaker model installed. Targeted isolation would need a reliable temporary reference and checks for the wrong speaker and lost incident details.

**2026-12-25 — S8-14 VoxLock [FR-014, FR-016, FR-018].** [License, hashes and results](plans/S8.md#s8-14-isolated-voxlock-trial). Owner approved one isolated trial. Verified Apache-2.0 notices and downloaded the v2 int8 pair and wheel outside Git. The same 31.045 s input gave 20 script word edits in each path. Isolation added 9.772 s and failed to establish a benefit. Background speech continued in the room but the recorded tail was near silent. Experiment stopped, microphone off, draft unconfirmed. Keep the default pipeline unchanged.

**2026-12-25 — S8 graduation scope [FR-014, FR-016, FR-017].** [Owner decision](plans/S8.md#2026-12-25-graduation-scope-after-the-voice-trials). Defer S8-03 and S8-14 improvements. Retain the editable draft, explicit confirmation, existing speech defaults and documented limitations. Next priorities are Track B's J7 fallback and S8-04 navigation check, then joint physical acceptance. Local changes remain unpublished. Production disabled.

**2026-12-25 — S8 Track A publication preparation [FR-007, FR-014, FR-015, FR-016].** [Scope, checks and handoff](plans/S8.md#2026-12-25-publication-checks-for-the-android-fixes). Owner approved limited security updates. Composer, pip and pnpm audits passed at existing thresholds. API, AI, JavaScript checks, both web builds and Android exports passed against the published mobile source at `449e437`. Track B should check Jest teardown warnings and complete J7 and S8-04 before joint device acceptance. GP-7 intact, optional filter off by default. Held all 16 paths locally and unstaged at the owner's request. Recheck origin before publication. Remote CI pending. Production disabled.

**2026-12-25 — S8 Track A release [FR-007, FR-014, FR-015, FR-016].** Owner authorized commits and push to main. The release includes CommonMark (`8831fde`), workspace overrides (`b30df8e`), AAC validation (`20ab1c1`), whole-word locations (`dc1a7ad`) and the optional local filter (`dd1d9a2`). Verify all four Actions jobs on the pushed revision. Track B should synchronize the lockfile and check J7, post-confirmation navigation and Jest teardown. Joint physical acceptance remains open.

**2026-12-25 — S9 Track A planning [FR-025, FR-009, NFR-004, NFR-007, NFR-011, NFR-013, NFR-022].** [Plan and approval packet](plans/S9.md#2-approval-packet) proposed at `3bde1bb`. Verified B's published chat P0–P5 and the S6 transport against source. Mapped S9-G1–G8, the shared-channel privacy conflict and a possible missed-message race. Awaiting S9-D1–D5 before implementation or protected contract edits. No mobile files changed. Historical branches and stashes untouched. The [S8 release CI](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/51779767738) passed all four jobs. S8 joint acceptance remains separate.

**2026-12-25 — S9 Track A implementation and release checks [FR-025, FR-009, FR-010, FR-028, NFR-004, NFR-007, NFR-011, NFR-013, NFR-022].** Owner approved D1–D5, including scoped contract/shared edits and publication after checks. [Evidence and remaining acceptance](plans/S9.md#local-verification-on-2026-12-25) and [Track B handoff](api/CONTRACT_NOTES_TRACK_B.md#s9--contract-notes-for-track-b). Contract/types `d062d9a`, history `e9b1709`, serialized sends `3bbb98a`, Laravel routes and private channel `8144da1`, shared event `480f862`, locales `6644d8d`, Web Ops `0ae99d7`. Local gates green including 1,223 Pest, 77 final focused tests, 72 Web Ops and 24 opt-in citizen chat Prism checks. Two fictional reports verified browser delivery, replies, role-specific reads, reconnect and closure with Laravel and Reverb. No B source edits, model changes, production activation or new dependencies. Next verify four remote jobs on the published tip, then B sync, P4-RT and joint device acceptance. No open A decision.

**2026-12-25 — S10 Track A local implementation [FR-012, FR-027, NFR-004, NFR-007, NFR-010, NFR-011, NFR-013, NFR-022].** [Plan, G1–G10 and evidence](plans/S10.md) · [B handoff](api/CONTRACT_NOTES_TRACK_B.md#s10--contract-notes-for-track-b). Local main based on 2682e29. Four alert operations, Web Ops composer, history and detail, encrypted post-commit fan-out, consent recheck, read and retention behavior, mandatory audit and three correlated Reverb events verified. No schema change. B's original opt-in test failed 4/4 after a 401 due to a missing dispatcher token. An isolated fix passed 4/4. B must fix its own test and perform mobile acceptance. Staff details are excluded from the operations broadcast. The documented full event shape conflicts with privacy and permissions. Confirm D1–D3 before publication. Recommend leaving S0 B7 indexes out for this delivery.

**2026-12-25 — S11 Track A local implementation [FR-029, FR-030, NFR-007, NFR-010, NFR-011, NFR-012, NFR-013, NFR-018, NFR-022].** [Plan and joint gates](plans/S11.md#evidence). After S10's focused corrections, added real filtered aggregates and a cell heat map, four chart breakdowns, and private audited PDF/XLSX for both datasets. Chrome downloaded both formats on fictional data. Approval remains open on S11-D1/D2, including retaining the cell overlay and the standard-font English PDF as the dependency-free option. No closure classification inferred. 1,246 Pest and 1,606 default JS tests passed. 159 opt-in JS cases skipped by default. Both web builds and offline Expo Android JS bundles passed. No edits to Track B, production services, GP-7, models or restricted evaluation data. No S10/S11 commits, push or remote CI. Working tree on main only. Older branches, worktrees and two stashes are unrelated and untouched.

**2026-12-25 — S10/S11 decisions and map follow-up [FR-012, FR-019, FR-021, FR-027, FR-029, FR-030, NFR-007, NFR-013, NFR-018, NFR-022].** Owner approved the outstanding decisions including deferring S0 B7 and keeping the dependency-free S11 formats. Applied the alert and metric documentation, regenerated types and published no changes remotely. Private and operations event projections are documented and typed. Added single-world bounds, street detail, map expansion, Syria overview, fit controls, severity-aware incident grouping and clearer admin location timestamps. [Final local verification](plans/S10.md#verification-after-approval) and [S11](plans/S11.md#approved-follow-up--2026-12-25). 1,247 Pest and 1,610 default JS tests plus 107 mobile Prism and 16 additional mobile-auth cases passed. No Track B edits. At the last remote check main was still 2682e29. Await B publication before testing J7, S8-04 and chat keyboard with those fixes. B owns its dispatcher test client correction. Joint phone acceptance remains open. Keep all S10/S11 work local and uncommitted on main per owner. No change to production or frozen AI artifacts.

**2026-12-25 — Local Web Ops design review [FR-019, FR-021, FR-029, FR-030, NFR-018].** [National opening view and zoom checks](plans/S10.md#status-and-boundaries) · [Heat map, ranked cells, charts and export controls](plans/S11.md#status-and-scope). Both operational maps now wait for explicit input to fit reports or units. Statistics distinguishes mapped counts from all reports and keeps its five-step numerical grid. Checked the local dispatcher routes, Arabic and English, both themes and narrow layout. Web Ops 86, i18n 8 and privacy 50 passed. Tile latency still varies by network. Uncommitted on main per owner. No publication, production, Track B or model changes. Older worktrees, branches and both S3 stashes untouched. Joint mobile checks remain pending.

**2026-12-26 — Local Web Ops and Admin follow-up [FR-002, FR-019, FR-021, FR-027, FR-029, NFR-018, NFR-022].** [Console review and checks](plans/S11.md#console-design-follow-up-requested-by-the-owner). Updated responsive sign-in, navigation, buttons, labelled tables, forms, dialogs and page layouts. Walked through nine pages in each console in visible Chrome against the local backend. Verified the tablet table fix and mobile dialog actions. All 228 web tests passed with clean type checks, lint, builds and traceability apart from existing Vite bundle-size warnings. Owner review pending on the local main working tree. No Track B edits, publication or production activation.

**2026-12-26 — Console loading and navigation [FR-019, FR-035, NFR-022].** [Local checks](plans/S11.md#console-design-follow-up-requested-by-the-owner). Four records per audit page, themed scrollbars with a stable sidebar, loading placeholders and a first-view map gate with retry. Chrome confirmed zero sidebar movement across the sampled routes, real pagination and recovery after a simulated tile failure. All 233 web tests passed. Work remains local for owner review.

**2026-12-26 — Track B sync and Pixel 8 regression [FR-013, FR-014, FR-016, FR-017, NFR-020, NFR-022].** [S8 local evidence](plans/S8.md#2026-12-26-pixel-8-regression-checks--s8-mobile-214). Fast-forward from 2682e29 through 1304e74 with 154 local files verified unchanged. J7 passed with the keyboard open and closed and with silent audio against isolated real Laravel with an unavailable AI endpoint. Normal backend restored. One anonymous text confirmation appeared once in Web Ops and returned to a fresh assistant. J6 real API and all 41 focused mobile tests passed. Real voice confirmation on the merged build and joint physical acceptance remain separate. No mobile source edits, publication, model changes or production activation.

**2026-12-26 — S8-04 voice retest passed [FR-014, FR-016, FR-017, NFR-020].** [Pixel 8 evidence](plans/S8.md#2026-12-26-pixel-8-regression-checks--s8-mobile-214). One owner-approved fictional voice draft produced exactly one anonymous report visible live in Web Ops. Back reopened a fresh assistant. Recorded a dialect-related spelling observation separately from the correct category. The host microphone is off. Joint physical acceptance remains pending.

**2026-12-26 — Web Ops and Admin controls [NFR-022].** [Toolbar review](plans/S11.md#console-design-follow-up-requested-by-the-owner). Replaced the two segmented preference groups with a direct language switch and an accessible theme menu. Moved audit information away from action buttons, aligned the bell and live status, and refined shared buttons. Local Chrome checked both languages, themes and compact layouts. All 233 web tests passed (88 Ops, 55 Admin, 90 web-ui), with type checks, ESLint, formatting and traceability clean. Both builds passed with the existing Vite chunk warning. Local changes await owner review.

**2026-12-26 — S0–S11 graduation audit, Track A [FR-023, FR-025, FR-029, NFR-001, NFR-002, NFR-009, NFR-017].** [61-row matrix, test evidence and handoff](verification/track-a-graduation-audit.md) against local main at 1304e74 plus the unpublished A changes. Matched all 79 v1 routes and 19 tables / 8 enums. Passed 1,247 Pest tests, 155 dev pytest cases plus two synthetic signal checks, 1,649 default JS cases across bounded reruns and 111 separate Prism cases. 48 live opt-ins excluded. Default parallel JS hit Admin timeouts and the initial PHP process reached the local 128 MiB cap. Bounded runs passed. Composer audit still fails on Carbon 3.15.2. A dry run resolved 3.17.0 alone with no advisories. No dependency changed. Remaining A work includes the dependency fix, refresh-token purge, interrupted upload recovery, Operations extraction display and traceability. GitHub visibility is public despite the private rule. Owner review and publication remain pending. Keep B integration, joint physical acceptance and deferred production evidence separate. No model, data, runtime or Track B edits. No staging, commit or push.

**2026-12-26 — Graduation corrections [FR-007, FR-008, FR-014, FR-023, FR-025, NFR-006, NFR-015, NFR-017].** [Five fixes, evidence and remaining acceptance](verification/track-a-graduation-audit.md). Updated only Carbon to 3.17.0. Added scheduled refresh pruning and exclusive recovery of abandoned private media probe inputs. Added a read-only confirmed extraction section in Web Ops with bilingual labels and privacy tests. Traceability now requires every SRS entry to have a tested implementation or an explicit pending reason. 56 declared and five pending. Pest 1,253 / 10,945 assertions, AI 155 + 2, JS 1,763 including Prism, real API 44/48. Four failures in B's unchanged P2-10 suite reproduced. Independently verified the authorized S10 service path, 401 without credentials, pagination, unread count and consent denial on loopback. J6 passed with the frozen tokenizer. The test database contains fictional fixtures from these tests. All audit processes stopped. No changes to B, model files, production, environment files or Git history. Await B's test client fix, owner review and visibility decision, and joint phone acceptance.

**2026-12-26 — Track A publication approved [FR-012, FR-023, FR-027, FR-029, FR-030, NFR-017, NFR-022].** Owner authorized scoped commits and push to main, keeping public visibility for now as an exception to the private default. Baseline 1304e74. Includes [S10 contract and mobile handoff](api/CONTRACT_NOTES_TRACK_B.md#s10--contract-notes-for-track-b), [S11 and console changes](plans/S11.md), S8 emulator notes and the [graduation corrections](verification/track-a-graduation-audit.md). The current local evidence covers 3,217 passes and four outstanding mobile P2-10 failures. Use the Actions run for the pushed revision as CI evidence. B should preserve its work, sync, run Composer install for Carbon 3.17.0, correct the dispatcher test session and verify real alerts. No new S10/S11 migration. No production, model or mobile change by A. Joint device acceptance pending.

**2026-12-26 — Windows PHP launch limit [FR-014].** Applied the approved S8 §3.6 limit of 75 seconds in the demo launcher and the two local development API entries. Added the [START-HERE replacement PHP step](ai-service/START-HERE.md) for existing bundle users. The original external archive was unavailable here. No repackage or model change. The launcher regression failed before the fix and passed afterward. A temporary request probe with a 30-second baseline verified 75 and HTTP 200 on all four command variants, including a 32.8-second delayed request. The initial probe hit its client timeout during concurrent testing. The parallel JS run also failed two FR-037 identity-reveal cases and interrupted Ops. Both complete web suites passed sequentially with two workers and unchanged test timeouts (Admin 55, Ops 90). Across the default JS suites 1,652 passed, 159 opt-in cases skipped. Typecheck, targeted ESLint and Prettier, and traceability passed. No active probe or service left. Joint phone checks and Track B publication remain pending. No production change.

**2026-12-27 — Integrated S0–S11 verification [FR-003, FR-012, FR-025, FR-027, NFR-007, NFR-011].** Fast-forwarded e5e8fc6 to efbc394. All seven pre-existing local files matched saved SHA-256 hashes immediately after sync. No new stash, worktree or branch. [Remote CI](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/52013377368) passed 4/4. [Integrated results and S9 reproduction steps](verification/track-a-graduation-audit.md#s9-mobile-review) cover 3,264 passing repository tests, including all 48 real-backend checks and the four previously failing P2-10 cases. Five extra simulated-error hook checks outside the repository failed across two B issues. B should clear chat state on denied older reads and sends, and bound repeated 429 retries. Joint physical acceptance with Web Ops remains pending. Local test services stopped. Fictional fixtures remain in istigaba_test. No edits to B sources, model or production settings. Local PHP changes and audit notes await publication.

**2026-12-27 — Track A map and joint setup [NFR-002, NFR-004, FR-014, FR-019, FR-027].** On efbc394 plus local edits, three manual test reports reached distinct visible Web Ops markers in 1,499 / 590 / 1,083 ms from POST start. Verified one private hint, one map refresh and the matching popup link per report. The [joint runbook](verification/joint-acceptance.md) records boundaries and outstanding device checks. Isolated test fixtures remain in istigaba_test. The timing services and Chrome profile were stopped. Added optional joint startup, Citizen Expo Go or development mode and Field Metro. The live development worker processed four pre-existing simulated authority tasks. Zero queued jobs after startup. One historical FieldUnitUpdated broadcast failure from 11 December was left intact. Both Android bundles returned 200 after setting the pnpm module path. All seven new service ports bound only to loopback. Root 67 tests passed, plus targeted ESLint, Prettier, traceability and whitespace. Left the development stack and both Metro servers running for the walkthrough. No phone attached, emulator not started. Next, recheck B's two S9 corrections when published, connect the device and record the joint pass. No production, model, mobile-source, environment file or Git publication changes.

**2026-12-27 — Joint preflight [FR-014, NFR-001, NFR-002].** Remote main still matched efbc394. Pixel 8 Field connected after one cold-start stall and app relaunch, with a civil defence unit available. Web Ops showed live updates and 18 open reports at sign-in. Windows saw a file-transfer device but no physical ADB interface during preflight. No new report, recording or phone timing sample. Kept local services, both Metro servers, the Field emulator and live map open for the [walkthrough](verification/joint-acceptance.md). Next, verify the physical Citizen connection before starting the first manual report. No publication.

**2026-12-27 — Physical USB connection [FR-014, NFR-001].** The owner authorized ADB on the Huawei INE-LX1. Verified the physical target separately from Pixel 8. Added only the three previously absent phone mappings for API, Reverb and Citizen Metro. No installed Expo Go or Citizen client on this phone at connection. The app walkthrough and timing remain pending.

**2026-12-27 — Citizen launch [FR-014, NFR-001].** Installed the owner-approved official Expo Go 57.0.9 on the Huawei only after verifying the release digest, Android signature and compatibility. Removed the temporary APK and its parts. The USB loopback project opened in Expo and React Native started while the screen was locked. The [joint pass](verification/joint-acceptance.md) still requires visible UI and user interaction. No permissions for microphone or location requested by the operator, no report or recording made, no mobile source changes.

**2026-12-27 — Physical Citizen sign-in [FR-014, NFR-001].** Recovered Expo after USB authorization loss and a failed remote update. Restarted ADB and restored the Field and Citizen reverse mappings. On Huawei, the first fast automated email input dropped characters. Corrected and verified it before submission. Real API login succeeded and Home displayed the prior active report. Scrolled to Manual report without opening it. Next, start the timed manual exercise with the owner. No report sent, no mobile source changes.

**2026-12-27 — Guided manual exercise [NFR-001].** Opened Manual report on Huawei at 21:46:12.927 local time. Still at unselected report type after 60 seconds, no new server report. The guided attempt did not meet the target. No inference about backend latency. Continue the same form and verify the receipt and delivery separately in the [joint log](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27 — FR-007 Huawei media picker blocked.** Repeated Google Play services module download screen before selection. The only observed attachment in the form was a voice note. Verified Android DocumentsUI handles the installed Expo legacy intent for each media type, without opening personal media. [Track B reproduction and retest](verification/joint-acceptance.md#record-the-joint-pass). Physical photo and video acceptance remains pending. No mobile code or device settings changed.

**2026-12-27 — Joint USB recovery [FR-007, NFR-001].** Huawei reconnected after repeated USB loss. Restored API, Reverb and Metro reverse mappings. Relaunched stalled Expo Go without clearing storage. Verified the authenticated Home screen and Real API badge. The unsent form did not return. No new server report observed. A temporary six-minute mapping check was started for this phone only. [Next run](verification/joint-acceptance.md#record-the-joint-pass) starts separately from Home. No mobile edits or network configuration changes.

**2026-12-27 — Joint manual receipt and dispatch [FR-007, FR-019, FR-027].** Verified one new anonymous fire report from the physical Citizen app in Web Ops. The owner confirmed all three voice attachments were intentional. Kept them unopened. Started review and assigned the local civil defence unit. Pixel 8 Field showed the matching mission without refresh. Both detail views masked reporter identity. No incident coordinates or physical timing result. The phone lost USB debugging before its timeline check. Two citizen notifications exist on the server. [Continue the joint test](verification/joint-acceptance.md#record-the-joint-pass) at assigned status. No source or production changes.

**2026-12-27 — Physical timeline recovery [FR-027, FR-032].** Recovered the Huawei Expo download after a USB interruption. Started a 30-minute mapping check scoped to this device. Verified the original assigned timeline, dismissed an obstructing React Native development warning on Field and verified exactly one en-route transition. Citizen, Field and Web Ops all displayed the en-route status without a manual refresh. Three notification records exist. In-app notification display remains pending. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass). Continue from en route. No phone settings, mobile code or production changes.

**2026-12-27 — Joint arrival [FR-027, FR-032].** One arrival tap on Pixel 8 updated the open Huawei report to On site without refresh. Verified one timeline transition and one additional notification record at 22:54:46. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass). Mission open for the chat and field action checks.

**2026-12-27 — FR-025 physical chat.** Verified the anonymous Citizen message in Web Ops, sent one dispatcher reply and matched it in the open Huawei chat without refreshing. The citizen confirmation returned to the same Web Ops thread. Three ordered records, one reply. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass). Mission remains on site.

**2026-12-27 — Joint closure [FR-025, FR-027, FR-032, FR-033].** A text-only Field action appeared on Pixel 8 and in Web Ops. Completed the mission, verified Citizen could still compose, then closed the local exercise in Web Ops. The Huawei chat switched to read-only without refresh. History remained visible and nine stored messages were preserved. One closure notification exists server-side. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass). Citizen notification display and field photo still pending.

**2026-12-27 — Physical inbox and closed chat [FR-025, FR-027].** Matched all six notification stages and times on the Huawei. Verified the read state, cleared badge, closure link, closure reason and closed status. Reopened the chat and scrolled to the original exchange. Both writing and sending remained disabled. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass). Continued to the SOS cancellation exercise with a fresh baseline.

**2026-12-27 — Physical SOS [FR-006].** The owner clarified that sending and cancelling were separate attempts. Observed one new local identified critical SOS at priority 495 without coordinates. No duplicate. Individual press timing and explicit permission denial were not independently verified. Left the exercise at received. Opened the Citizen assistant on the real API for J1. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27 — Physical AI draft pre-confirmation [FR-013, FR-015].** The first pending text draft had no incident details, no extracted fields and no linked report. The Huawei assistant reopened empty from Home. No new report or edits. The Arabic example still needs a visible draft. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27 — Huawei Arabic draft [FR-013, FR-015].** Verified draft and review before submission on the real API. Correct fire type, undetermined severity, location included one extra word. The English sharing notice appeared above Confirm. No linked report. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27 — Huawei text confirmation [FR-013, FR-015].** One anonymous AI report after manual corrections. Web Ops displayed it live with the corrected fields. Tracking matched the receipt. Back showed a clean assistant (S8-04 text). No GPS attached. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27 — Huawei voice confirmation [FR-014, NFR-003].** Short exercise took approximately 107 s including review. One anonymous report reached Web Ops. The ambulance request was corrected, the place name remained imprecise. S8-04 voice passed. Expo Go private file deletion and two longer timings remain unverified. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27 — J5 [FR-014, FR-015].** Confirmed live voice report assignment, reviewed text and anonymous identity on Pixel 8 Field. Reverb reconnected automatically. Emulator connectivity and forwarding restored. Left the fictional mission assigned. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-27/28 — Track B sync, J8 and S9 [FR-016, FR-025].** Fast-forwarded to `2f2e7b8` with all 14 local file hashes unchanged. CI 4/4. Five diagnostic cases passed on the new hooks. Chat suites passed 85/85 on recheck after one inconsistent initial-denial read count. [Details](verification/track-a-graduation-audit.md#s9-mobile-review). Huawei J8 passed after server rejection on discard. Real API J6 passed with the frozen guard, using a disposable local test account.

**2026-12-28 — Physical J6 and J7 text [FR-013, FR-015, NFR-020].** Preserved exactly 4,600 marks across the localized error and manual handoff. The unavailable-assistant branch preserved both test strings with the keyboard open and closed. No new report or draft. The phone lost ADB before the voice fallback. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-28 — Physical J7 voice [FR-014, NFR-020].** Reconnected Huawei. Verified the unavailability notice and empty manual form without a new draft or report. Restored the main API and stopped the temporary server. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass). Longer J9 recordings remain pending.

**2026-12-28 — Physical J9, 30 s case [FR-014, NFR-003].** Android measured 30.149 s of recording. Draft created in about 35 s. Traffic accident, Medium, correct location and incomplete closing request. The corrected request reached Web Ops once, anonymously, approximately 410 s from start including review and waiting. [Joint evidence](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-28 — Physical J9, 59 s case [FR-014, FR-016, NFR-003].** Verified 59.10 s capture, one anonymous confirmation and live Web Ops receipt. Fire type corrected in review, severity underestimated and still Low at receipt. Required-type error appeared above the visible area. Guided median ~196 s, worst ~410 s, above target. [Timing, restart and validation follow-up](verification/joint-acceptance.md#record-the-joint-pass).

**2026-12-28 — Voice dialect follow-up [FR-014, FR-015, FR-016].** Owner approved local voice analysis only. Added narrow contextual spelling normalization after Whisper. Author source and initial description remain identical. No model, contract, typed-input or production change. Eight fictional text probes with Attempt 2 showed useful changes in two warehouse examples and two location spellings. [Results, remaining ambiguity and joint retest](verification/joint-acceptance.md#28-december-follow-up). No new audio, benchmark or restricted data. No dialect ranking. Pest 1,282/1,282 with 11,002 assertions using the process-only 1 GiB setting after the default 128 MiB was exhausted. Pint, Larastan, schema comparison (19 tables and 8 enums), OpenAPI lint and traceability passed. Main matches origin at `2f2e7b8`. Unpublished local changes retained per owner. Next B handles review visibility and media selection. A verifies a consented new recording and coordinates the remaining phone checks. No new decision needed for the local pass.

**2026-12-29 — Huawei sync [FR-004, FR-007, FR-014, FR-016, FR-025].** Fast-forwarded from `2f2e7b8` to `f71b481` after checking disjoint paths and verified identical hashes for all 19 local files. [CI](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/52407539811) passed secret scan and AI. Admin role lookup failed in CI and passed 8/8 in isolation locally. Mobile suites were interrupted. Composer reproduced four advisories in three locked packages. A dry run updating egulias/email-validator, league/commonmark and nette/utils alone reported no remaining advisories. No updates applied. Next Track A addresses CI and jointly retests the [Huawei changes](plans/huawei-followup-mobile.md). No new phone sign-off.

**2026-12-29 — Local CI repairs [FR-004, FR-014, FR-025].** [S2](plans/S2.md) records the slow-response regression and the four approved transitive updates. Laravel 1,282 tests and 11,002 assertions, Pint, Larastan, 19 tables and 8 enums, Composer validation and audit passed. JS with Prism passed 1,897 cases including 1,075 Citizen, 349 Field, 55 Admin and 90 Ops. All 48 optional tests passed separately on isolated loopback Laravel and istigaba_test (12 auth, 4 Field, 8 Citizen UI, 11 reports, 8 SOS, 4 alerts and 1 J6). Stopped the temporary servers. AI passed 155 tests plus the two synthetic filter tests in the inference environment. Ruff, formatting, mypy, snapshot and dependency audit passed. ESLint, Prettier, types, OpenAPI, generated types and theme, traceability, both web builds and both Android exports passed. The Expo tooling update was verified by frozen installation, audit, dependency resolution and fresh matching exports. The unchanged published history passed the remote secret scan. No new remote CI, local Gitleaks binary, commit, push or production activation.

**2026-12-29 — Huawei [FR-007, FR-014, FR-016, FR-018].** Before the intended recording, the tester unexpectedly started capture by tapping Voice message. Used Delete, verified microphone stopped and no draft or report. The subsequent owner-started recording showed the correct suggested market location alongside the original dialect spelling, Fire and High. The owner confirmed without changing the description. The authenticated Operations API showed an anonymous reporter and no source-only fields. Confirmed Back cleared the card. Android DocumentsUI opened on API 28. [Scope and next checks](verification/joint-acceptance.md#29-december-huawei-retest).

**2026-12-29 — Huawei manual form [FR-007, FR-009].** Verified distinct photo and video controls at 2/5 on Android 9 and enabled identity hiding. The first location attempt failed. Fine and coarse permissions were granted at inspection and one retry attached the location. Both files and the privacy choice persisted. Await owner submission before checking receipt and map. [Joint evidence](verification/joint-acceptance.md#29-december-huawei-retest).

**2026-12-29 — Physical receipt and chat [FR-007, FR-009, FR-019, FR-023, FR-025].** One anonymous traffic drill reached the dispatcher queue and the map endpoint with a matching point. Decoded both attachments in memory through authorized downloads. The unauthenticated controls were rejected. One live operator message reached the open phone thread. The second was stored during an isolated interruption. Restored USB forwarding. Browser marker inspection needs a signed-in dashboard. [Evidence](verification/joint-acceptance.md#29-december-huawei-retest).

**2026-12-29 — Huawei recovery [FR-025].** Restored the development stack and USB forwarding. Citizen displayed a live connection and both messages once each after reopening the report. Automatic catch-up while the thread stays open remains pending. [Evidence](verification/joint-acceptance.md#29-december-huawei-retest).

**2026-12-29 — Web Ops and Huawei [FR-009, FR-019, FR-023, FR-025].** Confirmed the masked queue item and clickable marker after expanding the cluster. The popup linked to the exact report. The authenticated image preview returned 200 and rendered. A new phone message appeared once on the subscribed page and a Web Ops reply reached the phone. Sent one more drill message while Citizen was backgrounded and the phone's Reverb connection was absent. [Evidence](verification/joint-acceptance.md#29-december-huawei-retest).

**2026-12-30 — Joint local acceptance [FR-006, FR-009, FR-025, FR-026, FR-028, FR-031–033].** Verified chat recovery after background, missed assignment on the Field emulator, anonymous display, unit transitions, attachment retrieval, closure while typing and Android Back cancellation during SOS. The action appeared on reopening Web Ops. Automatic action refresh remains unverified. [Evidence and limits](verification/joint-acceptance.md#30-december-huawei-and-field-follow-up).

**2026-12-30 — Additional local walkthrough [FR-012, FR-026–030].** No alert delivery with consent off and no personal location. Separate fictional report reassigned and closed early, both assignments cancelled. Verified statistics against PostgreSQL, PDF and workbook samples, export audit entries and four records per page. The extra demo report and local alert remain in the development database. [Evidence](verification/joint-acceptance.md#30-december-huawei-and-field-follow-up).

**2026-12-31 — Samsung on the local stack [FR-006, FR-007, FR-009, FR-012, FR-014–018, FR-019, FR-025–028, FR-032, FR-033].** Closed one identified SOS without location. Verified inside and outside alerts, read state and withdrawal of consent. Restored device permissions and app preferences. Verified separate anonymous manual and AI reports with owner-approved incident GPS, privacy notice, validation, live mapping and reviewed fields. Both remain received. The dispatcher page fetched the action at completion. [Evidence and measurement limits](verification/joint-acceptance.md#31-december-samsung-acceptance). Keep the prior guided voice timing misses, device-private deletion limitation and deployment deferrals. Local changes are unpublished at the owner's request.

**2026-12-31 — Publication checks [FR-004, FR-014–017, FR-033, NFR-013].** Owner authorized publication and the Citizen location correction. Verified [immediate action visibility and removal on Samsung](verification/joint-acceptance.md#31-december-immediate-field-action-and-location-review). New tests first reproduced missing broadcasts and the missing remove control. Local checks passed for Laravel (1,285 tests, 11,066 assertions with a process-only memory increase), Pint, Larastan, Composer audit, Ops (91), Admin (55), Citizen (1,004 passed, 105 opt-in skipped), client (44), tooling (67 on a single worker after an ESLint startup timeout), typecheck, lint, OpenAPI, generated types, traceability, tokens, Ops build and Citizen Android export. Updated existing transitive ws and js-yaml patch lines, including the Redocly patch needed for its exact pin. Verified frozen install, API types, lint, high audit policy and focused Ops and Citizen tests again. No new exceptions. Existing Prism mock exception, 12 moderate and four low findings remain. No restricted evaluation, production or model changes.

**2026-12-31 — Foreground chat and mobile overlay [FR-025, NFR-022].** The owner authorized mobile changes. Verified [foreground Reverb recovery](verification/joint-acceptance.md#31-december-foreground-chat-outage) with signed-in Web Ops and the Samsung. Restored the phone’s direct USB connection. Removed the real API badge in both apps, retaining the development-only mock warning. Both red tests reproduced the overlay. All eight badge tests then passed, as did typechecks, targeted lint, formatting and traceability. No new dependency or production activation.

**2026-12-31 — Standalone Citizen [FR-014, FR-017, FR-018, NFR-003].** [Samsung evidence](verification/joint-acceptance.md#31-december-standalone-citizen-and-j9). Embedded debug APK installed alongside Expo Go with owner approval. Confirmed voice-file cleanup on the phone and checked server temporary storage. Three confirmed reports without GPS, only the middle one anonymous as chosen. One separate long attempt fell back under GPU pressure. Approximate J9 median 61 s, worst 201 s. Target not met. The long confirmation retained Medium instead of the scripted High. No model or timeout changes.

**2026-12-31 — [Long voice follow-up](verification/joint-acceptance.md#31-december-long-voice-review-follow-up) [FR-014–018, NFR-003].** Owner authorized the Citizen changes. The local launcher requests one CUDA decoder step on silence. Abandoned STT work stops cooperatively and cannot return partial text. Regression checks covered disconnection and fallback if optional warmup fails. AI tests passed (162 plus both signal checks in the inference environment), along with Ruff, mypy, schema snapshot and dependency audit. The local joint stack restarted on loopback with frozen Attempt 2 and Whisper. No training, extra speech data, timeout changes or production activation.

**2026-12-31 — Shared reporting allowance [FR-001, FR-006, FR-007, FR-013, FR-014, FR-016, NFR-011].** Owner approved 15/hour and 45/24 hours. One allowance per citizen covers manual attempts, new SOS requests and AI processing. New SOS also has a 5/minute burst guard. A stored SOS replay, confirmation or confirmation replay does not use an additional slot. An exhausted allowance blocks new SOS attempts. Registration has independent 15/hour and 45/24-hour IP limits. Updated [S1](plans/S1.md), [S3](plans/S3.md), [S5](plans/S5.md), [S8](plans/S8.md), OpenAPI descriptions and regenerated types. The owner approved these contract edits. The prior rate configuration is superseded.

The earlier registration ceiling blocked the duplicate-email case and setup for 11 manual report checks. Both suites passed on rerun and again under the final policy. The 118 focused Laravel checks passed. Regeneration produced identical bytes on the second pass. The final mobile live exercises passed all 48 tests across Citizen, Field and mobile-auth. The separate test server launch was blocked. Used only the guarded local demo instead, with fictional records. Verified no pre-existing opted-in location recipients before the three test alerts and turned off sharing on the new location fixture afterwards. Its cleanup logout lacked the refresh token and returned 422. No token was saved. Production remains disabled.

**2026-12-31 — Resume point before the registration extension.** Owner asked to preserve the pre-signup work separately. Baseline main 6b3f3cd. Do not commit or push without the next instruction.

- [Original joint checklist and evidence](verification/joint-acceptance.md). Foreground chat recovery, device recording cleanup, hidden real-API badge and the long-voice review change are exercised. The Samsung follow-up was ~104 s (draft ~73 s, review ~31 s). The owner saw the reminder and deliberately retained Medium. Do not replace the earlier three-run J9 result (61 s median, 201 s worst) or claim formal acceptance from a single run.
- The registration ceiling initially stopped the duplicate-email test and 11 manual tests. The rerun was green. After the new limits, the live Citizen tests passed 32/32, Field 4/4 and mobile-auth 12/12. These results predate required OTP and ID uploads. A full PHP run caught a raw UUID in a new quota cache key. Changed to HMAC, 125 focused checks passed including privacy.
- After the signup extension finish the full suite, recheck the four real-API groups with the new signup flow, and update joint evidence and outstanding items in [the audit](verification/track-a-graduation-audit.md). Keep S8 Attempt 2 frozen. Do not repeat speech experiments or access restricted data. No production activation.

**31 December 2026 · Registration and verification status (FR-001, FR-009, FR-023, FR-034, NFR-010, NFR-011, NFR-014).** Owner approved the cross-track edits. New signup requires a six-digit email challenge and both ID images. Optional portrait, encrypted document storage, revision-checked admin review and rejected-document replacement are implemented. Ops gets the portrait, status and identified history only from a non-anonymous report. Existing accounts keep access. [S1 setup](plans/S1.md) and [emulator results](verification/joint-acceptance.md) cover the isolated test inbox and the resumed test groups. The development migration ran. No Gmail delivery or public release in this run.

Laravel 1,293 passed, 11,192 assertions. No schema drift (20 tables, eight enums). API generation byte-stable. Web Admin 56 and Web Ops 92 passed and built. With Prism, Citizen 1,086 passed, Field 350 and mobile-auth 97. The separately enabled live groups all passed across focused runs (32/4/12). Pixel 8 signup and the pending-to-approved transition ran against local Laravel without real documents. The owner disconnected the Samsung. Temporary SMTP and test API processes stopped. Rechecked both UI-test location settings and disabled the previous synthetic opt-ins. Test fixtures remain local. Non-failing React act warnings were observed. No restricted evaluation, training, commit or push.

**31 December 2026 · FR-001 Gmail follow-up.** The owner saved mail settings in the ignored local API environment. Pixel 8 connected to the normal Laravel server over the existing loopback mapping. One registration code request to the owner's mailbox reached Gmail over SMTPS (465) and produced a fresh ten-minute challenge with the resend cooldown active. This confirms SMTP acceptance. Awaiting the owner's mailbox check. No signup, real ID upload, code recording, credential logging, commit or push.

**31 December 2026 · FR-001, FR-009, FR-023, FR-034 · Mailbox and identity review.** Owner confirmed the second mailbox received the code. Registered on Pixel 8 with test images, exercised the dispatcher profile through one identified local drill and applied the authorized admin approval. Verified the portrait, status and identified history through the dispatcher API without exposing the ID sides. Ops report tests 15/15, admin users 16/16. The Pixel 8 account card showed the verified status before sign-out. The rebuilt app is back at Arabic login. See [S1](plans/S1.md) and the [registration evidence](verification/joint-acceptance.md#owner-mailbox-and-profile-follow-up). No production, credential or publication changes.

**31 December 2026 · Signup UI validation.** Citizen Jest with Prism passed 1,088 tests, with 32 live cases opt-in. Separately ran the eight affected live UI cases against isolated Laravel and local SMTP. All eight passed, including registration, pending badge, consent on and off, edit, password rotation, logout, sign-in and duplicate email. The original one-second test waits sometimes expired while loading. Only the live UI suite uses the longer asynchronous wait. Test-only React act warnings remain on asynchronous form updates. No app timeout or signup quota was changed. The dedicated test server and mail listener stopped. Focused UI tests 28/28, mobile-auth 93 offline and traceability passed.

**31 December 2026 · Local regression on the working tree based on 6b3f3cd.** Laravel 1,293 tests and 11,192 assertions, AI service 162 plus 2 synthetic audio-filter checks in the pinned inference environment, root 67, config 22, i18n 8, API client 44, web UI 90, Admin 56 and Ops 92. With Prism, Citizen 1,088, Field 350 and mobile-auth 97. All opt-in live groups passed separately against isolated Laravel (32, 4, 12) including J6. Total 3,419 passing cases across the final runs, counting the two filter tests only once. The initial PHP CLI run exhausted its 128 MiB limit. The full test command passed with a process-only 1 GiB limit. The first shared authentication run hit a login 429 after the other suites. The isolated run passed after the normal window renewed. No rate counters were cleared.

Pint, Larastan, Ruff, mypy, ESLint, Prettier, TypeScript, traceability, API lint, byte-stable API and AI generation, design tokens, schema drift (20 tables and 8 enums), both production-mode web builds and both Expo Android exports passed locally. Composer and pip reported no known advisories in their checked sets. pnpm met the configured gate with 4 low, 12 moderate and the existing dev-only Prism transitive faker exclusion GHSA-qxc2-j82w-r537. React test warnings remain nonblocking. [Pixel 8 and browser walkthrough](verification/joint-acceptance.md#isolated-registration-and-identity-review). No publication, model changes, restricted access or production activation.

**1 January 2027 · Publication checks for the 31 December working tree.** Owner authorized the joint changes, scoped commits and push. The remote baseline was 6b3f3cd. Verified the official Gitleaks 8.30.1 Windows archive checksum. The all-ref scan reported no leaks. The standalone working snapshot flagged exactly the two test UUIDs and four tokenizer hashes already documented in the existing historical fingerprints. Matched all six lines to the baseline. No rule change. The GP-7 tag still points to the original annotated tag object. See the [local regression counts and emulator evidence](verification/joint-acceptance.md#isolated-registration-and-identity-review). The Field suite passed 350 cases with Prism and four opt-in cases on isolated Laravel. Field action refresh was separately exercised through the API. The new registration flow was tested on the emulator only.
