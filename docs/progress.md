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

## S3 status review and Track A agent switch (2026-12-09)

**Docs only. No code, contract or Track B file changed.**

- Reviewed S3 against the plan, `main` and the Codex worktrees. A01, A02 and M1 are done on `main` (Track B recorded its A02 sync in `48622ee`). A03 is implemented and tested but only on the unpublished branch `codex/s3-a03-a04-release-candidate` (`be4f892`). A04 is open and has grown beyond D-23/D-24, including an uncommitted C# Windows FFprobe launcher with no approval record. A05–A16 and B01–B03 have not started.
- Recorded the findings, the recommended simplification (owner decision pending) and the remaining task order in [S3 §0](plans/S3.md#0-status-review-2026-12-09). Marked A02 and M1 done and removed the agent names from the ownership tables.
- Track A is back on Claude Code. `CLAUDE.md` §12.6, `AGENTS.md`, `docs/engineering/TRACK_SYNC.md` and the [track-sync plan](plans/track-sync.md#track-a-returns-to-claude-code-2026-12-09) keep Codex usable on Track A and make the repository the handoff between agents.
- Next: owner decision on the simplification, then publish A03 after a fresh full Pest run.
