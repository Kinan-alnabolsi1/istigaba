# Progress — Track B (mobile)

Append-only log for `apps/mobile-citizen`, `apps/mobile-field`, `packages/ui`, `packages/mobile-auth` (root `CLAUDE.md` §12). Newest entry last.

## 2026-11-27 — S1 Identity (mobile), plan `docs/plans/S1-mobile.md`

### Done

- `pnpm-workspace.yaml`: `@hookform/resolvers` pinned in the default catalog at **5.9.2** (approved exception). Newest 5.x, out over a month, peer `zod ^3.25 || ^4`, `react-hook-form ^7.55`. Not 7.x, which shipped 9 patches in 3 weeks. `react-hook-form`, `zod` and `@hookform/resolvers` added to both apps from the catalog.
- `packages/i18n`: one appended `mobile` namespace (`tabs`, `auth`, `profile`, `validation`, `errors`) in `ar.ts` and `en.ts`. Insertions only; no existing key touched.
- `packages/mobile-auth` (new):
  - Session controller:
    - access token in memory and refresh token in injected secure storage;
    - single-flight rotation that stores the new pair before resolving;
    - idempotent `expire()`;
    - role gate;
    - launch bootstrap with an `offline` state instead of a silent logout.
  - Typed `authApi` over `@istigaba/api-client`.
  - Zod schema factories with an injected translator.
  - `toFormErrors` (contract gaps handled in one place).
  - `createMobileAuth` with TanStack Query hooks.
- `eslint.config.js`: one new block for `packages/mobile-auth/src` (no axios, secure-store, AsyncStorage, fetch or browser storage). No existing rule changed. A probe import of `axios` was rejected.
- `packages/ui`: `Button`, `TextField` (error as text plus a thicker border, secure toggle), `FormMessage`, `ChoiceGroup`, `SwitchRow`.
- `apps/mobile-citizen`:
  - `AuthGate`: splash held until the session check ends; `Stack.Protected` guards.
  - Login, register, profile (with location-consent toggle, theme and language), edit profile (changed fields only), change password, logout with confirmation.
  - Only `Citizen` accounts are accepted.
- `apps/mobile-field`:
  - The same structure.
  - No registration (admin-created accounts note, D-07) and no location consent.
  - The profile shows the unit.
  - Only `Field Unit Representative` accounts are accepted.
- Both apps: `.env.example` documents the Prism base URL (`http://10.0.2.2:4010`).

### Verification

| Command | Result |
|---|---|
| `pnpm lint` (ESLint + Prettier) | Clean |
| `pnpm typecheck` | All 11 workspaces clean |
| `pnpm test` | Green. mobile-auth 29 passed (+4 Prism smoke skipped without `PRISM_URL`); mobile-citizen 26/26; mobile-field 17/17; i18n 5/5; Track A suites unchanged and green |
| `PRISM_URL=http://127.0.0.1:4010 pnpm --filter @istigaba/mobile-auth test` (with `pnpm mock:api` running) | 33/33: login, me, register, refresh, password, consent and logout match the contract |
| `pnpm traceability` | Passes |
| `pnpm --filter mobile-citizen export` / `mobile-field export` | Both Android Hermes bundles exported (~5.2 MB each) |

Not verified: a manual run on a device or emulator (needs an EAS development build) and the real Track A backend (not merged yet).

### Next

- Run both apps on an Android EAS dev build against Prism, then against Track A's S1 backend when it lands.
- Ask Track A to add FR-001..004 to `docs/traceability/implemented.json` once the slice is complete on both tracks.
- S2 has no mobile scope. The next mobile work is S3 (citizen manual report, `services/location`).

### Blockers

- None for code.

### Open decisions (for Track A)

- The 7 API contract gaps in `docs/plans/S1-mobile.md`, "API contract gaps":
  - login failure, lockout and deactivated account have no status or code;
  - refresh 401 is not listed in `responses`;
  - register 409 has no field-specific code;
  - phone has no format;
  - no server-side audience restriction.

  Mobile handles each defensively in `packages/mobile-auth/src/errors.ts`.

### Deviations from the plan (minor)

- `@hookform/resolvers` is 5.9.2, the newest stable 5.x. The plan said "newest 5.x", and 7.x exists but is not yet stable.
- Both apps' Jest `testTimeout` is 30 s: the first screen render of a suite is slow on cold Windows runs.
- The S0 `HomePlaceholder` keeps its theme and language switchers. They are also on the profile screen, and the placeholder is replaced in S3.
- The location-consent test is tagged `FR-027`, the requirement the contract maps `updateMyLocationConsent` to.
- Jest prints "a worker process has failed to exit gracefully" after the screen suites (TanStack Query timers). Tests are unaffected; to be tidied later.

## 2026-11-30 — S1 mobile aligned with Track A's final S1 contract

### Done

- Rebased the uncommitted work onto Track A's S1 push (`eec3b29`):
  - Kept Track A's `pnpm-workspace.yaml`, including their catalog pin `@hookform/resolvers` **7.0.6**, which replaces the 5.9.2 line from 2026-11-27.
  - Took `pnpm-lock.yaml` from `main` and regenerated it with `pnpm install`.
- Reverted an unrequested Expo SDK 58 upgrade found in the working tree (owner decision; the rule is "Expo stays on SDK 57"). It touched the app `package.json` files, the catalog (`react` 19.3, `react-native` 0.88.1, `typescript` 6) and the app `app.json` plugins. Installed versions are back to expo 57.0.34, RN 0.86.3, TS 5.9.3, jest 29.7.
- `toFormErrors` now uses the official codes via `isApiError` from `@istigaba/api-client`:
  - `invalid_credentials`, `account_deactivated`;
  - `account_locked` → `auth:lockedMinutes` (minutes from `Retry-After`), `rate_limited`;
  - `email_taken` / `phone_taken` on their own field;
  - `invalid_current_password` on `current_password`;
  - role gate → `errors:wrong_app_role`.
- Schemas: phone is E.164 (`^\+[1-9][0-9]{7,14}$`), required at register and optional in the profile. Messages come from the shared `validation` and `password` namespaces.
- `packages/i18n` `mobile` block: removed the strings duplicated by Track A's shared namespaces (contract note 10). `noChanges` moved to `mobile.profile`. Still insertions only relative to `main`.
- `docs/plans/S1-mobile.md`: all 7 contract gaps marked resolved, with the mobile change for each.

### Verification

| Command | Result |
|---|---|
| `pnpm lint`, `pnpm typecheck` | Clean |
| `pnpm test` | Green: mobile-auth 33 (+4 skipped), mobile-citizen 28/28, mobile-field 17/17, i18n 7/7, all Track A suites green |
| `PRISM_URL=http://127.0.0.1:4010 pnpm --filter @istigaba/mobile-auth test` | 37/37 against the updated contract |
| `pnpm traceability` | Passes |

### Next

- Commit (owner to confirm), then run both apps on an Android EAS dev build against Track A's real S1 backend.

## 2026-11-30 — S1 mobile verified against Track A's real backend

### Done

- `packages/mobile-auth/test/api.integration.test.ts`: opt-in end-to-end test against the real Laravel S1 API, run with `API_URL=http://127.0.0.1:8000/api/v1`. It is skipped in normal runs and CI. It covers:
  - `401 invalid_credentials` and register, then login;
  - `409 email_taken`;
  - `/me` (Citizen, no permission codes);
  - `PATCH /me`, location consent grant and revoke (stored location cleared);
  - refresh rotation and bootstrap after a restart;
  - `422 invalid_current_password`, and change password (new pair; only the new password signs in);
  - the field app's role gate (session revoked on the server);
  - logout (access token denied at once, refresh token revoked).
- Local setup only (git-ignored files):
  - `apps/api/.env` got the S1 keys from `.env.example` (JWT secret via `php artisan jwt:secret`, random local admin password);
  - `db:seed` ran on the dev database (4 roles, 20 permissions, first admin);
  - `apps/mobile-*/.env` were created from `.env.example` (emulator URL `http://10.0.2.2:8000/api/v1`).

### Verification

| Command | Result |
|---|---|
| `API_URL=http://127.0.0.1:8000/api/v1 pnpm --filter @istigaba/mobile-auth exec vitest run test/api.integration.test.ts` | 12/12 against `php artisan serve`; the server log shows the real calls |
| `pnpm --filter @istigaba/mobile-auth test` | 33 passed, 16 skipped (Prism and real-API suites are opt-in) |

### Not covered

- Login lockout (it would lock the account for 15 minutes).
- `409 phone_taken` on profile edit.
- A run of the app UI on a device (needs an EAS development build).

## 2026-11-30 — S1 mobile screens verified against the real backend

### Done

- Added `apps/mobile-citizen/test/real-api.ui.test.tsx` and `apps/mobile-field/test/real-api.ui.test.tsx`. They drive the real screens (RNTL) against Laravel with no API mocks, and are opt-in via `REAL_API_URL` (skipped in normal runs and CI).
- In the React Native Jest environment, `fetch` is mocked and axios resolves to its browser (fetch) build. These two files therefore map `axios` to its Node build, so requests reach the server. App code is unchanged.
- Local test data in the dev DB: one field unit, "S1 Test Unit", and one field representative, `ui-field@example.com`. The password is random per run and never printed.

### Verification

| Run | Result |
|---|---|
| Citizen screens (register, profile, consent, edit, wrong/correct password change, logout, wrong/correct login, duplicate email) | 8/8 |
| Field screens (admin rejected with `wrong_app_role`, field rep login, profile with unit, logout) | 4/4 |
| Laravel log | 28 real `/api/v1` calls from the screen tests |
| Normal app runs | citizen 28 passed + 8 skipped; field 17 passed + 4 skipped |

### Not covered

- Rendering on a real device or emulator. The machine has an Android SDK and a `Pixel_8` AVD, but a local native build (`expo run:android`) downloads Gradle dependencies, so it waits for the owner's go-ahead.

## 2026-12-01 — S1 mobile run on the Android emulator (Expo Go) against the real backend

### Done

- Ran both apps on the `Pixel_8` AVD (Android 17) in Expo Go 57.0.9 (`expo start --go --offline`), against `php artisan serve` (Herd PHP 8.4) at `http://10.0.2.2:8000/api/v1`. Driven with `adb` taps and screenshots.
- UI fixes found on the device (both apps):
  - `app/(tabs)/_layout.tsx`:
    - tabs are text-only, because no icon set is installed and the empty icon slot rendered a missing-glyph box;
    - the tab bar uses the `tabbar`, `tabbar-active`, `tabbar-inactive` and `border` tokens, so it is no longer white in dark mode.
  - `src/components/HomePlaceholder.tsx`: wrapped in a top `SafeAreaView`; the title no longer overlaps the status bar.
  - `AuthGate` Stack: `headerStyle`, `headerTintColor` and `contentStyle` come from tokens, so the native header follows dark mode.
  - `Screen`: a new `header` prop drops the top inset under a native header. It is used by the edit-profile and change-password screens, which had double top padding.
  - `ProfileInfo`: the phone value gets a left-to-right mark, so "+963…" no longer renders as "963…+" in RTL.

### Verification (emulator, real backend)

| Flow | Result |
|---|---|
| Citizen register (empty-form validation, then success → login → `/me`) | Pass |
| Citizen profile, location consent on (`PUT /me/location-consent`) | Pass |
| Dark mode, Arabic labels, session restored after an app restart | Pass |
| Edit profile (rename saved; "no changes" message when nothing changed) | Pass |
| Change password (server `invalid_current_password` on field + form, then success) | Pass |
| Logout with confirmation (`POST /auth/logout`) | Pass |
| Login with the old password (`invalid_credentials`), then with the new one | Pass |
| Field app login screen (admin-created accounts note, no register link) | Pass |
| Field app rejects a Citizen (`wrong_app_role`; login → `/me` → logout on the server) | Pass |
| Field rep login, profile with unit, no consent row, dark mode, logout | Pass |
| `typecheck`, ESLint, Prettier; Jest citizen 28 + 8 skipped, field 17 + 4 skipped | Clean / green |

### Open (needs an EAS development build to confirm)

- RTL in Expo Go is unreliable. `applyDirection` calls `forceRTL` and `reloadAppAsync` when the language changes, and the layout flipped to RTL only for screens mounted after the reload. Every cold start in Expo Go came back LTR, and the app re-asserts the direction only on a language change, not at launch. Expo Go is not a supported target (`apps/*/CLAUDE.md`), so this must be rechecked on a dev build before any change.
- Some wrap-content Arabic labels lose their last word in Expo Go: "إظهار كلمة المرور" and the button "تغيير كلمة المرور" render as "… كلمة". The accessibility tree holds the full text, and English is unaffected.
  - Tried and reverted: `textBreakStrategy="simple"`, and setting `letterSpacing` only when tracking is defined. Neither helped.
  - Suspected cause: Expo Go scopes custom font names, so measurement uses a narrower fallback Arabic font. To be confirmed on a dev build.
- The field unit type shows the raw server value ("إسعاف") in the English UI. If the API returns an enum code, it needs a localized label; check against the contract.
- The "no changes" notice on edit profile uses the danger tone; an info tone may suit it better (minor).

### Not covered

- Lockout (would lock the account for 15 minutes) and `409 phone_taken` on profile edit, as before.

## 2026-12-01 — S1 field app restyled to the field-unit UI/UX design

### Done

- Source: the owner's "Estijaba — UI UX-field-unit" PDF, pages 1 and 12 (login, ar/en) and 11 and 22 (Account, ar/en). The other pages are later slices (missions, unit, notifications).
- The "System Administrator" PDF covers `apps/web-admin` (Track A), so it was not applied here.
- Dependencies (owner-approved): `lucide-react-native` 1.73.0 (the design and DESIGN_TOKENS.md use Lucide) and `react-native-svg` 15.15.4 (the Expo SDK 57 version). They are pinned in `packages/ui` and the two app manifests; the workspace catalog was not touched.
- `packages/ui`:
  - `icons.ts` re-exports the Lucide icons in use.
  - New primitives: `SegmentedControl` (optional `stretch`), `SettingsCard` / `SettingsRow` (icon, title, subtitle, trailing or footer, direction-aware chevron, stable row keys), `Avatar`, `Badge`.
  - `Button`: optional leading `icon` and an `outline-destructive` variant.
- `apps/mobile-field`:
  - Login: language switch (عربي / EN), logo tile, wordmark, "Field Units app" badge, title, form, and an info note with the design's wording.
  - Account:
    - navy `AppBar` (field-header tokens; light status bar while focused);
    - identity card (avatar, name, role, email);
    - settings list: unit (type · "set by the System Administrator"), language, theme, edit details, change password;
    - outlined logout button at the bottom.
  - Tab bar: Lucide icons with the 3 px active indicator.
- Deviations from the design (kept on purpose):
  - The theme row is not in the design; CLAUDE.md §9 requires a system/light/dark switch.
  - The "edit details" row covers FR-002 (`PATCH /me`).
  - The show/hide password toggle stays.
  - The phone number is no longer on the Account card; it can still be changed on the edit screen.
- `packages/i18n` (`mobile.*` only): `auth.fieldAppBadge`; `profile.unitAssignedByAdmin`, `languageHint`, `themeHint`, `editHint`, `passwordHint`, `languageShort.{ar,en}`; `auth.adminCreatedAccounts` reworded to the design text.
- Jest (both apps): `lucide-react-native` is mapped to its CommonJS build, because jest-expo does not transform the `.mjs` entry.
- The citizen app is unchanged (no citizen design was provided).

### Verification

| Check | Result |
|---|---|
| `pnpm lint`, typecheck (ui, i18n, both apps) | Clean |
| Jest field | 19 passed + 4 skipped (new: login badge and language switch, theme switch from Account) |
| Jest citizen | 28 passed + 8 skipped |
| i18n parity | 7/7 |
| Emulator (Expo Go, real backend) | Login ar/en and Account in light and dark match the PDF; field rep login works; status bar is correct on Account and Home |

### Open

- Visual check on an EAS dev build (RTL mirroring; Expo Go keeps the layout LTR, as noted earlier).
- The tab bar has Home and Account only until the Missions, Unit and Notifications tabs arrive in later slices.

## 2026-12-01 — S1 citizen app aligned with the field design language

### Done

- Owner request: apply the field-unit design language to the citizen app (no citizen PDF exists).
- `apps/mobile-citizen`:
  - `AuthHeader` (login and register): language switch, logo tile, wordmark, a "تطبيق المواطن" badge (existing `apps:citizen` key, User icon), title and subtitle.
  - Account:
    - `AppBar`. It is neutral (card colour plus a bottom border), because the tokens define a navy header for the field app only (`field-header`).
    - Identity card: avatar, name, role, email, and the phone with a left-to-right mark.
    - Settings list: location consent (MapPin icon and a switch, `testID` `location-consent`; its error now shows inside the row), language, theme, edit details, change password.
    - Outlined logout button with an icon.
  - Tab bar: the same Lucide icons and active indicator as the field app.
  - New `src/components/LanguageToggle.tsx` and `AppBar.tsx`. These are app-local copies, because apps may not import from each other.
- `packages/ui`: `MapPin` added to `icons.ts`.

### Verification

| Check | Result |
|---|---|
| `pnpm lint`, typecheck (ui, i18n, mobile-auth, both apps) | Clean |
| Jest citizen | 30 passed + 8 skipped (new: login badge and language switch; theme switch from Account; phone with LRM) |
| Emulator (Expo Go, real backend) | Session restored on launch; Account in dark and light; consent turned off (`PUT /me/location-consent`); logout; login and register screens in the new style |

### Open

- On newly opened screens in Expo Go, some Arabic wrap-content labels still lose their last word (badge "تطبيق المواطن" → "تطبيق", "إظهار كلمة المرور"). The same labels render in full on the login screen. This is the issue already recorded above; it needs a dev build to confirm.

## 2026-12-01 — S1 mobile design fixes (owner feedback)

### Done

- `packages/ui` `Text`:
  - Native line height is floored at 1.5 × size (Arabic) and 1.3 × size (English). The `single` leading of `button-mobile` clipped the bottom of Arabic glyphs on every button. Latin display numerals keep their design leading. Tokens in `packages/config` are unchanged.
  - Defaults to `textBreakStrategy="simple"`. Android's default breaker under-measured custom fonts in wrap-content containers and dropped the last word (badge "تطبيق المواطن" → "تطبيق").
- `packages/ui` `TextField`: the show/hide password toggle is now an `Eye`/`EyeOff` icon. The localized show/hide strings remain its `accessibilityLabel` (ar and en). `Eye` and `EyeOff` were added to `icons.ts`.
- Test: the citizen `ui-primitives` test asserts the toggle has no visible text and that its label switches to "hide".

### Verification

| Check | Result |
|---|---|
| Typecheck (ui, both apps), ESLint | Clean |
| Jest citizen | 30 passed + 8 skipped |
| Jest field | 19 passed + 4 skipped |
| Device | Not re-checked this session |

### Open

- Official logo: no logo asset exists in the repo (the app icon is still the Expo default). Waiting for the owner to provide the file; then it replaces the `Activity` tile in both `AuthHeader`s.

## 2026-12-01 — S1 mobile design fixes, round 2 (owner feedback on the emulator)

### Done

- Official logo: the owner supplied the artwork. `packages/ui/assets/logo-mark.png` is the shield, pin and pulse mark cropped from it. New `packages/ui` `Logo` primitive (bordered rounded tile, decorative for assistive tech). It replaces the `Activity` tile in both `AuthHeader`s (login and register). The Arabic wordmark and the app badge stay as localized text (i18n). The app icon and splash are still the Expo defaults.
- RTL: `ThemeProvider` now sets the root layout `direction` from the UI language (`rtl` for Arabic). Before, only `I18nManager` decided the direction, and it never applies in Expo Go (every cold start came back LTR). `SettingsRow` picks its chevron from the language, not `I18nManager.isRTL`.
- Types: `packages/ui/src/assets.d.ts` declares `*.png`. Both app tsconfigs include it.
- Verified from the emulator screenshot that the earlier fixes (eye icon, line-height floor, badge) were NOT in the running citizen bundle: the Metro servers on 8081 and 8082 were not picking up edits made while they ran. They must be restarted with `--clear`.

### Verification

| Check | Result |
|---|---|
| Typecheck (ui, both apps), ESLint, Prettier | Clean |
| Jest citizen / field | 30 + 8 skipped / 19 + 4 skipped |
| `expo export --platform android` (citizen, clean cache) | Builds; includes `logo-mark.png` |
| Emulator | Not re-checked after these edits: restarting the owner's Metro servers was not allowed from this session |

### Open

- Re-check on the emulator after restarting both Metro servers with `--clear`: logo tile, RTL mirroring, full badge text, button text not clipped, eye icon.
- If words are still clipped or dropped after the restart, the cause is Expo Go's font scoping (see the earlier note), and it needs a dev build.

## 2026-12-01 — S1 mobile design fixes, round 3 (verified on the emulator)

### Root cause of "the changes never show"

- The Metro servers (8081 citizen, 8082 field) were started with `CI=1` ("Metro is running in CI mode, reloads are disabled"), so they never saw edits made while they ran. The 8081 server was restarted without `CI` and with `--go --offline --clear`. The 8082 (field) server has not been restarted yet.
- Run Metro from a normal shell, never with `CI=1`.

### Done

- App icon and splash for both apps, generated from the official logo:
  - `icon.png` (opaque white), Android adaptive foreground (transparent, safe zone), white background, monochrome silhouette.
  - `splash-icon.png` (light, white background) and `splash-icon-dark.png` (white tile on navy).
  - `app.json` (both apps): adaptive icon background `#FFFFFF`; splash background `#FFFFFF`, `imageWidth` 220, and a `dark` variant (`#0F2A47`).
  - Expo Go ignores these assets. They show only in a dev or EAS build.
- `packages/ui` `Badge`: the label is `numberOfLines={1}`. On the register screen the label wrapped to a second line and was clipped ("تطبيق المواطن" showed as "تطبيق").

### Verification (emulator, Expo Go, citizen app, real bundle)

| Check | Result |
|---|---|
| Login and register in Arabic | Logo tile, RTL layout, full "تطبيق المواطن", eye icon, buttons not clipped (including the tanween and shadda in the labels) |
| Register, back, register again | Badge text stays complete |
| English | LTR, "Citizen App" complete, eye icon on the right |
| Typecheck (ui, both apps), ESLint, Prettier | Clean |
| Jest citizen / field | 30 + 8 skipped / 19 + 4 skipped |

### Open

- Restart the field Metro (8082) the same way, then check its login in the emulator.
- Check the new icon and splash on a dev build.

### Field app run (2026-12-01, later)

- Both Metro servers (8081, 8082) were stopped. The field server was started from a normal shell on 8082 with `--go --offline --clear` (no `CI`) and the field app was opened in Expo Go on the emulator via `adb`. The served bundle contains the logo, the explicit RTL direction and the eye icon.
- Field Account screen checked in Arabic: RTL mirroring, left-pointing chevrons, full labels, logout button not clipped. The field login screen was not visited, because that needs a logout of the restored session.
- The citizen server on 8081 is stopped.

### Both apps in Expo Go (2026-12-01, evening)

- Laravel is up on 8000 (`/health` ok, `POST /api/v1/auth/login` answers 401 `invalid_credentials` for bad credentials).
- Both Metro servers run from a normal shell with `--go --offline --clear` and no `CI`: citizen on 8081, field on 8082. Both bundles contain the logo, RTL direction and eye icon.
- Both apps were opened once in Expo Go through `adb`, so both are in "Recent history". The field login (dark mode, new logo) was seen. The citizen app was left in Arabic. Opening a second project while one was loading left Expo Go on its spinner, so open them one at a time (force-stop Expo Go if it hangs).
- The Expo Go history also holds one older entry that never loads (a dead server URL). It can be removed with CLEAR.

## 2026-12-02 — Account header unified across both apps

- Owner request: the citizen Account app bar was white in light mode while the field one is navy. Both now use the same navy bar (`field-header` and `field-header-foreground` tokens), with the light status bar and the 1 px `field-header-border` edge (transparent in light, visible in dark).
- `apps/mobile-citizen/src/components/AppBar.tsx` is now byte-identical to the field copy (apps cannot import each other, so keep both in sync). The earlier "neutral bar" deviation is gone: the tokens are available to both apps through `useTokens`.
- Other Account parts already matched (same tab layout, `AuthGate` headers, settings list and logout button); only the content differs by role (location consent for citizens, unit row for field reps).
- Verified on the emulator: citizen Account in light mode shows the navy bar with a white title. Typecheck, ESLint, Prettier clean. The field copy changed only by the border line.
- Jest: the citizen `profile.test.tsx` mock of `expo-router` gained `useFocusEffect` (the shared AppBar uses it), as the field test already had. Citizen 30 + 8 skipped, field 19 + 4 skipped.

### 2026-12-02 — AppBar unification reverted (owner request)

- The AppBar unification above was undone. The citizen app bar is neutral again (card colour plus a bottom border, no navy), the field app bar is navy as before (no extra border line), and the citizen `profile.test.tsx` `expo-router` mock is back to `useRouter` only.

## 2026-12-02 — Track A → Track B sync set up (first /sync-track-a, full review)

- `git pull --rebase origin main`: already up to date at `850e1cb`. `pnpm install --frozen-lockfile` clean.
- `CLAUDE.local.md` gained the line `Active developer track on this machine: **Track B**` (owner approved). `pnpm sync:status` now reports `Track: B`.
- First sync: no baseline existed, so this was a full review of the mobile code against the current contract, shared packages and the S1 Contract Notes.

### Changes (Track B files, uncommitted)

- **Error handling** (`packages/mobile-auth/src/errors.ts`):
  - field mapping is now `FIELD_FOR_CODE ... satisfies Record<ApiErrorCode, FormField | null>`, so a new catalog code fails `tsc`;
  - known codes are detected with `isApiErrorCode` from `@istigaba/api-client` (was `isKnownErrorCode` from i18n). Messages stay `errors:<code>` with the `errors:unknown_error` fallback;
  - 429 still uses `retryAfterSeconds`. New tests cover `POST /me/password` 429 `account_locked` / `rate_limited` and check that every `API_ERROR_CODES` entry maps to `errors:<code>`.
- **Validation** (`packages/mobile-auth/src/schemas.ts`): local phone regex and lengths replaced by `isE164Phone`, `PHONE_MAX_LENGTH`, `PASSWORD_MIN_LENGTH`, `FULL_NAME_MAX_LENGTH`, `EMAIL_MAX_LENGTH` from `@istigaba/config`. Behaviour is unchanged. The `PASSWORD_MIN` / `PHONE_PATTERN` exports were removed (nothing used them).
  - `@istigaba/config: workspace:*` added to `packages/mobile-auth/package.json` (owner approved). `pnpm install` added one workspace-link entry to `pnpm-lock.yaml`.
- **API target** (API_ENVIRONMENTS.md, "Mobile apps"):
  - `resolveApiTarget` in `packages/mobile-auth/src/api-target.ts`: `EXPO_PUBLIC_API_TARGET=mock|api` (default `mock`). An empty URL for the selected target throws, with no fallback;
  - both `src/lib/api.ts` use it;
  - both `.env.example` document `EXPO_PUBLIC_API_BASE_URL` (with `/api/v1`) and `EXPO_PUBLIC_MOCK_API_BASE_URL` (without);
  - scripts `start:mock`, `start:api`, `android:mock`, `android:api` run `scripts/start-target.mjs`. It is a small Node launcher, so the scripts work on Windows with no new dependency;
  - `DevApiTargetBadge` (dev builds only, i18n keys `mobile.dev.*`) is mounted in both root layouts.
- S1 behaviour matches the Contract Notes:
  - register has no tokens and logs in next;
  - single-flight refresh rotation, stored before use, never replayed;
  - logout then clear on a role mismatch;
  - password change applies the new pair;
  - consent toggle only. Periodic location sending is deferred to S3 per `S1-mobile.md`.

### Verification

| Check | Result |
|---|---|
| mobile-auth typecheck / test | clean / 39 passed + 16 skipped; with `PRISM_URL` 43 passed + 12 skipped (before the follow-up) |
| mobile-citizen typecheck / test | clean / 33 passed + 8 skipped (8 suites) |
| mobile-field typecheck / test | clean / 22 passed + 4 skipped |
| ui typecheck, i18n test, api-client typecheck, web-ui error-codes test | clean, 7/7, clean, 59/59 |
| ESLint, Prettier (Track B paths + i18n) | clean |
| Emulator (Pixel_8, Expo Go, citizen, mock target) | badge "واجهة API: محاكاة Prism"; Prism logged `POST /auth/login` and `GET /me` (200) from the app via `http://10.0.2.2:4010` |
| Baseline | `pnpm sync:mark` at `850e1cb`; the SessionStart hook prints nothing |

### Follow-up (owner review, same day)

- `start-target.mjs` lives in `apps/mobile-*/scripts/` (Track B), not in the root `scripts/` folder, so nothing moved.
- Production safety: `resolveApiTarget(env, __DEV__)` defaults to `mock` only in development builds. Any other build needs `EXPO_PUBLIC_API_TARGET=api` and throws at launch when it is missing or `mock`. Tests cover both cases. `.env.example` says release builds must set it (e.g. in the EAS build env).
- The local `apps/mobile-*/.env` files got `EXPO_PUBLIC_MOCK_API_BASE_URL=http://10.0.2.2:4010` (owner approved; git-ignored, not committed).
- The dev badge sits above the gesture bar: its bottom offset is the safe-area inset + 8, read from `SafeAreaInsetsContext`, so it also renders without a provider.
- Start scripts re-run. Each Metro bundle carries the expected values:
  - `start:mock` (both apps): `EXPO_PUBLIC_API_TARGET="mock"`, mock URL `http://10.0.2.2:4010`;
  - `start:api` (both apps): `EXPO_PUBLIC_API_TARGET="api"`;
  - `android:mock` (citizen) starts Metro, then stops at `No development build (example.istigaba.citizen) … is installed`. The emulator has only Expo Go.
- Gates after the follow-up: mobile-auth 41 + 16 skipped; citizen 33 + 8 skipped; field 22 + 4 skipped; typechecks, ESLint and Prettier clean.
- `apps/mobile-citizen/expo-env.d.ts` (written by `expo start`, git-ignored) fails `prettier --check` on Track B paths. It was deleted locally. It comes back on every `expo start` until Track A ignores it in Prettier.

### Open

- Install an EAS development build on the emulator, so that `android:*` and `start:*` open the app directly.
- Request for Track A: add `**/expo-env.d.ts` to `.prettierignore` (ESLint already ignores it).
- Confirm the hook is silent in a fresh Claude Code session.

## 2026-12-05 — S3 mobile: phased plan, design pages, P1 (native modules)

- The S3 plan (`docs/plans/S3-mobile.md`) is now split into phases P0–P7 (owner request). Each phase ends with its tests and checks, a report, and the owner's yes before commit and push.
- P0 is done: `2140a11` (password max 128) and `e3b4daa` (`reports.status.*`, `mobile.reports.*`, `mobile.permissions.*`). `e3b4daa` touches `packages/i18n`: Track A must be told about the new shared `reports.status` block.
- Design pages: the owner's ten mockups (home, report type, new report, my reports, report tracking; en and ar) are in `apps/mobile-citizen/design/` with `INDEX.md`. Plan section "Design pages" maps them to S3. Owner answers D1–D4: stored Arabic type names in both languages (S2 Q12); parts of S5/S6/S8/S9/S10 hidden; no map in step 2; pages kept in the app folder.
- P1 (T2):
  - `expo-image-picker`, `expo-location`, `expo-audio`, `expo-file-system` (SDK 57 versions) in `package.json` and `pnpm-lock.yaml`; rows appended to `docs/engineering/VERSIONS.md`.
  - `app.json` plugins with neutral English permission texts. Location is foreground only (no background location, no foreground service); no camera permission; audio background playback and recording off. `npx expo config --type introspect` shows no `ACCESS_BACKGROUND_LOCATION`, no `CAMERA` and no `UIBackgroundModes`.
  - Jest mocks for the four modules in `test/setup.ts`; new `test/native-config.test.ts` (FR-007, D-32).

### Verification

| Check | Result |
|---|---|
| mobile-citizen typecheck | clean |
| mobile-citizen Jest | 41 passed + 8 skipped (10 suites). Jest prints a "worker failed to exit gracefully" warning at the end |
| ESLint (citizen tests), Prettier (touched paths), traceability | clean |
| `npx expo export --platform android` | bundle built |
| Emulator | not run (no emulator was running) |

### Next

- P2: report form (types, description, address, current location, anonymous, JSON submit, error mapping), routes, tabs and home.

## 2026-12-06 — S3 mobile P2: manual report form

- Home (`src/components/HomeScreen.tsx`, design 01): welcome + `me.full_name`, "Security report" card (opens step 1 on `البلاغات الأمنية`), "Manual report" row. SOS, AI assistant, alerts and the bell stay hidden (D2). `HomePlaceholder` removed.
- `features/reports`: `reportsApi` (`listTypes` with `purpose=manual_report`, `create` JSON), `useReportTypes`, `useCreateReport` (invalidates `['my-reports']`), `report.schema.ts`, and `NewReportScreen` with two steps:
  - step 1 (design 02): types grouped by category, category icon, suggested authority, selected chip filled with a check icon, Continue disabled until a type is picked;
  - step 2 (design 03): type card with "Change", required description, location card without a map (D3), location description (≤ 255), hide-identity card with the Q3 note when a point is attached, Send.
  - Errors: 422 fields under their fields, `sos_type_not_allowed` / `report_type_required` under the type, 429 retry time, offline `network_error`. Not queued offline. On success: back to home with "Your report was sent".
- `src/services/location.ts`: foreground permission (granted / undetermined / denied / blocked), one balanced fix with a 15 s timeout, typed errors. The in-app explanation is shown before the system prompt; blocked shows a message and "Open settings".
- Route `app/reports/new.tsx`, protected in `AuthGate`.
- `packages/i18n`: 13 new keys appended to `mobile.reports.home` and `mobile.reports.form` (no existing key changed). Track A is to be told.
- `packages/ui`: icons `ArrowLeft`, `ArrowRight`, `Car`, `Check`, `Crosshair`, `FileText`, `Flame`, `HeartPulse`, `Pencil`, `Send` added to `icons.ts`.
- Bug found on the emulator: Prism returned a type with `id: 0` and the form refused it because the schema required a positive id. The contract types `report_type_id` as a plain integer, so the rule was removed (regression test added first).

### Verification

| Check | Result |
|---|---|
| citizen / ui typecheck | clean |
| citizen Jest | 65 passed + 10 skipped (Prism and real-API suites are opt-in) |
| i18n parity, ESLint, Prettier, traceability | clean |
| Prism smoke (`PRISM_URL`, `test/reports.prism.test.ts`, Node environment) | 2/2 |
| Emulator (Pixel_8, Expo Go, mock target, Arabic RTL, light) | home, step 1, step 2, permission explanation, "location unavailable" message, and a sent report (Prism logged `POST /me/reports`, success dialog, back to home) |

- Not checked on the device: a successful GPS fix (the emulator showed Google's "Location Accuracy" consent dialog, which was declined), English and dark mode. Jest covers them.
- `pnpm start:mock` adds `--dev-client`, so it cannot be combined with `--go`. Expo Go was started with `EXPO_PUBLIC_API_TARGET=mock npx expo start --go --offline --clear`.

### Next

- P3: photo and video attachments (picker with `exif: false`, D-24 limits, multipart G1, upload progress).

## 2026-12-06 — S3 mobile P3: photo and video attachments

- `features/reports/attachment-limits.ts`: D-24 limits (≤ 5 files; image jpeg/png/webp ≤ 10 MB; video mp4 ≤ 50 MB; voice note limits ready for P6) and `checkAttachment` with localized messages. The server stays authoritative.
- `src/services/media.ts`: gallery picker with `exif: false`, multiple selection limited to the free slots, and compatible output (JPEG / mp4 where the OS supports it). Size falls back to the file on disk.
- `useAttachments` and `AttachmentsField` (design 03): photo thumbnails and video tiles with size, remove button per item, "N of 5" counter, Photo / Video add tiles disabled when full or sending, per-item errors (`attachments.N`, G2) and a field error. Placed above the hide-identity card as in the design.
- Submit: JSON without attachments, multipart with them (`createWithAttachments`, G1 names: `location[latitude]`, `location[longitude]`, `is_anonymous` = `1`/`0`, `attachments[]`). The send button shows the upload percentage and stays disabled until the upload ends.
- `packages/i18n`: `mobile.reports.form.removeAttachmentNamed` appended (ar/en). `packages/ui`: icons `Image`, `Video`, `X`. Track A is to be told.
- Tests: `test/setup.ts` uses React Native's `FormData` so the multipart parts can be checked; the progress test finishes the upload itself so Jest no longer hangs. Jest is run with `--forceExit` (owner request).

### Verification

| Check | Result |
|---|---|
| citizen / ui typecheck | clean |
| citizen Jest (`--forceExit`) | 77 passed + 10 skipped (13 suites) |
| i18n parity, ESLint, Prettier, traceability | clean |
| Emulator (Pixel_8, Expo Go, mock target, Arabic RTL, light) | photo picked → thumbnail tile with size; video picked → video tile with size; counter 2 of 5; send reached Prism as multipart |

- Prism returned 422 on the multipart send: `is_anonymous must be boolean`. Prism coerces multipart values (`report_type_id` passed) but accepts only `true`/`false` for booleans. The plan's assumption that Prism does not check multipart bodies was wrong and is corrected.
- Owner decision: keep `is_anonymous` = `1`/`0` (Laravel `boolean` rule). G1 stays open for Track A (confirm, or add an `encoding` block to `openapi.yaml`). Until then a send with attachments cannot succeed against the mock; the JSON send without attachments still does.
- Not checked on the device: the success dialog after a multipart send (blocked by G1), English and dark mode. Jest covers them.

### Next

- Tell Track A: the new i18n key and gap G1.
- P4: my reports list and detail (with the home "active report" card and the My reports tab).

## 2026-12-06 — S3 mobile P4: my reports list and report tracking

- `features/my-reports` (FR-010, FR-009):
  - `myReportsApi` (`list`, `get`). The status filter is sent as `status=a,b` (contract `style: form, explode: false`) through a per-request `paramsSerializer`; Axios would send `status[]=…`. No `api-client` change.
  - Query keys sit under `['my-reports']` (list per filter, active, detail), so the existing invalidation after a new report refreshes all of them. A 404 detail is not retried.
  - **My reports tab** (design 04): All / In progress / Closed chips (radio, selected state), newest first, 20 per page, next page on scroll, pull-to-refresh, empty / loading / error-with-retry states. Card: type, category, status badge (dot + label), location text, date · source, "Identity hidden" badge when anonymous.
  - **Report tracking** `reports/[id]` (design 05): header with the short id (LRM), summary card (type, category · via source, severity badge with icon + text, location text, description, identity badge), close-reason card when closed (D-26), timeline (time order, last entry "Current status", forward states greyed, none after `closed`), attachments metadata card (kind, size, time; `download_url` never shown). 404 shows "not found".
  - **Home**: "Your active report" card = newest non-closed report (`per_page=1`); hidden when none, loading or on error; opens tracking.
  - Dates: Latin digits and 24 h clock in both languages (`ar-SY-u-nu-latn`, `en-GB`), "Today 22:42" for today.
- No design, needs review: close-reason card, attachments card, list empty/loading/error states.
- Small refactors (no behaviour change): shared `src/components/BackHeader.tsx` (the report flow header now uses it); `useFileSize` moved to `src/lib/format.ts`.
- `packages/i18n`: 17 keys per language appended under `mobile.reports` (`home.activeReport`; `list.filterOpen`, `filterClosed`, `identityHidden`, `today`; `detail.tracking`, `currentStatus`, `severity`, `via`, `todayDate`, `reference`; new `severity` block). No existing key changed. Track A is to be told.
- `packages/ui`: icons `CircleAlert`, `Mic`, `OctagonAlert`, `TriangleAlert`.

### Verification

| Check | Result |
|---|---|
| citizen / ui typecheck | clean (typed routes regenerated by a short `expo start`) |
| citizen Jest (`--forceExit`) | 98 passed + 10 skipped (17 suites); 21 new tests in `my-reports.test.tsx` and `my-reports-format.test.ts` |
| i18n parity, ESLint, Prettier, traceability | clean |
| Prism smoke (`PRISM_URL`) | 4/4, incl. `listMyReports` with the comma-separated filter (request validated by Prism) and `getMyReport` |
| Emulator (Pixel_8, Expo Go, mock target, Arabic RTL, light) | home active-report card, My reports tab, tracking screen; owner tested by hand before the push |

- Prism adds an example-only `unread_count` to `meta`, so the smoke test checks the required keys only.
- Expo Go hung at "Bundling 99%" over the LAN address; `adb reverse tcp:8081 tcp:8081` and `exp://127.0.0.1:8081` fixed it.
- With Prism's Latin placeholder text the "category · via source" line renders LTR; real Arabic categories render RTL.
- Not changed: after a new report the app still goes back home with a message (P2 behaviour); the plan's "open the new report's detail" is left for the owner to decide.

### Next

- Tell Track A: the new i18n keys (and G1 still open).
- P5: foreground periodic location (`PUT /me/location`, consent-aware).

## 2026-12-06 — S3 mobile P5: foreground location updates

- `src/services/location.ts`:
  - `createForegroundUpdates({ send })` with `start` / `stop` and `LOCATION_UPDATE_INTERVAL_MS` = 60 s. The first tick runs at once, then every 60 s (a `setTimeout` chain, so ticks never overlap).
  - A restart within 60 s waits for the rest of the interval. Moving the app in and out of the foreground never sends a burst; the server limit is 10/min.
  - After `stop`, a fix still in progress is dropped, never sent.
  - A tick with no OS permission, no fix, 429 or a network error is skipped silently. Coordinates are never logged.
  - `getCurrentPosition({ silent: true })` for the ticks passes `mayShowUserSettingsDialog: false`. **Found on the emulator:** without it, every tick opened Google's "Location Accuracy" dialog when that setting is off. The one-shot fix from the report form keeps the dialog (user-initiated, P2 behaviour unchanged).
- `features/profile`:
  - `api/location.api.ts` (`updateMyLocation`, `PUT /me/location` with `{ location }`) and `isConsentRequired` (409 `location_consent_required`).
  - `hooks/useForegroundLocationUpdates.ts`: runs only while signed in, `me.location_consent === true` and `AppState === 'active'`. It stops on background, logout or session end, and on consent revoke once `/me` is refetched (D-15). On 409 it stops at once and refetches `/me`.
  - The OS permission is checked on every tick and never requested here. The report form stays the only place that explains and asks. No background permission (D-32).
  - `components/ForegroundLocationUpdates.tsx` (renders nothing), exported from the feature `index.ts` and mounted in `app/_layout.tsx` next to `AuthGate`.
- Comments updated in `LocationConsentRow.tsx` and the `services/location.ts` header. No i18n, `packages/*`, contract or dependency change.

### Verification

| Check | Result |
|---|---|
| citizen typecheck, ESLint, Prettier (citizen src/app/test), traceability | clean (FR-027 now also in `test/location-updates.test.tsx`) |
| citizen Jest (`--forceExit`) | 112 passed + 12 skipped (18 suites; the skipped ones are the opt-in Prism and real-API suites). 14 new tests in `test/location-updates.test.tsx` |
| Mutation check | with the immediate `stop()` on 409 removed, the 409 test fails |
| Emulator (Pixel_8, Expo Go, mock target, Arabic RTL, light) | app reloaded with the P5 bundle (served bundle checked for `useForegroundLocationUpdates` and `mayShowUserSettingsDialog: false`). Before the fix, the Location Accuracy dialog opened at launch; after it, no dialog over 90 s and no JS errors in logcat |

- Not checked on the device: the `PUT /me/location` calls themselves, consent on/off and background/foreground in Prism's log. Prism (4010) and Metro (8081) were started outside this session, so their output was not readable, and they were not restarted. Jest covers these paths.
- Test note: under Jest fake timers, a zero-delay timer set during a React commit fires only after the clock moves 1 ms. The app-level tests use a `settle()` helper for this; app code is unaffected.

### Open (for the owner)

- If the OS location permission was never granted (the user turned consent on in Account but never used "My current location" in the form), nothing is sent: the sender never asks. Should turning consent on also show the in-app explanation and request the foreground permission? This is not in the plan; it was left out.
- On revoke, the sender stops when the refetched `/me` says `location_consent: false` (one round trip after `PUT /me/location-consent` succeeds). A tick in that window gets 409 and stops. The server rejects every write after the revoke either way.

### Next

- P6: voice note (record ≤ 60 s, m4a, 5 MB, deletion rules).

## 2026-12-06 — S3 mobile P6: voice note attachment

- `src/services/audio.ts` (new; plan §E, D-24):
  - microphone permission (`granted` / `undetermined` / `denied` / `blocked`), same shape as `services/location`;
  - `useVoiceRecorder({ maxMs, onRecorded, onFailed })` over `expo-audio` (`RecordingPresets.HIGH_QUALITY` = AAC in MPEG-4, `.m4a`, `audio/mp4`). Phases `idle → starting → recording → stopping`;
  - the recorder stops itself at 60 s twice over: native `record({ forDuration: 60 })` and a JS timer. A native "finished" event near the cap counts as the cap; earlier it counts as an interruption;
  - interruptions keep what was recorded: leaving the app (no background recording) or a system stop. A native error, a start failure or an empty file is a failure;
  - `deleteRecording(uri)` (`expo-file-system`). Every path that does not hand the file over deletes it: cancel, cancel while preparing, failure, empty file, unmount while recording (a layout cleanup, so it runs before `useAudioRecorder` releases the native recorder). A file handed over in an earlier session of the same recorder is never deleted by a later failed start.
- `features/reports`:
  - `useAttachments`: `addRecording` (named `voice-note-N.m4a`, checked against D-24; a refused note is deleted at once), `remove` deletes a voice note's file, `discardRecordings` after a successful send, and an unmount cleanup that deletes the remaining notes when the form is left. After a failed send the notes are kept for the retry (plan §E). Photo and video picking is unchanged.
  - `useMicrophoneAccess`: the localized explanation (`mobile.permissions.microphone.*`) before the system prompt; "Not now" or dismissing the dialog shows nothing; blocked shows the "access is off" message and "Open settings" under the attachments.
  - `VoiceRecorderSheet` (bottom sheet in a `Modal`, mounted only while open): title, "up to 60 s" hint, `display-timer` clock, "Recording m:ss / 1:00" with a dot (`recording-fg`, never colour alone), Start, "Stop and attach", Cancel. Android back = Cancel. A failed start shows a localized message and can be retried. **No design page: needs review.**
  - `AttachmentsField`: "Voice note" add tile (Mic), voice item tile with the length (`m:ss`, design 03) and size, an info notice ("Recording stopped at 60 seconds") and the blocked-microphone block.
  - `NewReportScreen`: wires the above; the voice note goes in the existing multipart send as `attachments[]` `{ uri, name: voice-note-N.m4a, type: audio/mp4 }`.
  - `attachment-limits.ts`: the length is now checked in whole seconds (`Math.round(ms / 1000) > 60`), because a stop exactly at the cap can overshoot by a few milliseconds (60.4 s accepted, 60.6 s and 61 s refused). Track A to confirm the server rule (G3).
- `src/lib/format.ts`: `formatDuration` (`m:ss`, Latin digits).
- `packages/i18n`: `mobile.reports.voice.hint` and `mobile.reports.voice.failed` appended (ar/en). No existing key changed. Track A is to be told.
- `test/setup.ts`: the `expo-audio` mock exposes the recorder (`getStatus`, `uri`) and the status listener the app registers, so tests can emit native events.
- No new dependency, no `packages/ui`, contract or `app.json` change (the `expo-audio` plugin and microphone text were added in P1).

### Verification

| Check | Result |
|---|---|
| citizen typecheck, ESLint (citizen src/app/test), Prettier (citizen + i18n) | clean |
| citizen Jest (`--forceExit`) | 138 passed + 12 skipped (20 suites; the skipped ones are the opt-in Prism and real-API suites). 26 new: `test/voice-recorder.test.tsx` (12), `test/voice-note.test.tsx` (13), `test/attachment-limits.test.ts` (+1) |
| Mutation check | with the deletion on remove, after a successful send, or on leaving the form removed, the matching tests fail |
| i18n tests, `pnpm traceability` | 8/8, passes |
| `npx expo export --platform android` | bundle built |
| Emulator (Pixel_8, Expo Go, mock target, Arabic RTL, light) | explanation dialog → system prompt ("Only this time") → sheet; a real recording attached (0:17, 208 KB); remove → 0 of 5; Android back while recording → nothing attached; home button while recording → note kept (0:05); 60 s cap → note kept at 1:00 (713 KB) with the notice. No JS errors in logcat |

- Not checked on the device: deleting the files themselves (the Expo Go sandbox cannot be listed with `adb`; Jest covers every deletion path), English and dark mode, and a send with a voice note: any multipart send still gets 422 from Prism until Track A settles G1 (`is_anonymous` = `1`/`0`), as in P3.
- The first sheet on the device showed the raw `reports.voice.hint` key: Expo Go was still running a bundle from before the i18n edit. After restarting Expo Go the hint rendered in Arabic.

### Open

- Track A: the two new i18n keys; G1 (multipart encoding) still blocks a real multipart send; confirm the server's voice note length rule (whole seconds vs. exact ms).
- Voice note playback before sending is not in the plan and was not built.

### Next

- P7 (T10): full gates, full emulator pass (both languages, light and dark), S3 closing entry.

## 2026-12-06 — S3 mobile P7 (T10): closure gates, emulator pass, closing entry

P7 is verification. The plan gives it no feature work: full gates, Prism smoke for the four operations, the full emulator flow (ar/en, Light/Dark) and this entry. One defect found during the dark-mode pass was fixed test-first. Nothing is committed (owner instruction for this session).

### P1–P6 status (checked against the code, not only this log)

- All S3 commits are on `origin/main`: `2140a11`, `e3b4daa` (P0; `e3b4daa` is pushed, so the "not pushed yet" note in the plan's P0 row is out of date), `31eef82`, `355890a` (P1), `2758557`, `8dcc2a8`, `9b45916` (P2), `cc44421`, `996f614`, `b54cc39` (P3), `76d2ad7`, `8776f3d`, `091b0d4` (P4), `cdb1317` (P5), `8cb8773`, `b22c645` (P6). `git fetch` brought nothing new; the tree was clean at the start.
- Every test the plan lists ("Tests first") exists with its FR/NFR ID. `pnpm traceability` finds FR-007, FR-008, FR-009, FR-010, FR-027, NFR-013 and NFR-022 in the citizen tests.

### Fixed in P7: switch colours in dark mode (NFR-022, DoD "contrast OK")

- Found on the emulator: the switches used `input` / `primary` for the track and `card` for the thumb. In dark mode the off thumb (`#131C2B`) was the colour of the card it sits on, so only the grey track showed: on the S3 "Hide my identity" card and on the Account "Share location" row.
- `DESIGN_TOKENS.md` §5.3 sets switch track `toggle-off` / `toggle-on` and a `#FFFFFF` thumb in both modes. Both switches now use those tokens; the thumb uses `text-on-chrome`, the token that is `#FFFFFF` in both modes (the doc has no thumb token). The S3 mockup (03) shows the same grey track and white thumb.
- The "on" colour changes from navy (`primary`) to the token green in both switches. The field app has no switch, so it is unaffected.
- Files: `packages/ui/src/primitives/SwitchRow.tsx`, `apps/mobile-citizen/src/features/profile/components/LocationConsentRow.tsx`.
- Tests (red first; jest renders the iOS switch, so the colours are read from `tintColor` / `onTintColor` / `thumbTintColor`): `test/ui-primitives.test.tsx` "NFR-022 SwitchRow uses the toggle tokens and a white thumb in light/dark mode" (2), `test/profile.test.tsx` "NFR-022 the location consent switch uses the toggle tokens and a white thumb in Dark mode" (1).

### Verification

| Check | Result |
|---|---|
| `git fetch` / `git status` at start | up to date with `origin/main`, clean |
| `pnpm typecheck` (all 11 workspaces) | clean (re-run for ui, citizen, field after the fix: clean) |
| `pnpm lint` (ESLint + Prettier, whole repo) | clean before the fix; ESLint on ui/citizen and Prettier on the four touched files clean after it |
| `pnpm traceability` | passes (exit 0) |
| Root tooling suites (`vitest --root .`) | 59/59. The first run inside `pnpm test` timed out one test at 5 s (`tooling/eslint-boundaries.test.mjs`) while the emulator, Metro and Prism were running; it passed alone |
| i18n / config / api-client / mobile-auth | 8/8 / 21/21 / 30/30 / 42 passed + 16 skipped (opt-in suites) |
| web-ui / web-ops / web-admin (Track A, not touched) | 83/83 / 15/15 / 44/44, run one at a time. In the parallel `pnpm -r test` run one web-ui test timed out under load and pnpm stopped the other suites; it passed alone |
| citizen Jest (`--forceExit`) | 138 passed + 12 skipped before the fix; **141 passed + 12 skipped** after it (18 suites + 2 opt-in suites skipped) |
| field Jest (`--forceExit`) | 22 passed + 4 skipped (before and after) |
| Prism smoke, citizen (`PRISM_URL=http://127.0.0.1:4010`, `test/reports.prism.test.ts`) | **4/4**: `listReportTypes`, `createManualReport` (JSON), `listMyReports` (comma-separated status), `getMyReport` |
| Prism smoke, mobile-auth (`test/prism.smoke.test.ts`) | 4/4 |
| `expo export --platform android` (citizen, mock target, output in a temp folder) | bundle built (8.1 MB Hermes) |
| Emulator (Pixel_8, Expo Go, Metro 8081 serving the clean tree, Prism 4010) | see below; no JS errors in logcat |

Emulator pass (owner's Metro and Prism, already running; the app was left in Arabic, light, as found):

| Flow | ar / RTL | en / LTR | Light | Dark |
|---|---|---|---|---|
| Home (welcome, security report, manual report, active report card; S5/S6/S8/S10 parts hidden, D2) | ✓ | ✓ | ✓ | ✓ |
| Step 1 (category card, suggested authority, Continue disabled until picked, selected chip filled + check) | ✓ | ✓ | ✓ | ✓ |
| Step 2 (type card + Change, description required error as text + border, location card, location description, attachment tiles, hide-identity card) | ✓ | ✓ | ✓ | ✓ |
| JSON send (anonymous on) → Prism 201 → "Your report was sent" → home | ✓ | | | ✓ |
| Location: Google "Location Accuracy" dialog declined → "location could not be determined, you can still send" | | ✓ | ✓ | |
| Voice note: sheet, record 0:04, stop and attach (53 KB, 1 of 5), remove (0 of 5) | | ✓ | ✓ | |
| Multipart send with the voice note → Prism 422 (G1); the note is kept for a retry (plan §E) | | ✓ | ✓ | |
| My reports (All / In progress / Closed chips, status dot + label, identity-hidden badge) | ✓ | ✓ | ✓ | ✓ |
| Report tracking (short id, severity icon + text, timeline with "Current status", attachments metadata) | ✓ | ✓ | ✓ | ✓ |
| Account switches after the fix (white thumb, toggle tokens) | ✓ | ✓ | ✓ | ✓ |
| Back from step 2 keeps the selected type in step 1 | | ✓ | ✓ | |

Compared with the design pages 01–05: layout matches, apart from the parts hidden by D2, the location card without a map (D3) and stored Arabic type names in English (D1).

### Not verified in P7 (and why)

- A real GPS fix on the emulator: it needs the Google "Location Accuracy" consent, which was declined (accepting it changes a device-wide Google setting). Jest covers the fix path.
- A successful send with attachments: Prism rejects every multipart body with 422 until G1 is settled (Track A). Photo and video picking were checked on the device in P3 and not repeated.
- Real backend: `apps/api` has no `/me/reports` route yet, so create, list and detail were not run against Laravel, and the opt-in `real-api` report UI test the plan asks for does not exist yet.
- Deleting the voice note files on the device (the Expo Go sandbox cannot be listed with `adb`); Jest covers every deletion path.
- Native permission texts, icon, splash and RTL on cold start: they need an EAS development build (no dev build is installed).

### Known issues (minor, not fixed in P7)

- The native "Your report was sent" dialog (`Alert.alert`) stays white in the app's dark mode (it follows the OS theme), and its button reads "OK" in English in the Arabic UI (the OS default, since no button label is passed). It goes together with the open post-submit decision below.
- When a 422 cannot be mapped to a form field (for example Prism's own error body), the banner says "Please check the highlighted fields" but nothing is highlighted.
- In the English UI the stored Arabic type, category and authority names render in the system Arabic font, because the English text style uses Inter (D1 keeps them Arabic).
- Jest still prints "a worker process has failed to exit gracefully"; runs use `--forceExit` (owner request, P3).

### Files changed in P7 (uncommitted)

- `packages/ui/src/primitives/SwitchRow.tsx` (modified)
- `apps/mobile-citizen/src/features/profile/components/LocationConsentRow.tsx` (modified)
- `apps/mobile-citizen/test/ui-primitives.test.tsx` (modified, 2 tests)
- `apps/mobile-citizen/test/profile.test.tsx` (modified, 1 test)
- `docs/progress-mobile.md` (this entry)
- None created or deleted.

### S3 mobile status

- **Track B code: complete.** Every task T0–T10 is implemented and tested, and all gates are green. The flows work against Prism in both languages and both themes.
- **S3 is not fully closed.** It cannot be closed until these are done:
  1. Track A: settle G1 (multipart encoding, `is_anonymous` `1`/`0` vs `true`/`false`), G2 (422 keys for attachments), G3 (shared D-24 limits) and the voice note length rule. Until G1 is settled, no report with attachments can be sent end to end.
  2. Track A: the S3 backend (`POST/GET /me/reports`, `GET /me/reports/{id}`). Then run the real-API smoke and add the opt-in `real-api` report UI test (plan, Verification).
  3. Owner decisions still open: (a) after a successful send, go to the new report's tracking screen (plan §A) or go home with a message (current behaviour since P2); (b) should turning location consent on also request the OS permission (P5 open question).
  4. An EAS development build for the native-only checks.
- Track A is to be told: the i18n keys added in P2–P6, G1–G3, and that the "on" colour of the switches in `packages/ui` now follows the token doc (`toggle-on`).

### Next

- Owner: review this P7 change and decide whether to commit it (proposed: `fix(ui): switch colours follow the toggle tokens [NFR-022]` for the two code files and tests, then `docs: S3 mobile progress [FR-007,FR-008,FR-009,FR-010]` for this entry).

## 2026-12-06 — S5 mobile: design pages, plan, P1 (idempotency keys, SOS strings)

- Roadmap check: S4 (FR-037) has only a web-admin frontend in `docs/plans/SLICES.md`, so Track B skips it. S5 (FR-006, SOS) targets `apps/mobile-citizen` only. `git fetch` and `pnpm sync:status` found no new Track A changes (baseline `b22c645`), so `/sync-track-a` was not run.
- P0 (`bda7cd8`, pushed): pages 4–5 (ar) and 20–21 (en) of the original citizen PDF exported to `apps/mobile-citizen/design/06-sos-countdown.*` and `07-sos-sent.*`, listed in `INDEX.md`. Plan `docs/plans/S5-mobile.md` approved with the recommended answers to Q1–Q7.
- P1 (T1, Q1): Idempotency-Key generator.
  - The in-app runtime probe could not run: Metro's inspector endpoint answered 401. Source check instead: neither React Native 0.86.3 nor the Expo SDK 57 runtime polyfills (`expo/src/winter`) define `crypto.randomUUID`, so `api.withIdempotencyKey()` would throw on the device.
  - `expo-crypto` `~57.0.4` (SDK 57 version, `npx expo install`); row appended to `docs/engineering/VERSIONS.md`.
  - `packages/mobile-auth`: optional `generateId` in `MobileAuthOptions`, passed to `createApiClient`. `mobile-field` does not pass it and is unchanged.
  - `apps/mobile-citizen/src/lib/api.ts`: `generateId: () => Crypto.randomUUID()`. Jest mock for `expo-crypto` in `test/setup.ts`.
- P1 (T2): `packages/i18n` (append only, 126 lines added, no existing key touched): `mobile.sos.*` (home, countdown, location panel, sent, errors) and `mobile.reports.location.{attached,none}`. Copy from pages 01/06/07; the home body follows Q3 (b). The countdown length and the 429 retry time use `{{count}}` with all six plural forms, because the timeout can be 3–30 s ("5 ثوانٍ" but "12 ثانية").

### Verification

| Check | Result |
|---|---|
| Tests written first | red before the code: `create-mobile-auth.test.ts` (1 of 2 failed), `idempotency.test.ts`, `sos-i18n.test.ts` (5 of 5 failed) |
| mobile-auth vitest | 44 passed + 16 skipped (2 new FR-006 tests) |
| citizen Jest (`--forceExit`) | 147 passed + 12 skipped (6 new) |
| field Jest | 22 passed + 4 skipped (unchanged) |
| i18n tests | 8/8 |
| `tsc --noEmit` (mobile-auth, citizen, field, i18n), ESLint, Prettier (touched paths), `pnpm traceability` | clean |
| Emulator (Pixel_8, Expo Go, `start:mock`) | the new bundle (4315 modules) launches; `lib/api.ts` imports `expo-crypto` at start-up; no JS or native-module errors in logcat |

- Not checked on the device: a real `randomUUID()` call (no screen calls it yet). It runs with the first SOS send in P3.

### Open

- Track A is to be told: the new `mobile.sos.*` / `mobile.reports.location.*` keys and the S5 contract gaps S5-G1..G4 (plan, "API contract gaps").

### Next

- P2: `features/sos` API and settings hooks, routes, the countdown flow and screen (page 06).

## 2026-12-06 — S5 mobile P2: settings, SOS API, route, countdown flow and screen (uncommitted)

- Sync: `HEAD` = `origin/main` (`2cccc7f`), clean tree. The 5 commits after `b22c645` are this track's own S5 P0/P1 commits (same author; `mobile.*` i18n keys, `expo-crypto` lockfile row, plan), so `/sync-track-a` was not run.
- Scope: plan tasks T3, T4, T5 only. No P3 work (sent screen, error panels, retry) and no P4 work (home banner, tracking line). Q1–Q7 and the plan are unchanged.

### Done

- **Settings (T3, Q2):** `usePublicSettings` (TanStack Query `['public-settings']`, `GET /settings/public`) and `useSosTimeout`. `resolveSosTimeout` keeps only an integer from 3 to 30; anything else (missing, null, 0 from Prism, out of range, string, fraction, NaN) gives 5 s. The countdown never waits for the request: its length is fixed when the screen opens, so a later answer never changes a running countdown.
- **SOS API (T3):** `sosApi.create(body, key)` → `POST /me/reports/sos` through `api.withIdempotencyKey({}, key)`. The body is rebuilt as `{ location }` only, so `is_anonymous` (or a type) can never be sent, even if a caller passes it. 200 and 201 both resolve with the report; errors reject with the client's `ApiError`. `src/lib/api.ts` now exports `newIdempotencyKey` (expo-crypto), which the client and the SOS flow share; one key per attempt, created when the screen opens.
- **Route (T3):** `app/sos/index.tsx` (thin), registered in `AuthGate` inside the signed-in guard (fade animation). Not reachable from the UI until the home banner (P4).
- **Countdown and lifecycle (T4, decision 5):** `countdown.ts` (pure): deadline = start + length; states counting → expired → fired, or cancelled; `fire()` is true exactly once. `useSosFlow` refreshes the digit at each whole second from the wall clock and re-checks the deadline on `AppState` `active`. If zero passes in the background (timers suspended or not), the SOS is sent when the app is active again, once. Cancel button, Android Back and leaving the screen (gesture, sign-out) cancel before the send starts; Back is swallowed while the request is in flight. A failed send is never retried or queued by itself.
- **Location (T4, decision 2, Q7):** `useSosLocation` reads the existing permission only (no prompt, no settings dialog: `silent: true`), then runs the live fix and `getLastKnownPosition()` beside the countdown. At send time: live fix, else a cached fix strictly younger than 2 minutes at that moment (`isFreshFix`), else `location: null`. `services/location.ts` gains `getLastKnownPosition`, `isFreshFix`, `LAST_KNOWN_MAX_AGE_MS` (malformed fixes and timestamps 2 min or more in the future are rejected).
- **Screen (T5, page 06):** `SosCountdownScreen` with `CountdownRing` (SVG; white arc for the time left over `sos-ring-track`, `display-sos` digit with Latin tabular digits, plural "seconds", arc mirrored in RTL), `LocationPanel`, `SosNote`, the white 64 px "Cancel request" and its footnote, light status bar, `sos-*` tokens only. Accessibility: the timer is a polite live region labelled "N seconds"; the start is announced. Reduced motion (`useReducedMotion`, `AccessibilityInfo`): the arc steps once per second; otherwise it animates linearly through each second. Before the setting is known it does not animate.

### No design, needs review

- Location panel states other than "Location found": **locating** (spinner + text), **access off** and **unavailable** (alert icon, title, "will be sent without a location", no check mark).
- The **sending** state: full ring without the digit, heading "Sending your emergency request…", a disabled white button with a spinner (no text, so the heading is not repeated) in place of "Cancel request"; the footnote is hidden.

### Differences from page 06

- No place name ("Mazzeh, Damascus"): coordinates only, four decimals, LRM (S3 D3, no reverse geocoding).
- The arc starts at 12 o'clock and shrinks anticlockwise (LTR; mirrored in RTL); the mockup's arc is drawn rotated.
- Sizes come from the tokens and the 1x export by eye (ring 216 px, stroke 8, panel radius 12); not compared on a device.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/sos-countdown.test.ts test/sos-location.test.ts test/sos-api.test.ts test/sos-countdown-screen.test.tsx --forceExit` (in `apps/mobile-citizen`) before any code | 4 of 4 suites failed: missing `features/sos/countdown` and `sos.api` modules, `isFreshFix` / `getLastKnownPosition` not functions |
| Citizen Jest | `npx jest --forceExit` (in `apps/mobile-citizen`) | 24 suites passed, 2 skipped; 225 passed, 12 skipped (78 new) |
| tsc | `pnpm --filter mobile-citizen typecheck` | clean |
| ESLint | `npx eslint apps/mobile-citizen` | clean (exit 0) |
| Prettier | `npx prettier --check apps/mobile-citizen docs/progress-mobile.md` | clean (2 new test files were formatted with `--write` first) |
| Traceability | `pnpm traceability` | exit 0; FR-006 lists the 4 new test files |

- Not run in P2: the Prism smoke for `getPublicSettings` and the emulator pass listed in the plan (countdown, cancel, Back, background and return, location off; ar/en, Light/Dark). The running screen has not been compared with page 06 on a device.
- Test note: RNTL 14 `render` / `unmount` are async and must be awaited for timer-driven updates to render.

### Known limits (P2)

- After the send, the screen stays on the "sending" view (spinner only while the request is in flight) until P3 adds the sent screen and the error panels.
- Settings are prefetched only by the SOS screen itself until the home banner (P4) prefetches them, so the first SOS of a session uses 5 s unless the settings were cached earlier.
- Accessibility focus is not moved to "Cancel request" (plan §F); the start announcement names the button instead.
- If the OS kills the app in the background during the countdown, nothing is sent (plan Risks, decision 5).

### Files

- Created: `apps/mobile-citizen/app/sos/index.tsx`; `src/features/sos/countdown.ts`, `api/sos.api.ts`, `hooks/{usePublicSettings,useSosTimeout,useSosLocation,useSosFlow,useReducedMotion}.ts`, `components/{CountdownRing,LocationPanel,SosNote}.tsx`, `screens/SosCountdownScreen.tsx`; `test/{sos-countdown,sos-location,sos-api}.test.ts`, `test/sos-countdown-screen.test.tsx`.
- Modified: `apps/mobile-citizen/src/features/sos/index.ts`, `src/features/auth/components/AuthGate.tsx`, `src/lib/api.ts`, `src/services/location.ts`, `test/setup.ts` (`getLastKnownPositionAsync` mock); `docs/progress-mobile.md` (this entry).
- Deleted: none. No change to `packages/*`, i18n, the contract or other tracks.

### Next

- Owner: review P2; proposed commit `feat(mobile-citizen): SOS countdown [FR-006]` (plus this entry).
- P3 (T6): sent screen, error panels, retry with the same key.

## 2026-12-06 — Arabic plural forms on the device (Hermes has no Intl.PluralRules) (uncommitted)

- Found during the owner's manual P2 test in Expo Go (Pixel_8, Prism): the SOS countdown showed "4 ثانية" instead of "4 ثوانٍ". A temporary probe on the device (removed) logged `Intl` = object, `Intl.PluralRules` = undefined. i18next then uses its built-in one/other rule, so Arabic loses "two" and "few" (and "zero") in every plural key: `mobile:sos.countdown.seconds`, `sos.home.body`, `sos.errors.rateLimited`, `reports.form.attachmentsCount`, `auth:lockedMinutes` (both apps). English was not affected. Jest never showed it because Node has full ICU. Hermes is also the engine of dev and release builds, so this was not limited to Expo Go.
- Owner decision: a local ar/en fallback, no new dependency.
- Fix: `packages/mobile-auth/src/plural-rules.ts`: `FallbackPluralRules` (CLDR cardinal and ordinal rules for ar and en; other languages use en) and `installPluralRules()`, which sets it on `Intl.PluralRules` only when the engine has none. Both apps call it at the start of `initI18n` (`apps/mobile-citizen/src/i18n/init.ts`, `apps/mobile-field/src/i18n/init.ts`). `mobile-auth` is used because it is the shared Track B package both apps already load; the S5 plan only mentioned it for Q1, so this is an addition outside that plan.

### Verification

| Check | Result |
|---|---|
| Tests first (red) | `plural-rules.test.ts` in mobile-auth: module missing; citizen and field wiring tests: 1 of 2 failed each (`Intl.PluralRules` undefined after init) |
| mobile-auth vitest | 55 passed, 16 skipped (11 new: ar/en cardinal 0..1200 + negatives + fractions and ordinal 0..1200 compared with Node ICU; categories; regional codes; install only when missing) |
| citizen Jest (`--forceExit`) | 227 passed, 12 skipped (2 new) |
| field Jest (`--forceExit`) | 24 passed, 4 skipped (2 new) |
| i18n tests | 8/8 |
| `tsc` (mobile-auth, citizen, field), ESLint and Prettier (`packages/mobile-auth`, both apps), `pnpm traceability` | clean |
| Emulator (Expo Go, Prism) after a cold restart | countdown shows "5 ثوانٍ", "2 ثانيتان" |

### Files

- Created: `packages/mobile-auth/src/plural-rules.ts`, `packages/mobile-auth/test/plural-rules.test.ts`, `apps/mobile-citizen/test/plural-rules.test.ts`, `apps/mobile-field/test/plural-rules.test.ts`.
- Modified: `packages/mobile-auth/src/index.ts`, `apps/mobile-citizen/src/i18n/init.ts`, `apps/mobile-field/src/i18n/init.ts`, `docs/progress-mobile.md` (this entry).
- Proposed commit (separate from P2): `fix(mobile-auth): Arabic plural forms on Hermes [NFR-022]`.

## 2026-12-06 — S5 mobile P3 (T6): send result, sent screen, error states (uncommitted)

- Sync: `git fetch` brought nothing; `main` = `origin/main` (`a5e8ba0`), clean tree. The commits after `b22c645` are this track's own S5 commits (the session-start hook counted their `mobile.*` i18n keys, `expo-crypto` lockfile row and VERSIONS row), so `/sync-track-a` was not run.
- Scope: plan task T6 only. No P4 work (home banner, tracking location line, list rows). Q1–Q7 and the plan are unchanged. No change to `packages/*`, i18n (every string already existed from P1), the contract or dependencies.

### Done

- **Result handling (`features/sos/errors.ts`, `classifySosError`):**
  - offline: status 0 `network_error`. api-client gives a timeout the same status and code, so a timeout also reads "No connection" and offers "Try again" (plan §D: status 0 = no connection or timeout);
  - failed: 5xx, or an unexpected client-side error. Offers "Try again";
  - rateLimited: 429. The wait comes only from `Retry-After` (NFR-011); without it (or with 0, as Prism sends), the general `errors:rate_limited` message and no wait;
  - final: 401, 403, 422 (incl. `anonymous_sos_not_allowed`) and any other code. The localized `errors:<code>` message (`errors:unknown_error` for unknown codes), no "Try again". The server's text is never shown.
- **Flow (`useSosFlow`):** `retry()` resends at once with the attempt's `Idempotency-Key` and the body of the first send (the location read then), without a countdown (Q6). It does nothing before a failure, after a final error, before the 429 wait passes, or while a request is in flight. Two guards: the state ref moves to `sending` synchronously, and an in-flight flag. A failure is never resent by itself and nothing is queued or persisted. A late answer after leaving the screen is ignored.
- **Countdown screen after the send:**
  - 201 or 200 (replay): the returned `CitizenReport` is written to the query cache (`['my-reports','detail',id]`), the lists and the home active report are invalidated (not the detail just written), and `router.replace('/sos/sent/[id]')`. Nothing goes to AsyncStorage or Zustand.
  - Failure: the error panel replaces the ring, followed by the location panel (what a retry sends) and the note. Then "Try again" when it applies (disabled with the remaining seconds during a 429 wait; the wait follows the wall clock, also across background) and "Back to home" (`router.dismissTo('/')`). Android Back on an error goes home; while a request is in flight it does nothing.
  - Accessibility: the panel is an assertive live region with role alert; the message is announced once when the error appears.
- **Sent screen (`SosSentScreen`, route `app/sos/sent/[id].tsx`, registered in `AuthGate`):** design 07. "SOS request" header whose back arrow goes home (`dismissTo('/')`, accessible name "Back to home"), as does Android Back. Then the success mark (`callout-success-*`), title and body; a summary card with the stored type name, `#` + short id (LRM), the existing severity and status badges and "Today hh:mm"; a location card with "Location sent" + coordinates from the response's `location`; and "Track report status" (`router.push('/reports/[id]')`, the existing S3 tracking screen). It reads the cached report (`useMyReport(id, { staleTime })`), so it makes no request.
- Small supporting changes: `my-reports/index.ts` exports the badges, `shortId`, `useReportDates`, `myReportsKeys` and `useMyReport` (the import boundary needs the index); `useMyReport` takes an optional `staleTime`; `BackHeader` takes an optional `backLabel` and a `testID` on the arrow (start-edge check).

### Hidden on purpose

- The map on the sent screen (S3 D3) and the chat button (S9). Tests check that the only buttons are back and track.

### No design, needs review

- The four error states on the red screen (offline, 429 with and without a wait, server error / timeout, final 401/422/other): the `sos-panel` callout with an alert icon and text, a white "Try again" (64 px) and an outlined "Back to home" (52 px).
- The sent screen's location card without a location: alert icon, "Sent without a location", "Your location could not be determined".

### Differences from page 07

- No map and no chat button (above). No place name ("Mazzeh, Damascus"): coordinates only, four decimals, LRM (S3 D3).
- No separate "home" button: the header arrow is the way home, as in the design (plan: "back → home"); its accessible name says "Back to home".
- Sizes are taken from the tokens and the 1x export by eye (88 px success mark, `headline` title, `rounded-lg` cards). Not compared on a device, in dark mode, or in both directions on screen.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/sos-errors.test.ts test/sos-send-result.test.tsx test/sos-sent-screen.test.tsx --forceExit` (in `apps/mobile-citizen`), before any code | 3 of 3 suites failed, 32 of 33 tests: `features/sos/errors` missing, `SosSentScreen` undefined, no navigation or error panel. The one pass (a late success navigates nowhere) held trivially before navigation existed |
| Green | same command | 3 suites, 51 tests pass (`sos-errors` 15, `sos-send-result` 23, `sos-sent-screen` 13); all 8 SOS suites (`test/sos-`) pass |
| Mutation | the in-flight guard and the synchronous state-ref update both removed | the same-frame retry test fails; with either one alone it passes (two guards) |
| Citizen Jest | `npx jest --forceExit` (in `apps/mobile-citizen`) | 28 suites passed, 2 skipped; 278 passed, 12 skipped (the opt-in Prism and real-API suites); 51 new |
| tsc | `pnpm --filter mobile-citizen typecheck` | clean, after the typed routes were regenerated (a short `expo start` on port 8099) so `/sos/sent/[id]` is checked |
| ESLint | `npx eslint apps/mobile-citizen` | clean (exit 0) |
| Prettier | `npx prettier --check apps/mobile-citizen` | clean (2 new files formatted with `--write` first) |
| Traceability | `pnpm traceability` | exit 0; FR-006, NFR-011 and NFR-022 list the new files |
| Prism (curl, 127.0.0.1:4010) | `POST /me/reports/sos` with an `Idempotency-Key` | 200 by default, 201 with `Prefer: code=201`, 429 with `Retry-After: 0`; the body contains `location` |

- Not run: the emulator pass of the plan's P3 row (full send, sent screen, track button, airplane mode; ar/en, Light/Dark). No device was attached. The running screens have not been compared with page 07.
- Flaky once: in the first full Jest run `attachments.test.tsx` (S3, FR-007, "upload progress … cannot be pressed twice") failed after its suite took 205 s. It passed alone (7/7) and in the next full run. No file of that feature was touched.

### Open

- The timeout message reads "No connection" because api-client normalizes a timeout and an offline error to the same `network_error`. Telling them apart needs a Track A change to api-client; not requested.
- 401: the error panel shows the localized session message; if the refresh failed, the existing S1 behaviour ends the session and `AuthGate` shows login.

### Files

- Created: `apps/mobile-citizen/app/sos/sent/[id].tsx`; `src/features/sos/errors.ts`, `hooks/useRetryWait.ts`, `components/SosErrorPanel.tsx`, `screens/SosSentScreen.tsx`; `test/sos-errors.test.ts`, `test/sos-send-result.test.tsx`, `test/sos-sent-screen.test.tsx`.
- Modified: `src/features/sos/hooks/useSosFlow.ts`, `src/features/sos/screens/SosCountdownScreen.tsx`, `src/features/sos/index.ts`, `src/features/auth/components/AuthGate.tsx`, `src/features/my-reports/index.ts`, `src/features/my-reports/hooks/useMyReports.ts`, `src/components/BackHeader.tsx`; `docs/progress-mobile.md` (this entry).
- Proposed commit (on approval): `feat(mobile-citizen): SOS send and sent screen [FR-006,NFR-011]`.

## 2026-12-06 — S5 mobile P4 (T7): SOS home entry and SOS report display (uncommitted)

- Sync: `git fetch` brought nothing; `main` = `origin/main` (`d7ac5f3`), clean tree. The two commits after `b22c645` that the session-start hook counted (`2cccc7f` i18n, `b1b8b61` lockfile) are this track's own S5 commits, so `/sync-track-a` was not run.
- CI for `d7ac5f3`: not checked. The `gh` CLI is not installed on this machine and no CI integration is connected.
- Scope: plan task T7 only. No P5 work. Q1–Q7 and the plan are unchanged. No change to `packages/*`, i18n (every string already existed from P1), the contract or dependencies.

### Done

- **Home banner (`features/sos/components/SosBanner.tsx`, design 01):** "Emergency now" at the top of home, before the security card. `sos-surface` card (`rounded-2xl`), title and body on the start side, the white SOS circle (`sos-button-bg`, `sos-label` "SOS" in `sos-button-fg`) inside an 8 px `sos-button-ring` halo, 112 px in all (measured on page 01 at 1x). The whole card is one button: accessible name = title, hint = body + `mobile:sos.home.hint`. It pushes `/sos`; a second tap within 1 s does nothing (plan §B). It starts no countdown, reads no location and sends nothing.
- **Countdown length in the copy:** `useSosTimeout()` → `usePublicSettings()` (the existing `['public-settings']` query, 5 min `staleTime`). Mounting home is the prefetch the SOS screen reads, with no second fetch mechanism. Q2: a valid integer 3–30, otherwise 5 s (missing, null, 0 from Prism, out of range, fraction, string, pending, failed), the same `resolveSosTimeout` as P2. The banner never waits: it shows 5 s and the button works while the request is pending or after it failed. Q3: the copy is "with your location when it is available" / «مع موقعك إن توفّر» (P1 strings, Arabic plural forms by count).
- **Security report card (decision 6):** full width (`w-full`, in the home column, not in a row) while the area alerts card stays hidden until S10. The AI assistant card, area alerts card and bell stay hidden (S3 D2).
- **My reports (design 04, Q4):** an SOS row already showed type, category, status badge and "date · SOS" (S3). It shows no location line: `CitizenReportSummary` has no coordinates (S5-G3) and nothing is inferred. A blank `location_text` (spaces) no longer draws an empty pin row.
- **Active report card (Q4):** the title is the type name, plus " · address" only for a real, non-blank `location_text`. For an SOS there is no separator, no "Location attached / No location" and no coordinates. The card reads only summary fields: a `location` outside the summary contract is ignored (tested).
- **Tracking (design 05, decision 7):** for `source === 'sos'` the summary card shows `LocationStatusLine` (`my-reports/components`): "Location attached" / «تم إرفاق الموقع» + coordinates (4 decimals, LRM) when `CitizenReport.location` is set, otherwise "No location" / «بدون موقع» (null or a missing key). It reads only `location`: an address or a description never decides it, and a missing address is not read as a missing location. The address line (when present) and the description stay as separate rows. A missing or blank address or description is left out (`presentText`), never shown as an empty row, "null" or "undefined". Manual and AI reports keep the S3 summary (address line, no status line).

### No design, needs review

- The tracking location status line (icon + text + coordinates on one row).

### Differences from the design pages

- Page 01: no bell, AI assistant or area alerts card (S6, S8, S10), so the security card is full width (decision 6) instead of half of a two-card row. The banner copy says "when it is available" (Q3) instead of "your current location".
- Page 04: the "General SOS" row shows "Baramkeh, Damascus" in the mockup; a real SOS has no `location_text`, so no line (Q4).
- Page 05: an SOS shows the location status line in place of the address (decision 7); the chat button stays hidden (S9).
- Not compared on a device: no emulator pass in this phase (below), so sizes, RTL/LTR and Light/Dark were checked only through tests and the tokens.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/sos-home.test.tsx test/sos-report-display.test.tsx --forceExit` (in `apps/mobile-citizen`), before any code | 2 of 2 suites failed, 37 of 44 tests (no banner, no `report-summary` / location line, blank text drawn). The 7 that passed are characterization tests of S3 behaviour already right for an SOS (row fields, no location line on the row and the active card) |
| Green | same command + `test/home.test.tsx test/my-reports.test.tsx` | 4 suites, 65 tests pass |
| Mutation | the double-tap lock removed; tracking made to infer a location from the address | the "second tap" and "never inferred" tests fail; restored |
| Citizen Jest | `npx jest --forceExit` (in `apps/mobile-citizen`) | 30 suites passed, 2 skipped; 322 passed, 12 skipped (opt-in Prism and real-API suites); 44 new; all P2/P3 SOS suites green |
| tsc | `pnpm --filter mobile-citizen typecheck` | clean |
| ESLint | `npx eslint apps/mobile-citizen` | clean (exit 0) after two unused destructured names in a new test were fixed |
| Prettier | `npx prettier --check apps/mobile-citizen docs/progress-mobile.md` | clean (4 new files formatted with `--write` first) |
| Traceability | `pnpm traceability` | exit 0; FR-006, FR-008, FR-010, FR-036 and NFR-022 list the new files |
| Prism (curl, 127.0.0.1:4010) | `GET /me/reports`, `GET /me/reports/{id}`, `GET /settings/public` | 200 in the contract shape (`source: "sos"`, `location` on the detail only); settings `0` (the banner then shows 5 s) |

- Changed S3 test: `home.test.tsx` asserted that home had no "SOS" (right before S5). It now asserts the home buttons are exactly SOS, security and manual.
- Not run: the emulator pass of the plan's P4 row (home in ar/en, Light/Dark; an SOS report in the list and tracking). No device was attached.

### Open

- S5-G3 (Track A, contract): a `location` or `has_location` on `CitizenReportSummary` would let the list and the active card show the same line; `LocationStatusLine` takes a location and can be reused there.
- Prism returns placeholder `location_text: "string"` for SOS reports, so on the mock an SOS shows an address row as well as the status line. The real server stores none for an SOS.

### Files

- Created: `apps/mobile-citizen/src/features/sos/components/SosBanner.tsx`, `src/features/my-reports/components/LocationStatusLine.tsx`; `test/sos-home.test.tsx`, `test/sos-report-display.test.tsx`.
- Modified: `apps/mobile-citizen/src/components/HomeScreen.tsx`, `src/features/sos/index.ts`, `src/features/my-reports/format.ts` (`presentText`, `formatPoint`), `components/ReportCard.tsx`, `components/ActiveReportCard.tsx`, `screens/ReportDetailScreen.tsx`; `test/home.test.tsx`; `docs/progress-mobile.md` (this entry).
- Proposed commit (on approval): `feat(mobile-citizen): SOS home entry and SOS report display [FR-006,FR-010]`.

## 2026-12-06 — S5 mobile P5 (T8): final checks, emulator pass, closure review (uncommitted)

- Sync: `git fetch` brought nothing; `main` = `origin/main` (`04f500b`), clean tree at the start. The two commits the session-start hook counted (`2cccc7f` i18n, `b1b8b61` lockfile) are this track's own S5 commits; every commit after `b22c645` is by the Track B developer, so `/sync-track-a` was not run.
- Scope: plan task T8 only. Q1–Q7, the plan and the contract are unchanged. Two defects found on the emulator were fixed test-first (below); nothing else was changed.

### Test setup (nothing in the repo)

- The owner's Prism (4010), Metro (8081, `expo start --go`) and emulator (Pixel_8, Android 17, Expo Go) were already running; they were reused for nothing and left untouched.
- For this pass only: a second Prism (`prism mock docs/api/openapi.yaml --port 4011 --errors`), a logging proxy on 4020 (scratchpad, not in the repo) and a second Metro on 8082 started with `EXPO_PUBLIC_API_TARGET=mock EXPO_PUBLIC_MOCK_API_BASE_URL=http://10.0.2.2:4020` as process environment (no `.env` edit; Expo did not override it). All three were stopped at the end; Expo Go was pointed back at the owner's Metro.
- The proxy logged method, path, `Idempotency-Key` and the SOS body (never tokens). On request it added `Prefer: code=429|500` (Prism's contract responses), set `Retry-After: 15` on the 429, returned a synthetic 503 once, answered `GET /settings/public` with 15 for the background test, and copied the location the app sent into Prism's SOS answer (Prism always returns its example point) so the sent screen and tracking could show both location states. These are test doubles, not backend behaviour.

### Emulator results (Expo Go, Arabic unless noted)

| Scenario | Result | Evidence |
|---|---|---|
| Home banner | Pass | "طارئ الآن", "مع موقعك إن توفّر", "5 ثوانٍ" with Prism's 0 (Q2) and "15 ثانية" with 15 (FR-036); security card full width; no bell / AI / alerts card |
| Cancel button | Pass | cancelled at "4 ثوانٍ"; no `POST /me/reports/sos` in the next 10 s |
| Android Back | Pass | Back at "4 ثوانٍ" → home; no POST in 10 s |
| Background past zero | Pass | backgrounded 1 s in, no POST for 23 s in the background, exactly one POST on return, sent screen |
| Background, back before zero (15 s) | Pass | digit 6 at +9.9 s (deadline kept, no restart); one POST at +15 s |
| GPS available | Partial | one run got a fix (panel "تم تحديد موقعك 33.5138, 36.2765" + check; body `{"latitude":33.5138,"longitude":36.2764983}`). A distinct test point (`geo fix`) never reached the app: network location is off on this emulator and Google's fused provider did not turn GPS on for the Balanced request; the cached fix then aged past 2 min (Q7) and later SOS were sent with `location: null`. The sent screen with "Location sent" was not captured on the device |
| No location | Pass | device location off: panel "تعذّر تحديد موقعك. سيُرسل النداء دون موقع." within ~5 s, countdown kept running, body `{"location":null}`, sent screen "أُرسل دون موقع"; also seen with permission on and no fresh fix (dumpsys: last fix > 2 min old) |
| SOS sent | Pass | title, body, short id, badges, location card, "متابعة حالة البلاغ"; no map, no chat button |
| Tracking | Pass | "بدون موقع" with Prism's placeholder address shown as its own row (not read as a location); no `null` / `undefined` |
| My reports + active card | Pass (Prism data) | SOS row "… · SOS" with no location status line (Q4); Prism returns its static list, so the new SOS itself cannot appear |
| Offline (airplane mode) | Pass | `nc` from the device to 10.0.2.2:4020: "Network is unreachable"; localized "لا يوجد اتصال. لم يُرسل نداء الاستغاثة."; 0 requests; nothing sent in 25 s after reconnecting; "أعد المحاولة" then sent once |
| HTTP 429 | Pass | "حاول مجدداً بعد 12 ثانية" counting down; retry `enabled=false`, a tap sent nothing; after the wait the general message and retry enabled; retry sent once with the same key (`2b865049…`: 429, 200); no new countdown |
| HTTP 5xx + retry | Pass | 500 (Prism) → retry → 503 (synthetic) → retry → 200: three POSTs, same key `697ac6e4…`, same body, no new countdown, sent screen |

- Totals from the proxy log: 87 requests, 23 SOS POSTs in 20 attempts (20 distinct keys; only the 429 and 5xx retries reused a key), no body ever contained `is_anonymous`, no Prism contract violation.
- Not shown on Prism: that the server stores one report per key (D-10) and that a new SOS appears in "My reports"; both need the real backend (S5-G4).

### Fixed in P5 (test-first; found on the emulator)

1. **Status bar after the SOS screen (NFR-022, DoD "contrast OK").** The countdown's `<StatusBar style="light" />` was the only status bar in the app, so its white icons stayed after it closed: unreadable on home, the sent screen and tracking in light mode. New `src/components/ThemedStatusBar.tsx` (dark icons in light theme, light icons in dark), rendered once in `app/_layout.tsx`; the countdown still wins while open. Test `test/status-bar.test.tsx` (3). Checked on the device after a cancel and after a send.
2. **Android Back on tracking opened from the sent screen went home.** The sent screen's `hardwareBackPress` listener stayed active under the pushed tracking screen. It now uses `useFocusEffect`, so tracking keeps its own Back. Test added to `test/sos-sent-screen.test.tsx`. On the device: tracking → Back → sent screen → Back → home.

### Visual check (40 screenshots: 5 screens × ar/en × Light/Dark × reduced motion off/on)

- All combinations were captured after the fixes. Layout, mirroring and copy match pages 01, 04, 05, 06 and 07 apart from the differences already recorded (decisions 6–7, S3 D1–D3, Q3, Q4: hidden bell / AI / alerts / chat / map, full-width security card, coordinates instead of a place name, the 12 o'clock ring start).
- Prism artifacts on screen, not app defects: type name "string", severity "منخفضة / Low" and "هوية مخفية" on an SOS (Prism's generated `severity: low`, `is_anonymous: true`; S5-G2), 2019 dates.
- Reduced motion (Android animation scales 0): the arc end measured 47.5° from 12 o'clock at digit 13 of 15 (= 2 whole steps of 24°), against 29.3° with motion on (1.2 s, between steps). The flow still sent once in every reduced-motion run.
- Dev-only overlays seen in every screenshot (not part of the app UI): Expo Go's floating tools button over the header end, and the "API: Prism mock" badge over the bottom-start corner (it covers part of the countdown footnote and of the track button).
- Tracking reads "Status history" in English where page 05 says "Status timeline" (S3 string, not changed).

### Gates

| Check | Command | Result |
|---|---|---|
| Citizen Jest + Prism smoke | `PRISM_URL=http://127.0.0.1:4011 npx jest --forceExit` (in `apps/mobile-citizen`) | 32 suites passed, 1 skipped (opt-in real API); 330 passed, 8 skipped |
| mobile-auth + Prism smoke | `PRISM_URL=http://127.0.0.1:4011 pnpm --filter @istigaba/mobile-auth test` | 59 passed, 12 skipped |
| i18n | `pnpm --filter @istigaba/i18n test` | 8/8 |
| Field Jest | `npx jest --forceExit` (in `apps/mobile-field`) | 24 passed, 4 skipped |
| tsc | `pnpm --filter mobile-citizen typecheck` | clean |
| ESLint + Prettier | `pnpm lint` (whole repo) | clean (exit 0), after two new test lines were changed to a type-only import |
| Traceability | `pnpm traceability` | exit 0 |

### Gap register (Track A; none closed)

- S5-G1 (idempotency edge cases): still undocumented; no S5 section in `CONTRACT_NOTES_TRACK_B.md`. Open.
- S5-G2 (examples): `PublicSettings` has no `required` or example; Prism still answers 0 and `severity: low`, `is_anonymous: true` for an SOS. Open.
- S5-G3 (`CitizenReportSummary` location): no `location` / `has_location` in the contract. Open (Q4 handling in place).
- S5-G4 (backend): `apps/api` has no `/me/reports` or `/me/reports/sos` route. Open; the real-API smoke and the opt-in `real-api` SOS test wait for it.

### VERSIONS.md

- Consistent with the installed tree: `expo ~57.0.34`, `expo-crypto ~57.0.4`, `expo-location ~57.0.24`, Prism 5.16.0 as recorded; P5 added no dependency and changed nothing in it.

### Files

- Created: `apps/mobile-citizen/src/components/ThemedStatusBar.tsx`, `apps/mobile-citizen/test/status-bar.test.tsx`.
- Modified: `apps/mobile-citizen/app/_layout.tsx`, `apps/mobile-citizen/src/features/sos/screens/SosSentScreen.tsx`, `apps/mobile-citizen/test/sos-sent-screen.test.tsx`, `docs/progress-mobile.md` (this entry).
- Screenshots, proxy log and harness are in the session scratchpad only (not in the repo).

### S5 mobile status

- Track B code: complete for FR-006 against Prism; all gates green.
- **S5 is not closed:** S5-G1..G4 are open (Track A); the GPS-available case was only partly seen on the device; no real-backend run. Proposed commits on approval: `fix(mobile-citizen): theme status bar and sent-screen back after SOS [FR-006,NFR-022]`, then `docs: S5 mobile progress [FR-006]`.

## 2026-12-06 — S6 mobile P1: citizen notification centre (FR-011, FR-038) (uncommitted)

- Sync: `git fetch` brought nothing; `main` = `origin/main` (`7935074`), clean tree at the start. The session-start hook flagged two commits since `b22c645` (`2cccc7f` i18n, `b1b8b61` lockfile); both, like every commit after `b22c645`, are this track's own S5 commits. No Track A commit, so `/sync-track-a` was not run.
- Scope: plan `docs/plans/S6-mobile.md` §7 P1 only (decisions Q4, Q5, Q8, Q9, Q10). No bell, badge, foreground refetch (P2), field app (P3) or realtime (P4/P5). No contract, Track A file or package change.

### Built

- `features/notifications`: `api/notifications.api.ts` (`listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead`; 204 → `undefined`), `hooks/useNotifications.ts` (infinite list under `['notifications','list']`, 20 per page; optimistic mark read / mark all read with rollback, then a non-blocking invalidation of `['notifications']`; `meta.unread_count` lowered optimistically), `components/NotificationRow.tsx`, `components/NotificationIcon.tsx`, `screens/NotificationsScreen.tsx`, `textDirection.ts`.
- Route `app/notifications.tsx`, registered in `AuthGate` (signed-in only). No entry point until the P2 bell; reachable today by deep link (`exp://…/--/notifications`).
- Tap (Q5): an unread row is marked read (fire and forget); a row with `report_id` opens `/reports/[id]` at once; a row without one stays on the list and shows an in-app info callout (`FormMessage`, not a native `Alert`). A failed mark read restores the dot and never blocks opening; a 404 refetches the list.
- Mark all read: disabled while nothing is unread (`meta.unread_count`, or the loaded rows when the count is missing) and while pending; on failure the dots come back and a localized error shows.
- Text (Q8): `title` and `body` are rendered exactly as returned (no trim, no translation); `writingDirection` from the first strong character, laid out from the UI start edge (`text-start`). A null or blank body draws no line.
- Unread (Q10): dot (`--link`) + `surface-raised` background + "unread" in the row's accessible name; read rows on `--background`. Each row is one button (title, body, time, unread).
- Icons by type (design 08, plan §5.1): `status_update` clock, `assignment` document, `closure` check-circle (muted tile), `geographic_alert` triangle (danger tint). Decorative (hidden from screen readers).
- Times: "Today 22:47" / "12 Nov 14:20" (Latin digits) through a new `dayTime` in `my-reports` `useReportDates` (exported through the my-reports index, which the row imports).
- `BackHeader` gained an optional `action` slot (used for "Mark all read"); existing callers unchanged.
- `packages/ui` `icons.ts`: `Bell` (empty state), `CircleCheck`, `Clock`. `packages/i18n`: new `mobile.notifications.*` keys in ar and en (append only): `title`, `markAllRead`, `markAllFailed`, `unread`, `emptyTitle`, `emptyBody`, `loadError`, `loadingMore`, `noReport`. The bell label, plural count and "9+" keys are left for P2.

### No design, needs review

- Empty state (bell tile + title + body), first load ("Loading…"), load error with retry, next-page text, the gentle notice and the mark-all-read failure callout (both at the top of the list), the disabled "Mark all read" colour (`text-disabled`).

### Differences from page 08

- Mockup rows come from later slices or real data; Prism returns one read `status_update` row with placeholder text ("string", 2019 date), so unread rows, the dot and the `surface-raised` background were only checked in tests, not on the device.
- Notification text is shown as stored by the server (§5.5, N-G1).

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/notifications.test.tsx --forceExit` (in `apps/mobile-citizen`), before any code | suite failed: `Cannot find module '../src/features/notifications/api/notifications.api'` |
| Green | same command | 18/18 |
| Mutation | rollback removed from `onError`; `writingDirection` removed from the title | after hanging the post-failure refetch in the two failure tests, both rollback tests fail; the direction test fails. Restored. The stricter test also exposed a real defect: `onSettled` returned the invalidation promise, so a slow refetch kept the mutation pending (error not shown, "Mark all read" disabled). Fixed: the invalidation is no longer awaited |
| Citizen Jest + Prism smoke | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-citizen`) | 34 suites passed, 1 skipped; 351 passed, 8 skipped (opt-in real API); 21 new (18 + 3 Prism) |
| Re-run after formatting | `PRISM_URL=… npx jest test/notifications.test.tsx test/notifications.prism.test.ts test/my-reports.test.tsx test/sos-sent-screen.test.tsx --forceExit` | 4 suites, 52 passed |
| Prism smoke | `test/notifications.prism.test.ts` against the owner's Prism (4010) | 3/3: list (with `meta.unread_count`), mark read 204, mark all read 204 |
| Field Jest | `npx jest --forceExit` (in `apps/mobile-field`) | 24 passed, 4 skipped (unchanged; `packages/ui` icons added) |
| i18n | `pnpm --filter @istigaba/i18n test` | 8/8 (parity) |
| mobile-auth | `pnpm --filter @istigaba/mobile-auth test` | 55 passed, 16 skipped |
| tsc | `pnpm --filter mobile-citizen typecheck`; `@istigaba/ui`, `@istigaba/i18n`, `mobile-field` typecheck | clean (one `InfiniteData` page-param type error fixed first) |
| ESLint | `npx eslint <touched paths>`; `pnpm lint` (whole repo) | clean, after a regex with raw non-ASCII characters (`no-irregular-whitespace`) was rewritten with `\u` escapes |
| Prettier | `npx prettier --check <touched paths>`; part of `pnpm lint` | clean (3 files formatted with `--write` first) |
| Traceability | `pnpm traceability` | exit 0; FR-011 and FR-038 list `notifications.test.tsx` and `notifications.prism.test.ts`; NFR-022 lists `notifications.test.tsx` |

- Emulator (owner's Expo Go + Metro 8081 + Prism, reused; nothing restarted): opened by deep link. Arabic / Light: RTL header (back arrow on the right, title at the start, "تعليم الكل كمقروء" on the end side, disabled because Prism sends no unread row), round clock tile, read row on the page background, time "24 آب 2019 14:15". Android Back returned to home. Dark and English **not verified on the device**: the app's saved theme is not "system" (the system night mode did not change it) and switching theme or language in the app would have changed the owner's saved preferences.
- Jest prints "a worker process has failed to exit gracefully" on the full citizen run (with `--forceExit`), as in earlier phases.

### Open

- N-G1 (text language), N-G2 (`unread_count` optional), N-G3 (mark read semantics), N-G5 (backend): unchanged, Track A. Real-API run waits for the S6 backend.
- Screen focus refetch: the screen fetches on every open (stack push); refetch on app foreground is P2 (`focusManager` + `AppState`).

### Files

- Created: `apps/mobile-citizen/app/notifications.tsx`; `apps/mobile-citizen/src/features/notifications/{api/notifications.api.ts,hooks/useNotifications.ts,components/NotificationRow.tsx,components/NotificationIcon.tsx,screens/NotificationsScreen.tsx,textDirection.ts}`; `apps/mobile-citizen/test/notifications.test.tsx`, `apps/mobile-citizen/test/notifications.prism.test.ts`.
- Modified: `apps/mobile-citizen/src/features/notifications/index.ts`, `src/features/auth/components/AuthGate.tsx`, `src/components/BackHeader.tsx`, `src/features/my-reports/hooks/useReportDates.ts`; `packages/ui/src/icons.ts`; `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval): `feat(i18n): mobile notification strings [FR-011,NFR-022]`, `feat(mobile-citizen): notification centre [FR-011,FR-038]`. The `packages/i18n` and `packages/ui` changes are announced to Track A with N-G1..G7.

## 2026-12-06 — S6 mobile P2: citizen bell, badge and foreground refetch (FR-011, FR-010) (uncommitted)

- Sync: `git fetch` brought nothing; `main` = `origin/main` (`9d33d6a`), clean tree at the start. Every commit after `b22c645` is by the Track B developer (S5, S6 P1 `2f17135`, `eb04f8d`, `d5243f8`, the docs fix `9d33d6a`). No Track A commit, so `/sync-track-a` was not run.
- P1 state: committed (`2f17135` i18n, `eb04f8d` icons, `d5243f8` notification centre). P2 reuses its API module, `notificationsKeys` and the optimistic marks; P1 behaviour is unchanged.
- Scope: plan `docs/plans/S6-mobile.md` §7 P2 only (owner Q4, Q9, Q10). No field app (P3), no realtime or package install (P4/P5). No contract, Track A file or `packages/ui` change.

### Built

- `features/notifications/hooks/useUnreadCount.ts`: `GET /me/notifications?per_page=1` under `['notifications','unread']`, value = `meta.unread_count`. `undefined` while loading, after a failed request (also a failed refresh: no stale number) and when the field is missing (N-G2); the app never derives a count from rows here.
- `features/notifications/components/NotificationBell.tsx` (exported through the feature index): 44 px bordered card button with the Lucide bell at the end of the home header (design 01; RTL puts it on the left). Red badge (`bg-destructive`, `micro` text in `destructive-foreground`) only when the count is above 0; "9+" above 9 (Q10). Accessible name "Notifications, N unread" with Arabic plural forms; the plain title when there is no count. The badge is hidden from screen readers (the count is in the name). Tap → `/notifications`.
- `HomeScreen`: the bell in the header row (Q9: home header only; the tab bar keeps Home, My reports, Account). AI assistant (S8) and area alerts (S10) stay hidden.
- Badge after mark read / mark all read: the P1 mutations already invalidate everything under `['notifications']`, which now includes the unread key; no change to the mutations was needed (proved by a test).
- `src/lib/foregroundRefetch.ts` + `AppProviders`: TanStack Query's `focusManager` follows `AppState`; every mounted query refetches when the app becomes active again (subject to `staleTime`), nothing while in the background. No polling, no connection indicator (Q4). Rendered as the first child of `QueryClientProvider`, so its listener is registered before any child's; on unmount it removes the listener and resets the focus state.
- `packages/i18n` (append only, `mobile.notifications.*`, ar + en): `bell_zero|one|two|few|many|other`, `badgeMax` ("9+").

### No design, needs review

- The bell's accessible name when the count is unknown (plain "Notifications"). Dark mode of the bell and badge (tokens only, no dark page).

### Differences from page 01

- The AI assistant and area alerts cards and the bottom "Alerts" tab stay hidden (later slices; S5 owner decision 6 keeps the security card full width).
- Prism answers `unread_count: 0`, so the badge itself was checked in tests only, not on the device.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/notification-bell.test.tsx --forceExit` (in `apps/mobile-citizen`), before any code | 8/8 failed (`NotificationBell` not exported) |
| Green | same command | 9/9 (one test added after green for a failed refresh) |
| Mutation | `<RefetchOnForeground />` removed from `AppProviders`; `isError` branch removed from `useUnreadCount` | both FR-010 tests fail; the failed-refresh test fails. Restored |
| Test fixes before green | — | the badge is hidden from screen readers, so its queries use `includeHiddenElements` (without it the "no badge" checks would pass vacuously); `fs` is loaded through a typed `jest.requireActual` (no Node types in the app tsconfig); an `import()` type replaced (ESLint) |
| Updated existing tests | `test/home.test.tsx`, `test/sos-home.test.tsx` | three assertions encoded "no bell yet"; they now expect the bell first in the header and still assert that the AI assistant and area alerts are absent |
| Citizen Jest + Prism smoke | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-citizen`) | 35 suites passed, 1 skipped; 361 passed, 8 skipped (opt-in real API); 10 new (9 + 1 Prism) |
| Prism smoke | `test/notifications.prism.test.ts` against the owner's Prism (4010) | 4/4, incl. the new `listMyNotifications?per_page=1` with `meta.unread_count` |
| Field Jest | `npx jest --forceExit` (in `apps/mobile-field`) | 24 passed, 4 skipped (unchanged) |
| mobile-auth | `pnpm --filter @istigaba/mobile-auth test` | 55 passed, 16 skipped (unchanged) |
| i18n | `pnpm --filter @istigaba/i18n test` | 8/8 (parity) |
| tsc | `npx tsc --noEmit -p tsconfig.json` in `apps/mobile-citizen` and `apps/mobile-field`; `pnpm --filter @istigaba/i18n typecheck` | clean |
| ESLint + Prettier | `npx eslint` / `npx prettier --check` on the touched paths; `pnpm lint` (whole repo) | clean (exit 0) |
| Traceability | `pnpm traceability` | exit 0; FR-010, FR-011 and NFR-022 list `notification-bell.test.tsx` |

- Emulator (owner's Expo Go + Metro 8081 + Prism 4010, reused; the JS bundle was reloaded from the dev menu because fast refresh had not picked up the change): Arabic / Light: the bell sits at the top left (header end in RTL) as in `01-home.ar`, no badge (Prism count 0); tapping it opens the notifications screen; Back returns home. English, Dark and the background → foreground refetch were **not verified on the device** (theme/language would change the owner's saved preferences; refetch traffic needs a request log). They are covered in Jest.
- Jest prints "a worker process has failed to exit gracefully" on the full citizen run (with `--forceExit`), as in earlier phases.

### Open

- N-G2 (`unread_count` optional): with the field missing the bell shows no badge. N-G1, N-G3, N-G5: unchanged, Track A. Real-API run waits for the S6 backend.

### Files

- Created: `apps/mobile-citizen/src/features/notifications/{hooks/useUnreadCount.ts,components/NotificationBell.tsx}`, `apps/mobile-citizen/src/lib/foregroundRefetch.ts`, `apps/mobile-citizen/test/notification-bell.test.tsx`.
- Modified: `apps/mobile-citizen/src/features/notifications/index.ts`, `src/components/HomeScreen.tsx`, `src/components/AppProviders.tsx`; `apps/mobile-citizen/test/{home.test.tsx,sos-home.test.tsx,notifications.prism.test.ts}`; `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval): `feat(i18n): mobile notification bell strings [FR-011,NFR-022]`, `feat(mobile-citizen): notification bell and foreground refresh [FR-011,FR-010]`. The `packages/i18n` change is announced to Track A.

## 2026-12-07 — S6 mobile P3: field notification centre (FR-011, NFR-013) (uncommitted)

- Sync: `git fetch` showed `main` one commit behind `origin/main`: `fd3c083` (Track A, docs only: `docs/engineering/TRACK_SYNC.md`, `docs/plans/track-sync.md`). Fast-forwarded with `git pull --rebase origin main`, then ran `/sync-track-a`: baseline `9d33d6a` → `fd3c083`; areas `engineering-docs`, `plans` (Track A docs) and `i18n` (this track's own `71ab31a`). No contract, api-types, api-client or config change, no Track B edit needed. All Track B checks green, baseline marked at `fd3c083`.
- P1/P2 state: committed (`2f17135`, `eb04f8d`, `d5243f8`; `71ab31a`, `e937432`). P3 reuses the same contract operations and the P1 pattern (optimistic marks, row anatomy, bidi rule); apps never import each other, so the field app has its own copies.
- Scope: plan `docs/plans/S6-mobile.md` §7 P3 only (owner Q1, Q4, Q5, Q7, Q8, Q10). No realtime, no package install (P4/P5), no Missions/Unit tabs (S7). No contract, Track A file or `packages/ui` change.

### Built

- `features/notifications`: `api/notifications.api.ts` (`listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead`; 204 → `undefined`), `hooks/useNotifications.ts` (infinite list under `['notifications','list']`, 20 per page; optimistic mark read / mark all read with rollback, then a non-blocking invalidation of `['notifications']`), `hooks/useDayTime.ts`, `components/NotificationRow.tsx`, `components/NotificationIcon.tsx`, `screens/NotificationsScreen.tsx`, `textDirection.ts`.
- Route `app/(tabs)/notifications.tsx` (inside `(tabs)`, already guarded by `AuthGate`). Tab bar (Q1): Home (placeholder), Notifications (Lucide `Bell`), Account.
- Navy app bar (design 10): `AppBar` gained an optional `action` slot on the end side; "Mark all read" is underlined `field-header-foreground` text, disabled (muted, no underline, `accessibilityState.disabled`) while nothing is unread or a request is pending. Account screen unchanged.
- Tap (Q5): an unread row is marked read (fire and forget); nothing opens before S7 (missions, N-G4), so every tap shows the in-app info notice `notOpenable` (`FormMessage`, not a native `Alert`). A failed mark read restores the dot; a 404 refetches the list.
- Refetch (Q4): when the tab is focused again (`useFocusEffect`, the first focus is the initial load) and when the app returns to the foreground (`src/lib/foregroundRefetch.ts` + `AppProviders`: TanStack `focusManager` follows `AppState`; nothing in the background). Pull-to-refresh. No polling, no connection indicator.
- Text (Q8): `title`/`body` exactly as returned, `writingDirection` from the first strong character, laid out from the start edge. Unread (Q10): dot (`--link`) + `surface-raised` row + "unread" in the row's accessible name.
- Privacy (H1, NFR-013): the row reads only `type`, `title`, `body`, `created_at`, `is_read`; extra payload fields are never drawn or announced (tested with identity-like fields).
- Icons (plan §5.2, N-G4): document for every `assignment` (a cancellation cannot be told apart from `type`), triangle in the danger tint for `geographic_alert`; `status_update`/`closure` keep the citizen look.
- `src/lib/dates.ts`: field date helpers (Latin digits, "Today 22:52" / "12 Nov 14:20").
- `packages/i18n` (append only, ar + en): `mobile.tabs.notifications`; `mobile.notifications.fieldEmptyBody`, `notOpenable`, `today`.

### No design, needs review

- Empty state (bell tile + `emptyTitle` + `fieldEmptyBody`), first load, load error with retry, next-page text, the `notOpenable` notice and the mark-all-read failure callout (top of the list), the disabled "Mark all read" look, the app bar while the list is empty (title + disabled action). Dark mode from tokens only.

### Differences from page 10

- Tab bar: Home, Notifications, Account instead of Missions, Unit, Notifications, Account (Q1; S7 replaces Home).
- "Assignment cancelled" uses the document icon, not the mockup's X (N-G4). Mockup rows (missions, area alert) come from S7/S10; Prism returns one read `status_update` row with placeholder text.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/notifications.test.tsx --forceExit` (in `apps/mobile-field`), before any code | suite failed: `Cannot find module '../app/(tabs)/notifications'` |
| Green | same command | 20/20 (the tab test first failed because the layout rendered twice; the test helper now lists each tab once) |
| Mutation | tab-focus refetch removed; `<RefetchOnForeground />` removed; rollback removed; the notice removed | 1, 2, 2 and 2 tests fail respectively. Restored (byte-compared with backups) |
| Field Jest + Prism smoke | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 10 suites passed, 1 skipped; 47 passed, 4 skipped (opt-in real API); 23 new (20 + 3 Prism) |
| Prism smoke | `test/notifications.prism.test.ts` against the owner's Prism (4010) | 3/3: list (with `meta.unread_count`), mark read 204, mark all read 204 |
| Citizen Jest + Prism (regression) | same command in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| mobile-auth / i18n | `pnpm --filter @istigaba/mobile-auth test`; `pnpm --filter @istigaba/i18n test` | 55 passed, 16 skipped; 8/8 (parity) |
| tsc | `pnpm --filter <ws> typecheck` for `mobile-field`, `mobile-citizen`, `@istigaba/i18n`, `@istigaba/ui` | exit 0 |
| ESLint + Prettier | `pnpm exec eslint` / `pnpm exec prettier --check` on `apps/mobile-field packages/i18n`; `pnpm lint` (whole repo) | exit 0, after `textDirection.ts` was replaced by the citizen file's escaped form (raw characters had been written: `no-irregular-whitespace`), an `import()` type in the test was replaced, and the test was formatted |
| Traceability | `pnpm traceability` | exit 0; FR-011 lists `apps/mobile-field/test/notifications.test.tsx` and `notifications.prism.test.ts`; NFR-013 and NFR-022 list `notifications.test.tsx` |

- Emulator: **not verified**. Metro 8081 was the owner's running session (not restarted) and `adb` is not on the PATH of this shell; ar/en × Light/Dark against page 10 is left for the P6 pass. Covered in Jest: ar/en strings, RTL/LTR text direction, light tokens.

### Open

- N-G1, N-G2, N-G3, N-G5: unchanged, Track A. N-G4 (field target, cancellation icon): affects S7. Real field data only from S7 (N-G5).

### Files

- Created: `apps/mobile-field/app/(tabs)/notifications.tsx`; `apps/mobile-field/src/features/notifications/{api/notifications.api.ts,hooks/useNotifications.ts,hooks/useDayTime.ts,components/NotificationRow.tsx,components/NotificationIcon.tsx,screens/NotificationsScreen.tsx,textDirection.ts}`; `apps/mobile-field/src/lib/{dates.ts,foregroundRefetch.ts}`; `apps/mobile-field/test/{notifications.test.tsx,notifications.prism.test.ts}`.
- Modified: `apps/mobile-field/app/(tabs)/_layout.tsx`, `src/components/AppBar.tsx`, `src/components/AppProviders.tsx`, `src/features/notifications/index.ts`; `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval): `feat(i18n): mobile field notification strings [FR-011,NFR-022]`, `feat(mobile-field): notification centre [FR-011,NFR-013]`. The `packages/i18n` change is announced to Track A.

## 2026-12-07 — S7 mobile P0: design pages and plan (uncommitted)

- Sync: `git fetch` showed `main` = `origin/main` (0/0) at `cf5ea00`. The last Track A commit is still `fd3c083` (synced in S6 P3); the later i18n commit `ed90455` is Track B's own. `/sync-track-a` was not needed.
- S6: still **suspended at P3**, waiting for Track A on RT-G1, RT-G2, RT-G3 and N-G7 (no answer in the repo; all open). Nothing in S6 was changed.
- Scope (from `docs/plans/SLICES.md` S7 and `/field/*` in `openapi.yaml`): the field app only (missions, three transitions, field action report, unit availability and location). No new citizen feature; citizen gets regression checks only.
- Plan `docs/plans/S7-mobile.md` **approved by the owner** with the recommended answers to Q1–Q13. Packages `expo-location` ~57.0.24 and `expo-image-picker` ~57.0.22 approved for `mobile-field`, to be installed at the start of P5a and P4 (nothing installed, `VERSIONS.md` unchanged).
- Phases: P1 → P2 → P3 → P4 → P5a → P8a on Prism; P5b waits for S7-G1, P6 for N-G4 (Q12 fallback approved), P7 for RT-G1..G3 and S6 P4; P8b closes the slice.

### Design pages

- Exported from the field-unit PDF, pages 2–9 (ar) and 13–20 (en), at 1x (488 × 1055) with the built-in Windows PDF renderer (a re-render of page 10/21 is byte-identical to the S6 files): `apps/mobile-field/design/{02-missions,03-mission-assigned,04-mission-en-route,05-mission-on-site,06-field-action-report,07-mission-completed,08-mission-history,09-unit}.{ar,en}.png`. No existing file replaced.
- `apps/mobile-field/design/INDEX.md`: rows 02–09 added, row 10 kept. `apps/mobile-citizen/design/INDEX.md`: one note that S7 adds no citizen page (statuses already on 01, 04, 05, 08).
- The citizen PDF (32 pages) was checked on a contact sheet: no S7-only screen.

### Track A requests (new, approved to send; all open)

- S7-G1 field read of the own unit state; S7-G2 incomplete `getFieldAssignment` example; S7-G3 `active=false` and list order; S7-G4 `completed_at`/`cancelled_at` in `FieldAssignmentSummary`; S7-G5 reassignment vs early-close cause; S7-G6 unit informed on early close (D-03); S7-G7 field action attachment limits, `action_taken` max length, rate limit; S7-G8 voice duration; S7-G9 `/field/*` backend. Details in the plan §6.2.

### Verification

- Only allowed files changed (design PNGs, two `INDEX.md`, the plan, this entry). No code, `package.json`, lockfile, contract or Track A file touched. Every design reference in the plan and the field `INDEX.md` resolves to an existing file.

### Next

- P1 (tabs and missions list, FR-031) on Prism.

### Files

- Created: `docs/plans/S7-mobile.md`; the 16 PNGs above.
- Modified: `apps/mobile-field/design/INDEX.md`, `apps/mobile-citizen/design/INDEX.md`, `docs/progress-mobile.md` (this entry).
- Proposed commit (on approval): `docs(mobile): S7 design pages and plan [FR-021,FR-031,FR-032,FR-033]`.

## 2026-12-07 — Tooling: Expo Router route types generated before typecheck (uncommitted)

- Cause (found while checking Track A's S2 Part C report): `.expo/types/router.d.ts` is git-ignored and only written by `expo start` or `expo customize tsconfig.json`. A copy older than the pulled routes made `tsc` fail on valid hrefs (Track A: 12 errors on `/reports/new`, `/register`, `/notifications`). On a clean checkout (CI) the file is missing, `Href` falls back to `string` and hrefs were **not checked at all**. Owner approved the fix below.
- `routes:types` script in both apps runs `scripts/generate-route-types.mjs`; `typecheck` is now `pnpm run routes:types && tsc --noEmit -p tsconfig.json` (tsc options unchanged). The script deletes the old file, runs `expo customize tsconfig.json` (no Metro, stdin closed) and fails unless the new file declares every route file under `app/` (layouts and `+` files excluded).
- Why a wrapper and not plain `expo customize`: Expo writes the file on a 1 s debounce and only logs generator errors. With a route conflict (`app/dup.tsx` + `app/dup.jsx`) plain `expo customize` exits 0 and leaves an empty 767-byte declaration file.
- No new dependency. The two scripts are identical (like `start-target.mjs`). No Track A file, CI workflow or contract changed. Root CI (`pnpm typecheck` = `pnpm -r --if-present typecheck`) runs the new step with no CI change.

### Verification

| Check | Result |
|---|---|
| Clean checkout (throwaway `git worktree`, no `.expo`, no `.env`, `CI=true`, stdin closed, `pnpm install --frozen-lockfile --offline`) | citizen 12 routes, field 6 routes generated (all route files); typecheck exit 0; ~12 s per app; process exits by itself (no Metro) |
| Tracked files after generation | none changed (`tsconfig.json`, `.gitignore` untouched; `expo-env.d.ts` is ignored) |
| Repeatable | two runs give byte-identical `router.d.ts` |
| Failure: route conflict | `routes:types` exit 1 (missing routes listed), old file removed, `tsc` not run; `typecheck` exit 1 |
| Failure: `expo customize` errors (invalid `app.json`) | `routes:types` exit 1 |
| Route probe, clean state (temporary `src/route-probe.ts`, deleted) | citizen: `/reports/new` and `{ pathname: '/reports/[id]', params: { id: '42' } }` pass; `/report/new` (TS2322) and `/profile/delete` (TS2820) fail. Field: `/notifications`, `/profile/edit` pass; `/reports/does-not-exist` fails. Old script (plain tsc, no types) accepted all of them |
| Root `pnpm typecheck` | exit 0 (all packages and apps) |
| `pnpm --filter mobile-citizen typecheck` / `mobile-field` | exit 0 / exit 0 |
| Jest | citizen 33 suites, 353 passed, 16 skipped; field 9 suites, 44 passed, 7 skipped (opt-in Prism / real-API suites) |
| ESLint, Prettier (both apps) | clean |

- Note: in citizen `/reports/does-not-exist` is a **valid** href (`app/reports/[id].tsx`), so the citizen probe uses paths that match no route.

### Open

- Track A to be told: after this commit, `pnpm typecheck` regenerates the mobile route types itself; no manual step after a pull.

### Files

- Created: `apps/mobile-citizen/scripts/generate-route-types.mjs`, `apps/mobile-field/scripts/generate-route-types.mjs`.
- Modified: `apps/mobile-citizen/package.json`, `apps/mobile-field/package.json`, `docs/progress-mobile.md` (this entry).
- Proposed commit (on approval): `build(mobile): generate Expo Router route types before typecheck [NFR-022]`.

## 2026-12-07 — S7 mobile P1: tabs and missions list (FR-031, NFR-013, NFR-022) (uncommitted)

- Sync: `git fetch` showed `main` = `origin/main` (0/0) at `b8879c4`; working tree clean. No Track A commit since `fd3c083` (already synced in S6 P3), so `/sync-track-a` was not needed.
- S6: still **suspended at P3**. RT-G1, RT-G2, RT-G3 and N-G7 have no answer in the repo and stay open. P1 does not depend on them: no realtime is built or faked; refetch on tab focus, foreground and pull-to-refresh is the plan's documented non-realtime behaviour (§5 P7), not a substitute.
- Scope: plan `docs/plans/S7-mobile.md` §5 P1 only (owner Q1, Q6, Q8, Q9). No detail screen (P2), no transitions (P3), no package install, no contract or Track A file change.

### Built

- Tab bar (Q1): Missions (Lucide `FileText`), Unit (`Crosshair`), Notifications, Account. `app/(tabs)/index.tsx` is now the Missions route (kept as `index`, so the first tab and the signed-in landing route stay the same); the S0 `HomePlaceholder` was removed.
- `features/missions`: `api/missions.api.ts` (`listFieldAssignments` through `@istigaba/api-client`), `hooks/useMissions.ts` (infinite query `['missions','list',{active:true}]`, 20 per page, `active=true`), `format.ts` (`sortMissions`, `shortId`, `presentText`), `components/{MissionCard,SeverityBadge,MissionStatusBadge,MissionTabs}.tsx`, `screens/MissionsScreen.tsx`.
- Header: unit type (overline, `field-header-muted`) and unit name from `/me` (`field_unit`). `AppBar` gained an optional `overline`. No availability chip (Q9, S7-G1).
- Active / History switch: Active count from `meta.total`, no count before the first answer. History (Q6) is announced as disabled, drawn with `text-disabled`; a tap shows the info notice `historyUnavailable`. No `active=false` request is ever sent.
- Card (design 02): type, `category · #SHORTID` (first 8 characters of `report_id`, upper case), severity pill with icon + "Severity: …" (`null` → "Severity: not set" on the neutral chip), location text with the bidi rule (no line when empty), mission status dot + label (`statusTone` from `@istigaba/config`), "Assigned today 22:45" / "Assigned 14 Nov 16:22". The card is not pressable in P1 (detail is P2). One accessible name per card.
- Order (Q8): severity critical → high → medium → low → not set, then oldest `assigned_at`, stable, across all loaded pages; the design note "ordered by severity" is kept under the list.
- Refetch: tab focus (not the first focus), app foreground (existing `foregroundRefetch`), pull-to-refresh. Next page on scroll. No polling.
- Unit tab: navy app bar "Unit" and an info notice that availability and location arrive later. It sends no request. This interim screen has no design and needs review. P5a replaces it.
- `packages/i18n` (append only, ar + en): `mobile.tabs.{missions,unit}`; `mobile.missions.{title,tabsLabel,active,activeCount,history,historyUnavailable,assignedToday,assignedOn,orderNote,emptyTitle,emptyBody,loadError,loadingMore,severity,severityNone,status.*}`; `mobile.unit.{title,notYet}`. Severity level words reuse `mobile.reports.severity.*`.

### No design, needs review

- First load, empty Active (document tile + `emptyTitle` + `emptyBody`), load error with retry, next-page text, the disabled History look and its notice, the interim Unit screen. Dark mode from tokens only.

### Differences from pages 02 / 08

- No "Busy" chip in the header (Q9, S7-G1).
- History tab disabled; page 08 (history rows, cancelled note) not built (Q6, S7-G3/G4/G5).
- On Prism the list values are generated (`"string"` names, 2019 dates, `meta` all zeros, so "Active (0)" with one card): the list has no example in the contract.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `PRISM_URL=http://127.0.0.1:4010 npx jest test/missions.list.test.tsx test/missions.prism.test.ts --forceExit` (in `apps/mobile-field`), before any code | both suites failed: `Cannot find module '../app/(tabs)/unit'` / `missions.api` |
| Green | same command | 22/22 + 3/3 (the Active segment first needed `accessible` to be found as a radio) |
| Mutation | client sort disabled; tab-focus refetch removed; History `disabled` state removed; unit type overline removed | 3, 1, 2 and 1 tests fail respectively; files restored from backups |
| Field Jest + Prism | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 12 suites passed, 1 skipped; 72 passed, 4 skipped (opt-in real API); 25 new |
| Prism smoke | `test/missions.prism.test.ts` against `pnpm mock:api` (4010, started for this session) | 3/3: list shape (`FieldAssignmentSummary`, `PageMeta`), invalid `per_page` → 400 (`--errors`), `Prefer: code=403` → `ApiError` 403 `forbidden` |
| Citizen Jest + Prism (regression) | same command in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8 (parity); 55 passed, 16 skipped |
| tsc | `pnpm --filter mobile-field typecheck` (with route types), `mobile-citizen`, `@istigaba/i18n` | exit 0 (after `overline?: string \| undefined` for `exactOptionalPropertyTypes` and named fixtures for `noUncheckedIndexedAccess` in the test) |
| ESLint + Prettier | `pnpm exec eslint apps/mobile-field packages/i18n`; `pnpm exec prettier --check …`; `pnpm lint` | exit 0 after `prettier --write` on the 4 new or edited files |
| Traceability | `pnpm traceability` | exit 0; FR-031 lists `missions.list.test.tsx` and `missions.prism.test.ts`; NFR-013 and NFR-022 list `missions.list.test.tsx` |

- Regression tests changed (behaviour changed by owner Q1, not weakened): `test/notifications.test.tsx` tab-order test now expects Missions, Unit, Notifications, Account; `test/home.test.tsx` checks the shell (ar default, en after switch) with a probe instead of the removed placeholder; the dark-token test is unchanged.
- Emulator: **not verified** (the field app needs an EAS dev build; none in this session). Jest covers ar/en strings, start-edge text, light and dark chip/header tokens. A visual comparison with page 02 in RTL/LTR × Light/Dark is left for P8a.
- Not verifiable without realtime: a new or cancelled mission appears only after focus, foreground or pull (P7, RT-G1..G3).

### Open

- Track A: S7-G1 (header chip, P5b), S7-G3 (History filter and server order), S7-G4, S7-G5 (history rows), S7-G9 (`/field/*` backend). RT-G1..G3 and N-G7 (S6) unchanged.

### Files

- Created: `apps/mobile-field/app/(tabs)/unit.tsx`; `apps/mobile-field/src/features/missions/{api/missions.api.ts,hooks/useMissions.ts,format.ts,components/MissionCard.tsx,components/SeverityBadge.tsx,components/MissionStatusBadge.tsx,components/MissionTabs.tsx,screens/MissionsScreen.tsx}`; `apps/mobile-field/src/features/unit/screens/UnitScreen.tsx`; `apps/mobile-field/test/{missions.list.test.tsx,missions.prism.test.ts}`.
- Modified: `apps/mobile-field/app/(tabs)/{_layout.tsx,index.tsx}`, `src/components/AppBar.tsx`, `src/features/missions/index.ts`, `src/features/unit/index.ts`, `test/home.test.tsx`, `test/notifications.test.tsx`; `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Deleted: `apps/mobile-field/src/components/HomePlaceholder.tsx`.
- Proposed commits (on approval): `feat(i18n): mobile field missions strings [FR-031,NFR-022]`, `feat(mobile-field): tabs and missions list [FR-031,NFR-013]`. The `packages/i18n` change is announced to Track A.

## 2026-12-07 — S7 mobile P2: mission detail, read only (FR-031, NFR-013, NFR-022) (uncommitted)

- Sync: `git fetch` showed `main` = `origin/main` (0/0) at `c0e2ae7`; working tree clean. The two commits after `fd3c083` that touch `packages/i18n` (`ed90455`, `566b32c`) are this track's own `mobile.*` keys; no Track A commit since `fd3c083`, so `/sync-track-a` was not needed.
- S6: still **suspended at P3**. RT-G1, RT-G2, RT-G3 and N-G7 have no answer in the repo and stay open. P2 builds no realtime and fakes none: the open mission refetches when the app returns to the foreground (TanStack `focusManager`, existing `foregroundRefetch`); no polling.
- Scope: plan `docs/plans/S7-mobile.md` §5 P2 only (owner Q3, Q4, Q7, Q13). P1 committed (`c0e2ae7`) and reused. No transitions or footnote (P3), no field actions, "unit's part is done" callout or "Back to missions" button on a completed mission (P4: the plan lets the actions block land in P2 or P4; it is left to P4), no package install, no contract or Track A file change.

### Built

- Route `app/missions/[assignmentId].tsx` (stack screen above the tabs, registered in `AuthGate`'s signed-in group). A mission card is now a button that pushes `{ pathname: '/missions/[assignmentId]', params: { assignmentId } }`.
- `missionsApi.get` (`getFieldAssignment`, `/field/assignments/{assignmentId}`) and `useMission` (query `['missions','detail',id]`; a 404 is final and not retried, other errors retry once as the app default).
- `AppBar`: optional back arrow on the start side (mirrored for RTL, `field-header-foreground`), accessible name `mobile.missions.detail.back`. Title by status: New mission (`assigned`), Active mission (`en_route`, `on_site`), Completed mission, Cancelled mission (no design); the mission status chip (P1 `MissionStatusBadge`) in the action slot.
- Active view (designs 03, 04, 05): summary card (type, severity chip, `category · #SHORTID`, description with the bidi rule, divider, Reporter row), progress stepper, location card, report attachments.
- Reporter (H1, D-19, Q13): only an explicit `is_anonymous: false` shows a person icon + `display_name`; anything else shows the eye-off chip with the app's localized "Anonymous Reporter" label and reads nothing else from the reporter object.
- Stepper: Assigned / En route / On site / Completed with `assigned_at`, `en_route_at`, `on_site_at`, `completed_at` (time today, otherwise day + time; "—" when not reached). Done = check, current = ringed dot, pending = empty circle; every step announces name, time and state in words ("Done" / "Current step" / "Not reached yet"). A cancelled mission has no current step: a step is done only when the server recorded its time.
- Location card: address (bold, bidi rule), coordinates in Latin digits to 4 decimals (as the design; Directions uses full precision), "Directions" (`Send` icon) only when `location` is present. **No map** (Q4, plan §7.4). Not drawn when there is neither address nor coordinates.
- Attachments (Q3): tiles Photo / Video / Voice note (numbered when there are several of one kind) with hints; a photo opens an in-app viewer (`Modal` + `Image` from the signed `download_url`, Close button); video and audio open in the system app. No duration (S7-G8). Empty: "No attachments with this report.". Open failures show a localized message.
- `src/services/external-links.ts` (OS access through `services/`, field CLAUDE.md): `directionsUrl` (`geo:lat,lng?q=lat,lng` on Android, `maps:?daddr=lat,lng` on iOS), `openDirections`, `openExternalUrl` via `expo-linking` (already installed). Only incident coordinates or a signed attachment URL are passed.
- Completed view (design 07): compact summary (location line instead of description and reporter) + stepper; no location card or attachments. Cancelled (no design): the same compact view + the neutral info notice of Q7 ("The operations room cancelled this mission for your unit. No action needed.").
- 404 (another unit's assignment, or gone): the localized `errors:not_found` notice, the missions list is invalidated, and "Back to missions" calls `router.dismissTo('/')`. Network/403/other: "This mission could not be loaded" + localized cause + Try again.
- `packages/i18n` (append only, ar + en, 0 lines removed): `mobile.missions.detail.{titleAssigned,titleActive,titleCompleted,titleCancelled,back,backToMissions,loadError,reporter,anonymousReporter,progressLabel,step.*,stepState.*,directions,directionsFailed,attachments,attachmentType.*,viewPhotoHint,openExternalHint,noAttachments,attachmentFailed,closeViewer,cancelledNotice}`. Arabic copy from pages 03/04/07 (ar) where the page shows it.

### No design, needs review

- Cancelled mission view and its notice; loading, load error with retry, the 404 notice with "Back to missions"; the photo viewer; the Directions/attachment failure messages; step times on another day (day + time); the attachment tile hints. Dark mode from tokens only.

### Differences from pages 03 / 04 / 05 / 07

- No map tile above the location (Q4; MapLibre deferred). The address, coordinates and Directions button are drawn in one card.
- No "0:18" on the voice tile (S7-G8). Tiles are labelled Photo / Video / Voice note.
- No bottom buttons: transitions and the footnote are P3; "Add field action report", the field action card, the "unit's part is done" callout and "Back to missions" on page 07 are P4.
- On Prism (emulator against `pnpm mock:api`) the detail does **not** load: the static 200 example is invalid and `--errors` turns it into a 500 (S7-G2), so the screen shows the load error. Jest uses full fixtures built from the schema.

### Prism and contract findings

- S7-G2 confirmed: `GET /field/assignments/{id}` → 500 with `sl-violations` for missing `assigned_at`, `attachments`, `report`, `report_id`. `Prefer: dynamic=true` returns a schema-valid generated body; the smoke uses it for the shape check.
- **New S7-G10 (Track A, api-types):** the generated `ReporterAnonymous.is_anonymous` is typed `"ReporterAnonymous"` (openapi-typescript adds a "discriminator enum property" because `OperationsReporter` declares `discriminator: { propertyName: is_anonymous }` on a boolean with no mapping); the contract and the wire value are `true`. The app does not rely on it (only an explicit `false` counts as identified). The test fixture casts the real payload with a comment. Request to Track A: add a discriminator `mapping` (`"true"`/`"false"`) or drop the discriminator, then regenerate `packages/api-types`.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `PRISM_URL=http://127.0.0.1:4010 npx jest test/missions.detail.test.tsx test/missions.prism.test.ts --forceExit` (in `apps/mobile-field`), before any code | detail suite failed: `Cannot find module '../app/missions/[assignmentId]'`; Prism suite: `missionsApi.get is not a function` (the direct-path 404/403/dynamic checks already passed: they test the contract, not app code) |
| Green | same command | 26/26 + 6/6 after fixing two test bugs (a `\d:\d\d` check that also matched step times now looks inside the voice tile only; `UNSAFE_root` does not exist in RNTL 14, the privacy check now scans `screen.toJSON()`) and one Prism expectation (a non-uuid path parameter is a 422 from Prism request validation, not 400) |
| Mutation | identified-name shown for any reporter; 404 retried; cancelled steps all pending; foreground refetch off | 2, 1, 1 and 1 tests fail respectively; files restored and byte-compared with backups |
| Field Jest + Prism | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 13 suites passed, 1 skipped; 101 passed, 4 skipped (opt-in real API); 29 new (26 detail + 3 Prism) |
| Prism smoke | `test/missions.prism.test.ts` against `pnpm mock:api` (4010) | 6/6: list (3, P1) + detail shape via `Prefer: dynamic=true`, 404 `not_found` and 422 path validation, 403 `forbidden` |
| Citizen Jest + Prism (regression) | same command in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8 (parity); 55 passed, 16 skipped |
| tsc | `pnpm --filter mobile-field typecheck` (route types: `/missions/[assignmentId]` generated), `mobile-citizen`, `@istigaba/i18n` | exit 0 (field after the S7-G10 fixture cast) |
| ESLint + Prettier | `pnpm exec eslint apps/mobile-field packages/i18n`; `pnpm exec prettier --check …`; `pnpm lint` | exit 0 after `prettier --write` on 4 new files |
| Traceability | `pnpm traceability` | exit 0; FR-031 lists `missions.detail.test.tsx`, `missions.list.test.tsx`, `missions.prism.test.ts`; NFR-013 and NFR-022 list `missions.detail.test.tsx` |

- Privacy (H1, NFR-013) in Jest: an anonymous payload with identity-like extras (`reporter_id`, name, phone, email, reporter location, device info, a non-const `display_name`) draws and announces none of them; an identified reporter shows `display_name` only; nothing of the mission (ids, description, name, address, coordinates, attachment URLs) is written to AsyncStorage.
- Emulator: **not verified** (the field app needs an EAS dev build; none in this session, and on Prism the detail would show the load error because of S7-G2). Jest covers ar/en strings, the mirrored back arrow, start-edge text, the RTL description inside the English UI, and light/dark chip and bar tokens. A visual comparison with pages 03/04/05/07 in RTL/LTR × Light/Dark is left for P8a.
- Not verifiable without realtime: a mission cancelled or advanced elsewhere while the detail is open changes only after a foreground return or reopening (P7, RT-G1..G3).

### Open

- Track A: S7-G2 (detail example), **S7-G10 (new, `ReporterAnonymous.is_anonymous` type)**, S7-G8 (voice duration), S7-G5/S7-G6 (cancellation cause, unit informed on D-03), S7-G9 (`/field/*` backend). RT-G1..G3 and N-G7 (S6) unchanged.
- P2 is complete against Jest and the contract; the emulator pass and a real-API run remain open (P8a/P8b).

### Files

- Created: `apps/mobile-field/app/missions/[assignmentId].tsx`; `apps/mobile-field/src/features/missions/{screens/MissionDetailScreen.tsx,components/MissionSummaryCard.tsx,components/ReporterRow.tsx,components/MissionStepper.tsx,components/LocationCard.tsx,components/AttachmentsBlock.tsx}`; `apps/mobile-field/src/services/external-links.ts`; `apps/mobile-field/test/missions.detail.test.tsx`.
- Modified: `apps/mobile-field/src/components/AppBar.tsx`, `src/features/auth/components/AuthGate.tsx`, `src/features/missions/{api/missions.api.ts,format.ts,hooks/useMissions.ts,index.ts,components/MissionCard.tsx,screens/MissionsScreen.tsx}`, `test/missions.prism.test.ts`; `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval): `feat(i18n): mobile field mission detail strings [FR-031,NFR-022]`, `feat(mobile-field): mission detail [FR-031,NFR-013]`. The `packages/i18n` change is announced to Track A, with S7-G10.

## 2026-12-07 — S7 mobile P3: mission status transitions (FR-032, FR-038, NFR-013, NFR-022) (uncommitted)

- Sync: `git fetch` showed `main` = `origin/main` (0/0) at `ff50bdc`; working tree clean. The SessionStart notice listed commits after `fd3c083` that touch `packages/i18n` (`ed90455`, `566b32c`, `7d0ba13`): all are this track's own `mobile.*` keys. No Track A commit since `fd3c083`, so `/sync-track-a` was not needed.
- S6: still **suspended at P3**. RT-G1, RT-G2, RT-G3 and N-G7 have no answer in the repo and stay open. P3 builds no realtime and fakes none: after each transition answer the mission and the list are refetched from the server; another representative's change shows only on refetch (foreground, reopening, or a 409). No polling.
- Scope: plan `docs/plans/S7-mobile.md` §5 P3 only (owner Q5). P1 (`c0e2ae7`) and P2 (`ff50bdc`) are committed and reused. Not built: "Add field action report" on design 05 (P4), the location send after a transition (P5a, no `expo-location` yet), realtime (P7). No package installed; no contract or Track A file changed.

### Built

- `missionsApi.markEnRoute`, `markOnSite`, `markMissionCompleted`: `POST /field/assignments/{assignmentId}/en-route | on-site | complete`, no body, typed `MissionUpdateResult`, through `@istigaba/api-client` only. No generic status call exists (a test pins the API surface to `list`, `get` and the three operations).
- `format.nextTransition`: `assigned → markEnRoute`, `en_route → markOnSite`, `on_site → markMissionCompleted`, `mission_completed` / `cancelled` → none (STATE_TRANSITIONS.md rows 3–5).
- `hooks/useMissionTransition.ts`: one mutation, `retry: false`, no optimistic update. A ref blocks a second press in the same tick, and the button is busy and disabled while the request runs. On 200 only the confirmed `mission_status` and `report.status` from the answer are written to the detail cache, then `['missions']` is invalidated: the detail refetches for the step time (`MissionUpdateResult.assignment` is a `FieldAssignmentSummary` with no `*_at` fields) and the list goes stale. On 409 (`invalid_state_transition`, `assignment_not_active`) and 404 the same refetch runs; network, 403 and 5xx keep the last confirmed state and refetch nothing.
- `components/MissionActions.tsx`: bottom bar (card background, top border) under the scroll view, as in designs 03/04/05. One button for the next step: "Start moving · En route" (`Send`), "We are on site" (`MapPin`), "Mission completed" (`Check`). Under it the FR-038 note "The reporter and the operations room are notified automatically on every update" (server side; the app only shows the note). "Mission completed" opens a confirmation first (owner Q5, using the app's `Alert` pattern like sign-out): "Not yet" / "Complete mission". A failure shows a danger callout "The mission status was not updated" + the localized cause (`errors:*` through `toFormErrors`). The callout stays when the refetched mission has no next step (e.g. cancelled after a 409), so the user can see why.
- 404 on a transition: the refetch gets the server's 404 and the P2 not-found view ("Back to missions") replaces the mission. The plan says "back to the list"; the existing P2 view with its button is used, so the user still sees why.
- `packages/i18n` (append only, ar + en, 0 lines removed): `mobile.missions.transition.{enRoute,onSite,complete,footnote,confirmCompleteTitle,confirmCompleteBody,confirmCancel,confirmComplete,failed}`. Button and footnote copy from pages 03/04/05 (ar and en); the confirmation and the failure title have no design.

### Classification of the three transitions

| Transition | Contract operation / value | Class | Notes |
|---|---|---|---|
| En route | `markEnRoute`, `assigned → en_route` | Prism-Ready with Limitations | Prism keeps no state (200 from any status); the chain and its 409s are tested with a stateful fake |
| On site | `markOnSite`, `en_route → on_site` | Prism-Ready with Limitations | same |
| Completed | `markMissionCompleted`, `on_site → mission_completed` | Prism-Ready with Limitations | same; no extra field or proof is required by the contract (D-04: the field action report is separate, P4) |

- Not covered by any class above: S7-G9 (no `/field/*` backend, real-API run in P8b), and other representatives' changes appearing live (Realtime Dependent, P7). These limits do not block P3's own acceptance criteria.

### No design, needs review

- The completion confirmation dialog, the busy button, the failure callout, the bar with only a callout (cancelled after a 409). Dark mode from tokens only.

### Differences from pages 03 / 04 / 05

- "Mission completed" uses the primary (navy) button with a check icon. Page 05 draws it green, but no filled success-button token exists in `packages/config` (`toggle-on` is for switches; its dark value would fail contrast with white text). **New request S7-G11 (Track A, `packages/config` / DESIGN_TOKENS):** a `success` / `success-foreground` button pair for light and dark.
- The FR-038 footnote is shown under every transition button. Page 03 shows it; pages 04 and 05 show no footnote in the visible area (05 has the P4 outlined button there). Plan §5 P3 lists the footnote for every update.
- "Add field action report" on page 05 is not built (P4).
- No map (P2 difference, unchanged).

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `PRISM_URL=http://127.0.0.1:4010 npx jest test/missions.transitions.test.tsx test/missions.prism.test.ts --forceExit` (in `apps/mobile-field`), before any code | transitions suite failed at load (`Cannot read properties of undefined (reading 'enRoute')`: no strings yet); Prism suite: 6 failed, `missionsApi[fn] is not a function` (the direct-path 409 checks already passed: they test the contract, not app code) |
| Green | same command | 26/26 + 15/15, after two test fixes: two un-awaited `fireEvent.press` calls overlapped `act()` and broke later tests (the same-tick double press is now tested on the hook with two `run` calls in one `act`; the UI test checks the busy/disabled button); RNTL 14 `renderHook` must be awaited; an `isPending` read now waits for TanStack's batched notification (it failed once under full-suite load) |
| Mutation | ref guard removed; optimistic status in `onMutate`; no refetch on 409/404; no completion confirmation; `retry: 1` | 2, 5, 3, 4 and 6 tests fail respectively; files restored and byte-compared with backups |
| Jest (field + Prism) | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 14 suites passed, 1 skipped; 136 passed, 4 skipped (opt-in real API); 35 new (26 transitions + 9 Prism). Run twice after the last change, green both times |
| Prism smoke | `test/missions.prism.test.ts` against `pnpm mock:api` (4010, already running) | 15/15: P1 (3) + P2 (3) + P3 (9): each operation returns a `MissionUpdateResult` via `missionsApi`; `Prefer: code=409` → `ApiError` 409 `invalid_state_transition`; `code=404` → `not_found`; `code=403` → `forbidden`; a non-uuid id → 422 (request validation) |
| Citizen Jest + Prism (regression) | same command in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8 (parity, rerun after formatting); 55 passed, 16 skipped |
| TypeScript | `pnpm --filter mobile-field typecheck` (with route types), `pnpm --filter mobile-citizen typecheck`, `pnpm --filter @istigaba/i18n typecheck` | exit 0, exit 0, exit 0 |
| ESLint | `pnpm exec eslint apps/mobile-field packages/i18n`; `pnpm lint` | exit 0; exit 0 |
| Prettier | `pnpm exec prettier --check <touched paths>` | first run: 3 files flagged (`MissionActions.tsx`, `missions.transitions.test.tsx`, `en.ts`); a preview diff of `en.ts` showed only the new `footnote` line would wrap; after `prettier --write` on those 3 files: exit 0 (also in `pnpm lint`) |
| Traceability | `pnpm traceability` | exit 0; FR-032 lists `missions.transitions.test.tsx` and `missions.prism.test.ts`; FR-038, NFR-013 and NFR-022 list `missions.transitions.test.tsx` |

- Regression test changed (behaviour changed by P3, not weakened): `test/missions.detail.test.tsx` design-03 test asserted that no transition button exists; it now asserts that no on-site/completed button appears on a new mission (the full per-status rule is in `missions.transitions.test.tsx`). Header comment updated.
- Privacy (H1, NFR-013) in Jest: identity-like extras in a `MissionUpdateResult` (`reporter_name`, `reporter_phone`, `reporter_email`) are never drawn, and only `mission_status` / `report_status` are taken from the answer.
- Emulator: **not verified** (the field app needs an EAS dev build; none in this session, and on Prism the detail itself does not load because of S7-G2). Jest covers ar/en strings, the confirmation copy, and light/dark tokens of the bar and footnote. A visual comparison with pages 03/04/05 in RTL/LTR × Light/Dark is left for P8a.
- Not verifiable without a backend or realtime: the strict chain and the 409s against a real server (S7-G9); a transition by another representative of the same unit appearing live (P7, RT-G1..G3).

### Open

- Track A: **S7-G11 (new, success-button token for page 05)**, S7-G6 (is the unit informed when D-03 cancels its assignment; today the unit learns it from a 409 or a refetch), S7-G2, S7-G10, S7-G9. RT-G1..G3 and N-G7 (S6) unchanged.
- P3 meets the plan's acceptance criteria in Jest and against Prism: only the three operations exist, each 409 path shows a localized message and the refreshed state. The emulator pass and a real-API run are still open (P8a/P8b). Next by the plan: P4 (field action report; `expo-image-picker` install at its start, as approved).

### Files

- Created: `apps/mobile-field/src/features/missions/{hooks/useMissionTransition.ts,components/MissionActions.tsx}`; `apps/mobile-field/test/missions.transitions.test.tsx`.
- Modified: `apps/mobile-field/src/features/missions/{api/missions.api.ts,format.ts,index.ts,screens/MissionDetailScreen.tsx}`, `apps/mobile-field/test/{missions.detail.test.tsx,missions.prism.test.ts}`; `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval, not made): `feat(i18n): mobile field mission transition strings [FR-032,NFR-022]`, `feat(mobile-field): mission status transitions [FR-032,FR-038,NFR-013]`. Tell Track A about the `packages/i18n` change, together with S7-G11.

## 2026-12-07 — S7 mobile P4: field action report (FR-033, D-04, NFR-013, NFR-022) — partial (uncommitted)

- Sync: `git fetch` showed `main` = `origin/main` (0/0) at `5530377`; working tree clean. The SessionStart notice listed commits after `fd3c083` that touch `packages/i18n` (`ed90455`, `566b32c`, `7d0ba13`, `f35565d`): all are this track's own `mobile.*` keys. No Track A commit since `fd3c083`, so `/sync-track-a` was not needed.
- S6: still **suspended at P3**. RT-G1, RT-G2, RT-G3 and N-G7 have no answer in the repo and stay open. P4 builds no realtime and fakes none: the action list loads when the detail shows it, after each submit, and when the mission refetches (foreground, transition answers, 409). No polling.
- Scope: plan `docs/plans/S7-mobile.md` §5 P4 only (owner Q11). P1–P3 committed (`c0e2ae7`, `ff50bdc`, `5530377`) and reused. No contract or Track A file changed; no package installed.
- **`expo-image-picker` (photo attachment) — blocked, not installed.** The plan's "P0" is the approval phase: the owner approved `expo-image-picker` ~57.0.22 for `mobile-field` (Q2, §9), to be installed **at the start of P4**. It was never installed in `mobile-field` (only `mobile-citizen` has it, `VERSIONS.md` row "mobile-citizen"). The install (`pnpm add expo-image-picker@~57.0.22` in `apps/mobile-field`, SDK 57 `bundledNativeModules.json` version) was refused by this session's permission check, and the session brief says not to install without approval when P0 adoption is missing. So the attachment part of design 06 is **not built**. `VERSIONS.md` is unchanged (its field row is added with the install).

### Built

- `api/actions.api.ts` → `fieldActionsApi` (kept apart from `missionsApi`, whose surface P3 pins to read + three transitions):
  - `list(id)`: `GET /field/assignments/{assignmentId}/actions` (`listFieldActions`) → `FieldAction[]` (`data`).
  - `submit(id, { action_taken, attachment? }, onProgress?)`: `POST …/actions` as **multipart/form-data** (`SubmitFieldActionRequest` is multipart only) through `api.http` of `@istigaba/api-client` (same auth, refresh, `Accept-Language`, error normalisation as the citizen multipart call). Parts: `action_taken`, and the contract's single optional `attachment` as a `{ uri, name, type }` descriptor (tested at API level and on Prism; no UI can produce one yet). Upload percent from Axios progress.
- `schemas/fieldAction.schema.ts`: Zod `action_taken` trimmed, min 1 (contract `minLength: 1`); no maximum (contract has none, S7-G7).
- `hooks/useFieldActions.ts`: `useFieldActions` query `['missions','actions',id]` (under `['missions']`, so mission refetches refresh it), rows of another assignment are dropped; `useSubmitFieldAction`: `retry: false`, ref guard against a second press in the same tick, busy button; 201 → invalidate the list; 409/404 → refetch all mission queries; network/403/422/429/5xx → nothing refetched, nothing resent.
- `screens/FieldActionScreen.tsx` + route `app/missions/[assignmentId]/action.tsx` (registered in `AuthGate`'s signed-in stack): navy bar "Field action report"; the form only for `on_site` / `mission_completed` (D-04); `cancelled` → owner-Q7 notice; `assigned`/`en_route` → "not yet" notice (no design); 404 → not found + "Back to missions"; load error + retry.
- `components/FieldActionForm.tsx` (design 06): mission card (generic document icon tile, `type · #SHORTID`, location text, status chip); "Action taken (required)" multiline field + "The dispatcher reads this before closing the report."; "Submit report" in the bottom bar. Success **only on the server's 201**: the form then closes (`router.back()`), the detail shows the new card from the refetched list. Failures keep the text: 409 `assignment_not_active` / `invalid_state_transition` → danger callout "The report was not sent" + localized cause + mission refetch; 422 `errors.action_taken` → under the field; 429 → `rateLimitedRetry` with `Retry-After`; network → `errors:network_error`, never resent by itself (the user presses Send again).
- `components/FieldActionsBlock.tsx` (design 07) on the detail for `on_site` and `mission_completed`: one card per report — title, "Today 23:31" (`useDayTime`, now exported by the notifications feature), text (own direction), submitter `StaffRef.full_name` (staff, allowed; never reporter data), "1 attachment" opening the signed `attachment_download_url` in the system app (failure message). Server order (the contract defines none). On-site with no report: nothing (design 05); completed with none: "No field action report yet." (no design); load error + retry.
- Detail: `MissionActions` gained an optional `secondary` slot: on site → outlined "Add field action report" under "Mission completed"; completed → outlined "Add another action report" + primary "Back to missions" (`dismissTo('/')`) and the info callout "The unit's part is done…". Assigned, en route and cancelled: no button and no list call.
- `packages/i18n` (append only, ar + en, 0 lines removed): `mobile.missions.action.{title,add,addAnother,actionTaken,actionTakenHelp,actionTakenRequired,submit,failed,notAllowed,oneAttachment,doneNotice,empty,loadError}`. Copy from pages 05/06/07 (ar and en); the blank-text message, failure title, notice, empty line and load error have no design.

### Classification

| Requirement | Contract / source | Class | Status |
|---|---|---|---|
| Text report submit | `submitFieldAction` multipart, `action_taken` minLength 1, 201 `FieldAction`; 404/409/422/429 | Prism-Ready with Limitations | Done (Jest + Prism). Prism keeps no state: D-04 409 only via `Prefer`; its 422 example names `close_reason` |
| Photo pick + preview | `expo-image-picker` (plan §9, Q11) | **Needs Confirmation** (owner must allow the install) | **Not built** |
| Photo upload | `SubmitFieldActionRequest.attachment` (binary, single) | Prism-Ready with Limitations; limits S7-G7 | API part done (Jest + Prism 201 with a JPEG part); no UI path |
| Action list | `listFieldActions` → `FieldAction[]` | Prism-Ready | Done (Jest + Prism); Prism rows carry a generated `assignment_id`, so on an emulator against Prism the client filter would hide them |
| Completed view elements (design 07) | `FieldAssignment.mission_status`, `listFieldActions` | Prism-Ready with Limitations (detail example S7-G2) | Done in Jest |
| Live list (other representatives' reports) | `private-field-unit.{id}` | Realtime Dependent (P7, RT-G1..G3) | Not built (refetch only) |
| Backend | `/field/*` | Track A Dependent (S7-G9) | Prism only |

### No design, needs review

- Busy submit button, failure callout, blank-text error, the "not yet" notice, loading text, empty list line, list load error, "Add a photo" control (not built).

### Differences from pages 05 / 06 / 07

- 06: no "One attachment (optional)" row (picker not installed). The mission card uses a generic document icon (no type → icon list), as planned for the unit card.
- 05: "Mission completed" stays navy (S7-G11) and keeps the FR-038 footnote above the new outlined button.
- 07: the summary card is P2's compact view (unchanged).

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `PRISM_URL=http://127.0.0.1:4010 npx jest test/missions.actions.test.tsx test/missions.actions.prism.test.ts --forceExit` (in `apps/mobile-field`), before any code | both suites failed at load: `Cannot find module '../app/missions/[assignmentId]/action'` / `…/api/actions.api` |
| Green | same command | 37/37 + 9/9 after one test-sync fix (the form helper waited for the static header only; it now waits for the text field once the mission has loaded) |
| Mutation | client filter removed; `.trim()` removed; 409/404 refetch removed | 1, 2 and 2 tests fail respectively; files restored and byte-compared |
| Jest (field + Prism) | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 16 suites passed, 1 skipped; 182 passed, 4 skipped (opt-in real API); 46 new. Rerun after formatting: same |
| Prism smoke | `test/missions.actions.prism.test.ts` against `pnpm mock:api` (4010, already running) | 9/9: list rows are `FieldAction`; text-only submit → 201 `FieldAction`; multipart with a JPEG `attachment` part → 201; empty `action_taken` → 422 `validation_failed`; non-uuid id → 422; `Prefer: code=409/404/403` → `ApiError`; `code=429` → `rate_limited` with `retryAfterSeconds` |
| Citizen Jest + Prism (regression) | same command in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8 (parity, rerun after formatting); 55 passed, 16 skipped |
| TypeScript | `pnpm --filter mobile-field typecheck` (route types: 9 routes incl. `/missions/[assignmentId]/action`), `mobile-citizen`, `@istigaba/i18n` | exit 0, exit 0, exit 0 |
| ESLint | `pnpm exec eslint apps/mobile-field packages/i18n`; `pnpm lint` | exit 0; exit 0 |
| Prettier | `pnpm exec prettier --check <touched paths>` | first run: 7 files flagged; a preview of `ar.ts`/`en.ts` showed only the new `notAllowed`/`doneNotice` lines wrap; after `prettier --write` on those 7: exit 0 (also in `pnpm lint`) |
| Traceability | `pnpm traceability` | exit 0; FR-033 lists `missions.actions.test.tsx` and `missions.actions.prism.test.ts`; NFR-013 and NFR-022 list `missions.actions.test.tsx` |

- P2/P3 suites unchanged and green. Their API fakes do not answer `listFieldActions`, so on-site/completed renders there show the list's load error; no assertion depends on it.
- Once, under full-suite load, Jest printed a console block under `missions.list.test.tsx`; it did not reproduce in an isolated run (no failure).
- Privacy (H1, NFR-013) in Jest: identity-like extras in a `FieldAction` are never drawn; only `submitted_by.full_name` (staff) is shown; the report text is never written to AsyncStorage.
- Emulator: **not verified** (EAS dev build needed; on Prism the detail does not load, S7-G2). Jest covers ar/en strings and light/dark tokens of the text field. Visual comparison with 05/06/07 is left for P8a.

### Open

- **Owner decision:** allow the install of `expo-image-picker` ~57.0.22 in `mobile-field` (already approved in the plan, Q2), then finish P4's attachment part: library-only pick (`exif: false`, no camera permission), images jpeg/png/webp ≤ 10 MB (Q11), file row with name/size/delete as design 06, picker cancel/failure messages, upload progress; plus the `VERSIONS.md` field row and an `app.json` plugin entry (`cameraPermission: false`).
- Track A: **S7-G7** (attachment MIME/size, `action_taken` max length, rate-limit value), S7-G2, S7-G9, S7-G10, S7-G11. RT-G1..G3 and N-G7 (S6) unchanged.
- P4 status: **partial** — text report, list and completed-view elements meet the plan in Jest and on Prism; the attachment part is not built. Next by the plan: finish P4's attachment part after the install, then P5a.

### Files

- Created: `apps/mobile-field/app/missions/[assignmentId]/action.tsx`; `apps/mobile-field/src/features/missions/{api/actions.api.ts,hooks/useFieldActions.ts,schemas/fieldAction.schema.ts,components/FieldActionForm.tsx,components/FieldActionsBlock.tsx,screens/FieldActionScreen.tsx}`; `apps/mobile-field/test/{missions.actions.test.tsx,missions.actions.prism.test.ts}`.
- Modified: `apps/mobile-field/src/features/missions/{components/MissionActions.tsx,format.ts,index.ts,screens/MissionDetailScreen.tsx}`, `apps/mobile-field/src/features/notifications/index.ts` (exports `useDayTime`), `apps/mobile-field/src/features/auth/components/AuthGate.tsx` (stack screen); `packages/i18n/src/locales/{ar,en}.ts`; `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval, not made): `feat(i18n): mobile field action report strings [FR-033,NFR-022]`, `feat(mobile-field): field action report text and list [FR-033,NFR-013]`. Tell Track A about the `packages/i18n` change, together with S7-G7.

## 2026-12-07 — S7 mobile P4 (continued): photo attachment (FR-033, D-23, NFR-022) (uncommitted)

- The owner allowed the install ("Yes, install it"). `pnpm add expo-image-picker@~57.0.22` in `apps/mobile-field` installed **57.0.22**, the SDK 57 `bundledNativeModules.json` version and the same as mobile-citizen. `pnpm-lock.yaml` gained only the field importer entry (3 lines; the package was already locked for citizen). No other package added or changed.
- S6 unchanged: suspended at P3; RT-G1, RT-G2, RT-G3, N-G7 open. No realtime and no polling added.

### Built

- `app.json`: `expo-image-picker` plugin with `photosPermission` text, `cameraPermission: false`, `microphonePermission: false`.
- `src/services/image-picker.ts` (`pickImage`): `launchImageLibraryAsync` with `mediaTypes: ['images']`, `exif: false` (D-23), one image, no editing, iOS compatible representation (JPEG over HEIC), `quality: 1` (no compression). Results: `picked` (uri, name from `fileName` or the URI, MIME from the platform or the extension, size or null), `canceled` (also for an empty answer), `failed` (picker could not open, e.g. photo access refused). Same pattern as citizen P0/S3: no runtime permission request (the system picker needs none on Android 13+ / iOS 14+). No file-system read (no `expo-file-system` in this app), so an unreported size stays null.
- `features/missions/actionAttachment.ts`: owner Q11 limits until S7-G7: jpeg/png/webp, ≤ 10 MB (exactly 10 MB accepted); unknown size is not refused on the client (the server is authoritative, 422). `formatMb` → "1.8".
- `components/ActionAttachmentField.tsx` (design 06): label "One attachment (optional)"; with a photo: image tile, file name, size ("1.8 MB", hidden when unknown), red trash button "Remove attachment"; without: outlined "Add a photo" (no design). Picker refusals, wrong type/size and the server's 422 on `attachment` show under it. While sending, the photo cannot be removed or replaced.
- `FieldActionForm`: the accepted photo is sent with the report as the contract part `attachment` (`{ uri, name, type }`); a picked photo is only local until the server's 201. `useSubmitFieldAction` now reports upload progress ("Sending… 40%" in the bottom bar, no design). A failed upload keeps text and photo and shows the cause; pressing Send again resends both (never automatically).
- `packages/ui/src/icons.ts`: `Trash2` added to the Lucide re-exports (Track B package, one line).
- `packages/i18n` (append only, ar + en, 0 lines removed): `mobile.missions.action.{attachment,addPhoto,removeAttachment,sizeMb,imageType,imageSize,pickFailed,sending}`. "Add a photo", the picker messages and the progress have no design.
- `test/setup.ts`: `expo-image-picker` mock (each test sets its answer).
- `docs/engineering/VERSIONS.md`: row "expo-image-picker (mobile-field)" (plan P4 DoD).

### Classification (update of the P4 table)

| Requirement | Class | Status |
|---|---|---|
| Photo pick + preview | Prism-Ready (device API, mocked in Jest) | Done in Jest; device picker not run (no EAS dev build) |
| Photo upload with the report | Prism-Ready with Limitations | Done (Jest multipart parts; Prism 201 with a JPEG part, P4 smoke). Server MIME/size limits still unknown (S7-G7) |

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/missions.actions.test.tsx --forceExit` (in `apps/mobile-field`) after adding 19 attachment tests and the picker mock | 19 failed (no strings/plugin/UI yet), 37 earlier passed |
| Green | same | 56/56 |
| Mutation | `exif: true`; size limit ×1000; photo left out of the request | 1, 1 and 3 tests fail respectively; files restored and byte-compared |
| Jest (field + Prism) | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 16 suites passed, 1 skipped; 201 passed, 4 skipped (opt-in real API) |
| Citizen Jest + Prism (regression) | same in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8 (parity); 55 passed, 16 skipped |
| TypeScript | `pnpm --filter mobile-field typecheck`, `mobile-citizen`, `@istigaba/i18n`, `@istigaba/ui` | field first exit 1: two test fixtures set optional picker fields to `undefined` under `exactOptionalPropertyTypes`; the test's `Asset` type now allows it → exit 0; others exit 0 |
| ESLint | `pnpm exec eslint apps/mobile-field packages/i18n packages/ui`; `pnpm lint` | exit 0; exit 0 |
| Prettier | `pnpm exec prettier --write` on touched paths, then `--check` (also in `pnpm lint`) | 4 files reformatted (all created in P4); exit 0 |
| Traceability | `pnpm traceability` | exit 0; FR-033 → `missions.actions.test.tsx`, `missions.actions.prism.test.ts` |

- `@istigaba/ui` has no test script; its typecheck passes with `Trash2`.
- Emulator / device: **not verified** (EAS dev build needed): the real picker, its permission behaviour on Android < 13, and the visual match with 06 in RTL/LTR × Light/Dark are left for P8a.

### Open

- Track A: **S7-G7** (attachment MIME/size, `action_taken` max length, rate-limit value), S7-G2, S7-G9, S7-G10, S7-G11. RT-G1..G3 and N-G7 (S6) unchanged.
- P4 status: **complete on Jest and Prism** (text report, photo attachment, action list, design-07 elements); device run and real API pending (P8a/P8b). Next by the plan: P5a.

### Files (this part)

- Created: `apps/mobile-field/src/services/image-picker.ts`, `apps/mobile-field/src/features/missions/{actionAttachment.ts,components/ActionAttachmentField.tsx}`.
- Modified: `apps/mobile-field/{package.json,app.json}`, `pnpm-lock.yaml`, `apps/mobile-field/src/features/missions/{components/FieldActionForm.tsx,hooks/useFieldActions.ts}`, `apps/mobile-field/test/{missions.actions.test.tsx,setup.ts}`, `packages/ui/src/icons.ts`, `packages/i18n/src/locales/{ar,en}.ts`, `docs/engineering/VERSIONS.md`, `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval, not made): `build(mobile-field): add expo-image-picker for field action photos [FR-033]` (package.json, lockfile, app.json, VERSIONS.md), `feat(i18n): mobile field action report strings [FR-033,NFR-022]`, `feat(mobile-field): field action report with photo and list [FR-033,NFR-013]` (incl. `packages/ui` icon). Tell Track A about the `packages/i18n` change and S7-G7.

## 2026-12-07 — S7 mobile P5a: Unit screen, availability and unit location (FR-021, D-21, D-32, NFR-013, NFR-022) (uncommitted)

- Repo: `main` = `origin/main` at `69523fc` (0 ahead / 0 behind after `git fetch`), clean tree before the session. The 13 commits since the last Track A sync point `fd3c083` are all Track B's own (mobile i18n keys, field app, the P4 lockfile change): no `/sync-track-a` run was needed.
- Package: `expo-location` was **approved** in P0 (plan §9, owner Q2) but not yet installed in `mobile-field` (only in citizen). The owner allowed the install in this session ("Install it"). `pnpm add expo-location@~57.0.24` in `apps/mobile-field` installed **57.0.24**, the SDK 57 version and the same as mobile-citizen; `pnpm-lock.yaml` gained only the field importer entry (3 lines). No other package added or changed.
- S6 unchanged: suspended at P3; RT-G1, RT-G2, RT-G3, N-G7 open. No realtime, no polling, no fixed data added.

### Contract used (openapi.yaml)

- One operation: `updateMyFieldUnit` `PATCH /field/unit` (Field Unit Representative, `field_unit.update_own`, own unit only). Body `UpdateFieldUnitRequest`: `availability` (`UnitAvailability`: `available` | `busy` | `offline`) and/or `location` (`GeoPoint` `{latitude −90..90, longitude −180..180}`), `minProperties: 1`, `additionalProperties: false`. 200 `FieldUnit` (`id`, `name`, `unit_type`, `availability`, `location` | null, `location_updated_at` | null). Errors in the contract: 400, 401, 403, 422, 500 (no 409; no 429 although the server limit is 10/min, apps/api/CLAUDE.md).
- Availability and location are **two separate calls** in this app: the contract allows either field alone and ties neither to the other (D-21: no automatic availability). No field such as `accuracy`, `heading`, `speed` or a timestamp is sent.
- No field-audience read of the unit exists (**S7-G1**, open).

### Built

- `app.json`: `expo-location` plugin with `locationWhenInUsePermission` only (no background, no foreground service, D-32).
- `src/services/location.ts` (citizen P0/S3 pattern, apps cannot share code): foreground permission read/request (`granted` / `undetermined` / `denied` / `blocked`), one balanced fix with a 15 s timeout, **only a valid WGS-84 point is returned** (NaN / out of range → `unavailable`), `silent` fixes never open the system settings dialog, `openAppSettings`, and `createForegroundUpdates` (60 s, never asks for the permission, a rejected tick is skipped, no burst on resume, a fix in progress is dropped after `stop`). Nothing is logged.
- `features/unit/api/unit.api.ts`: `unitApi.update(body)` → `PATCH /field/unit` through `@istigaba/api-client`.
- `features/unit/hooks/useUnit.ts`:
  - `['unit','self']` cache with `queryFn: skipToken`: it never fetches; it holds only a 200 `FieldUnit` the server returned to a PATCH of this session; memory only, removed on sign-out.
  - Out-of-order answers: each PATCH takes a ticket; an older answer never replaces a newer one (an earlier "busy" tick cannot override a later "offline").
  - `useSetAvailability`: `PATCH {availability}`, `retry: false`, double-press guard, pressing the confirmed value sends nothing; no optimistic update.
  - `useUpdateLocationNow`: permission (asked here, the user pressed the button) → one fix → `PATCH {location}`; phases `locating` / `sending`; errors `denied` / `blocked` / `unavailable` / `timeout` / API.
  - `useSendUnitLocation`: one silent send after a confirmed transition, only with a permission already granted; failures dropped.
- `features/unit/hooks/useUnitLocationUpdates.ts` + `components/UnitLocationUpdates.tsx`, mounted in `app/(tabs)/_layout.tsx`: every 60 s while the app is active **and** the last server-confirmed availability is `available` or `busy`. Unknown availability (S7-G1) → the sender does not run ("on duty" is never guessed). Stops on background, on `offline`, on sign-out (unit state forgotten). A 429/network tick is skipped silently.
- `features/missions/hooks/useMissionTransition.ts`: after a 200 transition calls `useSendUnitLocation()` (plan P3/Q10); a failed transition sends nothing; a failed location send never touches the transition result.
- `features/unit/screens/UnitScreen.tsx` (design 09): navy app bar; unit card (generic `Shield` tile, name, type from `/me`; **no availability chip**, Q9/P5b); `AvailabilityPicker` radio cards Available / Busy / Offline (dot from `avail-*-solid` tokens + label + description + radio mark + `accessibilityState`; never colour only); unknown-state notice while nothing is confirmed; pending card says "Saving…" and every card is locked; failure callout "The availability was not changed" + localized cause, previous confirmed selection kept; `UnitLocationCard` ("Unit location · updated HH:MM" and coordinates **from the server's answer only**, else the instruction line; "Update location now" busy while locating/sending; denied → message + "Try again"; blocked → message + "Open settings"; no fix / timeout → message; send failure → "The location was not sent" + cause); map note.
- `packages/i18n` (append only inside `mobile.unit`, ar + en, 0 lines removed): `availabilityTitle`, `availability.*`, `availabilityHint.*`, `availabilityUnknown`, `saving`, `availabilityFailed`, `locationTitle`, `locationUpdated`, `locationNotSent`, `updateLocation`, `locating`, `sendingLocation`, `locationFailed`, `locationDenied`, `locationBlocked`, `locationUnavailable`, `locationTimeout`, `mapNote`. Reused: `common:retry`, `mobile:permissions.openSettings`, `errors:*`. The P1 key `mobile.unit.notYet` is left in place (no longer shown; existing keys are never removed by Track B).
- `docs/engineering/VERSIONS.md`: row "expo-location (mobile-field)" (plan P5a DoD).

### S7-G1 and P5b (still open)

- Not built, on purpose: any read of the unit's state on mount, focus, foreground or through a hook/effect; a preselected availability on open; the header/unit-card availability chip (designs 02/09); "on duty" after a restart.
- Effect in P5a: every launch starts with no selected availability and no known location, and the periodic sender stays off until the representative sets an availability (or until any PATCH answer in this session carries one). The selected card and the location line are always a server answer of this session, never a default, mock or stored value.
- Documented behaviour: a `PATCH {location}` answer also carries `availability`; it is kept as the last known state (plan P5a: "the 200 FieldUnit is kept … as the last known state"). This is not a read of the state and does not close S7-G1.
- P5b (after Track A answers S7-G1 and regenerates `packages/api-types`): read the unit's availability/location/`location_updated_at` from the agreed source, preselect the radio, show the chip on 02/09, and use the read value for "on duty".

### Classification

| Requirement | Contract / source | Class | Status |
|---|---|---|---|
| Set availability | `updateMyFieldUnit {availability}` → `FieldUnit` | Prism-Ready | Done (Jest + Prism) |
| Send current location | `updateMyFieldUnit {location}` (`GeoPoint`) | Prism-Ready with Limitations (real GPS only on a device) | Done (Jest + Prism) |
| Location permission | `expo-location` foreground (plan §9, Q10) | Prism-Ready (device API, mocked in Jest) | Done in Jest; device not run |
| Periodic send while on duty | Q10, CLAUDE.md | Prism-Ready with Limitations ("on duty" known only after a PATCH answer, S7-G1) | Done in Jest |
| Send after each transition | plan P3/P5a, Q10 | Prism-Ready | Done in Jest |
| Initial availability / chip | none for the field audience | **Track A Dependent (S7-G1)** | Not built (P5b) |
| Ops map shows the unit | `field_unit.updated` (ops) | Realtime Dependent / Track A (web-ops) | Out of mobile scope |
| Backend | `/field/unit` | Track A Dependent (S7-G9) | Prism only |

### No design, needs review

- Unknown-state notice, "Saving…" card, availability failure callout, location busy lines, permission denied/blocked, no fix, timeout, send failure. No map tile (MapLibre waits for an EAS dev build).

### Differences from page 09

- No availability chip on the unit card (Q9, S7-G1); no radio selected on open; generic `Shield` tile instead of the flame (no type → icon list); no map tile.

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `PRISM_URL=http://127.0.0.1:4010 npx jest test/unit.test.tsx test/unit.prism.test.ts --forceExit` (in `apps/mobile-field`), before any code | both suites failed at load: `Cannot find module '../src/services/location'` / `…/features/unit/api/unit.api` |
| Green | same command | 46/46 + 10/10, three runs in a row. Test-side fixes on the way: `await` on RNTL 14 `fireEvent`/`renderHook`; the radio name matched the Offline description ("…كوحدة متاحة"), now anchored to the label; a stateful permission mock (a granted request is what later checks return); remount through `rerender` instead of a manual `unmount` + new render; waiting for the "Saving…" re-render |
| Mutation | default availability `'available'`; ticket order check removed; sender not gated by on-duty; no send after transition; no point validation | 7, 1, 4, 2 and 1 tests fail respectively; files restored and byte-compared |
| Jest (field + Prism) | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | first run: 1 failure, P1's `missions.list.test.tsx` asserted the interim `notYet` notice that P5a replaces → test updated to the P5a screen, still asserting no request on open (S7-G1). Then 18 suites passed, 1 skipped; 257 passed, 4 skipped (opt-in real API). Rerun after formatting: same |
| Prism smoke | `test/unit.prism.test.ts` against `pnpm mock:api` (4010, already running) | 10/10: `{availability}` ×3 and `{location}` → `FieldUnit`; `{}` → 422 (minProperties); extra `accuracy` → 422; `on_duty` → 422; latitude 91 → 422; `Prefer: code=401/403` → `ApiError` |
| Citizen Jest + Prism (regression) | same command in `apps/mobile-citizen` | 35 suites passed, 1 skipped; 361 passed, 8 skipped (unchanged) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8 (parity); 55 passed, 16 skipped |
| TypeScript | `pnpm --filter mobile-field typecheck`, `mobile-citizen`, `@istigaba/i18n` | field first exit 2: a test helper passed `null` to `renderApp` → fragment; then exit 0; others exit 0 |
| ESLint | `pnpm exec eslint apps/mobile-field packages/i18n`; `pnpm lint` | exit 0; exit 0 |
| Prettier | `pnpm exec prettier --check <touched paths>` | first run: 6 files flagged (5 created in P5a + the tab layout re-indented by the fragment); after `--write` on those: exit 0 |
| Traceability | `pnpm traceability` | exit 0; FR-021 → `unit.test.tsx`, `unit.prism.test.ts`, `missions.list.test.tsx`; FR-032 and NFR-013/NFR-022 → `unit.test.tsx` |

- Privacy (NFR-013) in Jest: coordinates never reach `console.*` nor AsyncStorage; the unit state stays in memory and is removed on sign-out. Greps: no `GET /field/unit`, no `listFieldUnits`, no background/watch location API, no `console.*` in the new code.
- Emulator / device: **not verified** (EAS dev build needed): real GPS fixes, the permission prompts, and the visual match with 09 in RTL/LTR × Light/Dark are left for P8a. Jest covers ar/en strings and the light/dark availability tokens.

### Open

- Track A: **S7-G1** (field read of the own unit; P5b), S7-G9 (backend), and the other S7 gaps unchanged. RT-G1..G3 and N-G7 (S6) unchanged.
- P5a status: **complete on Jest and Prism** within its scope (availability, location now, periodic and after-transition sends, permissions); the initial state is P5b (S7-G1). Device run and real API pending (P8a/P8b). Next by the plan: P8a, or P5b when S7-G1 is answered.

### Files

- Created: `apps/mobile-field/src/services/location.ts`; `apps/mobile-field/src/features/unit/{api/unit.api.ts,hooks/useUnit.ts,hooks/useUnitLocationUpdates.ts,components/AvailabilityPicker.tsx,components/UnitLocationCard.tsx,components/UnitLocationUpdates.tsx}`; `apps/mobile-field/test/{unit.test.tsx,unit.prism.test.ts}`.
- Modified: `apps/mobile-field/{package.json,app.json}`, `pnpm-lock.yaml`, `apps/mobile-field/app/(tabs)/_layout.tsx`, `apps/mobile-field/src/features/unit/{index.ts,screens/UnitScreen.tsx}`, `apps/mobile-field/src/features/missions/hooks/useMissionTransition.ts`, `apps/mobile-field/test/{setup.ts,missions.list.test.tsx}`, `packages/i18n/src/locales/{ar,en}.ts`, `docs/engineering/VERSIONS.md`, `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval, not made): `build(mobile-field): add expo-location for unit location [FR-021]` (package.json, lockfile, app.json, VERSIONS.md), `feat(i18n): mobile unit availability and location strings [FR-021,NFR-022]`, `feat(mobile-field): unit availability and location [FR-021,FR-032,NFR-013]`. Tell Track A about the `packages/i18n` change, together with S7-G1.

## 2026-12-07 — S7 mobile P6: notification → mission (FR-011, FR-031, owner Q12; N-G4 open) (uncommitted)

- Repo: before the session `main` was 5 commits behind `origin/main` (Track A: `6b8590a` named Prism examples on `GET /me`, `00854aa` ESLint ignores `.claude/worktrees/**`, `fe61549` S2 docs, `6fe675c` web-admin, `373940b` AGENTS.md). Fast-forwarded with `git pull --rebase origin main`; clean tree, no local changes.
- `/sync-track-a` (baseline `fd3c083` → `373940b`): the only contract change is two named examples on `getCurrentUser` 200 (default `citizen`). Prism already answered `Citizen` before (first `RoleName` value), so the field role check behaves the same; no Track B change. Checks green (typecheck citizen/field/ui/mobile-auth/api-client, Jest citizen/field/mobile-auth/i18n, ESLint, Prettier); baseline marked at `373940b`.
- CI gate for `039f85c`: workflow `CI` run 47856896772 (push, attempt 1, 2026-12-07 15:40–15:44Z) `success`; its four jobs (Secret scan, JS, API, AI service) `success`. Read through the public GitHub REST API (`gh` is not installed). Not checked for `373940b`.
- Scope check: the session request named "Account / edit profile" as P6; the approved plan's P6 is "Notification → mission, cancellation icon" and the account screens were done in S1. The owner chose **P6 per the plan**.
- S6 unchanged: suspended at P3; RT-G1, RT-G2, RT-G3, N-G7 open. No realtime, no polling.

### Contract used

- `Notification` has `report_id` (nullable), no `assignment_id` (**N-G4 open**). A cancellation is also type `assignment` (D-22b).
- `listFieldAssignments` `GET /field/assignments` (Field Unit Representative, `assignment.view_own`, x-ownership: the caller's unit only): `active=true` = not cancelled and not mission_completed; no filter = every assignment of the unit; `per_page` ≤ 100; `FieldAssignmentSummary.report_id`, `assigned_at`. `active=false` is not defined (S7-G3), so it is not used.

### Built (owner Q12 fallback)

- `features/missions/findMission.ts` (`findMissionForReport`, exported through `missions/index.ts`): searches the unit's active assignments, then the unit's full list (history), for the notification's `report_id`; the newest `assigned_at` wins; `per_page=100`, at most 5 pages per list (a bound chosen here, no contract value). Errors propagate. Nothing is cached or stored; the detail screen loads the mission and already handles a 404 (P2).
- `features/notifications/screens/NotificationsScreen.tsx`: a tap still marks read (optimistic, unchanged). An `assignment` row with a `report_id` starts the lookup: match → `router.push('/missions/[assignmentId]')` with the id the unit's own list returned; no match → the S6 notice (`notOpenable`). Other types and a missing `report_id` → the notice, no request. One lookup at a time ("Opening the mission…"); failure → "The mission could not be opened" + the localized cause, nothing opened, the next tap retries; nothing opens after the screen unmounts. A new mission and a cancellation both open their mission (the cancelled view exists since P2).
- Cancellation icon: unchanged, the document icon for every `assignment` (plan P6; no distinguishing field).
- `packages/i18n` (append only, `mobile.notifications`, ar + en): `opening`, `openFailed`.
- The new import notifications → missions closes a cycle through the two `index.ts` files (missions already imports `textDirection`/`useDayTime` from notifications); bindings are read at render/call time, ESLint passes.

### Classification

| Requirement | Contract / source | Class | Status |
|---|---|---|---|
| Open a mission from an `assignment` notification | Q12: `report_id` → `listFieldAssignments` | Prism-Ready with Limitations (Prism rows are generated, never a match) | Done (Jest + Prism smoke) |
| Open by `assignment_id` | N-G4 | Needs Confirmation / Track A Dependent | Open |
| Cancellation icon | N-G4 | Needs Confirmation | Document icon kept |
| Live new/cancelled missions | P7 | Realtime Dependent | Not touched |
| Backend | `/field/*`, `/me/notifications` | Track A Dependent (S7-G9, N-G5) | Prism only |

### No design, needs review

- "Opening the mission…" info callout and the "could not be opened" error callout (same `FormMessage` styles as the S6 notice).

### Verification

| Check | Command | Result |
|---|---|---|
| Tests first (red) | `npx jest test/notifications.test.tsx --forceExit` (in `apps/mobile-field`), before any code | 9 failed, 22 passed (`findMissionForReport` missing, keys missing) |
| Green | same command | 31/31 (11 new P6 tests; the S6 tap test renamed: no match → notice) |
| Jest field | `pnpm --filter mobile-field test` | 14 suites passed, 6 skipped; 231 passed, 42 skipped |
| Jest field + Prism | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 19 suites passed, 1 skipped; 269 passed, 4 skipped (opt-in real API). Prism on 4010 was already running (not started in this session) |
| Prism smoke (new) | `test/notifications.open.prism.test.ts` | 1/1: `active=true, page=1, per_page=100`, then the unfiltered query, all 200 under `--errors` |
| Citizen Jest (regression) | `pnpm --filter mobile-citizen test` | 33 suites passed, 3 skipped; 353 passed, 16 skipped (unchanged) |
| i18n | `pnpm --filter @istigaba/i18n test` | 8/8 (parity) |
| TypeScript | `pnpm --filter mobile-field typecheck`, `mobile-citizen`, `@istigaba/i18n` | exit 0 |
| ESLint | `pnpm exec eslint apps/mobile-field packages/i18n/src/locales/{ar,en}.ts`; `pnpm lint` | exit 0; exit 0 |
| Prettier | `pnpm exec prettier --check <touched paths>` | first run: 3 new/edited files flagged; after `--write` on those: exit 0 |
| Traceability | `pnpm traceability` | exit 0; FR-011 and FR-031 → `notifications.test.tsx`; FR-031 → `notifications.open.prism.test.ts` |

- Emulator / device: **not verified** (EAS dev build needed, P8a).

### Open

- P6 status: **done on Jest and Prism with the Q12 fallback**; N-G4 (`assignment_id`, cancellation icon) still open: when Track A adds it, the lookup is replaced by a direct open. Real API pending (S7-G9, N-G5).
- Next by the plan: P8a; P5b after S7-G1; P7 after RT-G1..G3 and S6 P4.

### Files

- Created: `apps/mobile-field/src/features/missions/findMission.ts`, `apps/mobile-field/test/notifications.open.prism.test.ts`.
- Modified: `apps/mobile-field/src/features/missions/index.ts`, `apps/mobile-field/src/features/notifications/screens/NotificationsScreen.tsx`, `apps/mobile-field/test/notifications.test.tsx`, `packages/i18n/src/locales/{ar,en}.ts`, `docs/progress-mobile.md` (this entry).
- Proposed commits (on approval, not made): `feat(i18n): mobile notification open strings [FR-031,NFR-022]`, `feat(mobile-field): open mission from notification [FR-011,FR-031]`. Tell Track A about the `packages/i18n` change, together with N-G4.

## 2026-12-07 — S7 mobile P8a: Prism closure pass and emulator visual review (FR-011, FR-021, FR-031, NFR-022) — partial (uncommitted)

- Repo: `main` = `origin/main` at `854abbd` (0 ahead / 0 behind after `git fetch`), clean tree. The only commit after the Track A sync baseline `373940b` that is not Track B's own is `d10a8e4` (`apps/web-admin/.../AuditLogsPage.tsx`, one line); it touches no area `/sync-track-a` watches (contract, api-types, api-client, config, i18n), and `423bd67` (i18n) is Track B's own P6 commit. No `/sync-track-a` run was needed.
- CI gate for `854abbd`: workflow `CI` run **47893790077** (push, attempt 1, 2026-12-07 18:42–18:46Z) `success`; jobs Secret scan, JS (lint, typecheck, test, contract, builds), API (Pint, Larastan, Pest, schema drift), AI service: all `success`. It was `in_progress` when first read and was waited for before any P8a work. Read through the public GitHub REST API (`gh` is not installed). It is the only run for this SHA.
- S6 unchanged: suspended at P3; RT-G1, RT-G2, RT-G3, N-G7 open. Prism cannot emit events; nothing here checks realtime. No realtime, polling or fixed data added to the app.
- No app code, package, contract, `.env` or shared file changed in P8a.

### Gates (plan P8a)

| Check | Command | Result |
|---|---|---|
| Jest field + Prism | `PRISM_URL=http://127.0.0.1:4010 npx jest --forceExit` (in `apps/mobile-field`) | 19 suites passed, 1 skipped; 269 passed, 4 skipped (opt-in real API) |
| Jest citizen (regression) | `npx jest --forceExit` (in `apps/mobile-citizen`) | 33 suites passed, 3 skipped; 353 passed, 16 skipped (same as P6) |
| i18n / mobile-auth | `pnpm --filter @istigaba/i18n test`; `pnpm --filter @istigaba/mobile-auth test` | 8/8; 55 passed, 16 skipped |
| TypeScript | `pnpm --filter mobile-field typecheck`; `pnpm --filter mobile-citizen typecheck` | exit 0; exit 0 |
| Lint | `pnpm lint` | exit 0 |
| Traceability | `pnpm traceability` | exit 0; FR-011, FR-021, FR-031, FR-032, FR-033 listed with the field test files |

### Prism (4010)

- A Prism process was already listening on 127.0.0.1:4010 with the project command (`prism mock docs/api/openapi.yaml --host 127.0.0.1 --port 4010 --errors`, `@stoplight/prism-cli` 5.16.0). It was started before `6b8590a` changed `openapi.yaml`; stopping it was not allowed in this session. It serves the current spec: `GET /me` answers the named example `citizen` ("Mock Citizen"), which exists only from `6b8590a` on.
- **Finding 1 (blocks the field app on plain Prism):** `GET /me` answers `role: Citizen` (default example; the contract has no Field Unit Representative example). On the device, sign-in on Prism ends with "This account cannot be used in this application." (`allowedRole`), so no P1–P6 screen can be reached by normal navigation.
- **Finding 2 (S7-G2, still open):** `GET /field/assignments/{id}` answers **500** `VIOLATIONS` ("Response body must have required property 'assigned_at'"): the `getFieldAssignment` 200 example is incomplete and `--errors` rejects it. Pages 03, 04, 05, 07 (detail) and 06 (the action form loads the mission through `useMission`) cannot be shown on Prism.

### Dev build and launch

- `eas-cli` is not installed and there is no `eas.json`; the owner chose a **local dev build** instead of EAS: `npx expo run:android --no-bundler --device Pixel_8` in `apps/mobile-field` with `EXPO_PUBLIC_API_TARGET=mock`. It generates the git-ignored `apps/mobile-field/android/` (prebuild: "package.json no changes"; `git status` clean). Same dev client as the EAS development profile, built on this machine.
- Two local build failures before success, both environment only:
  1. Android Studio's JBR is JDK 25.0.3: `react-native-worklets` / `react-native-screens` `configureCMakeDebug` failed with only "WARNING: A restricted method in java.lang.System has been called" (prefab under JDK 24+). Fixed by `JAVA_HOME` = the Temurin 17.0.21.1 already in `~/.gradle/jdks` (no download).
  2. `buildCMakeDebug` failed with "ninja: manifest 'build.ninja' still dirty after 100 tries": `.cxx` paths reach 278 characters and the SDK CMake 3.22.1 ships ninja 1.10.2 (not long-path aware; `LongPathsEnabled` is already 1). Fixed by `cmake.dir=C\:/Users/User/AppData/Local/Android/Sdk/cmake/4.1.2` (ninja 1.12.1) in the git-ignored `android/local.properties`.
- Result: `BUILD SUCCESSFUL in 24m 21s`, `app-debug.apk` installed (`example.istigaba.field` 0.1.0) and opened. Expo SDK 57.0.34, RN 0.86.3.
- Emulator: `Pixel_8` AVD, Android 17 (API 37), 1080 × 2400 at 420 dpi, emulator 37.2.12.0. Metro on 8081 through `adb reverse`; the app bundle loaded (4288 modules) and rendered the sign-in screen with the "API: Prism mock" badge. No JS error and no fatal exception in logcat during the pass. Metro warns about the known missions ↔ notifications `index.ts` require cycle (P6 note).
- The app's own start script was used first (`pnpm --filter mobile-field start:mock`); the review run used `npx expo start --dev-client --port 8081 --clear` with the variables below as process environment (no `.env` edit), because `start:mock` cannot override the mock URL.

### Test double for `/me` (owner decision, same pattern as citizen S5 P5)

- Owner chose: a logging proxy in the session scratchpad on 127.0.0.1:4020 that forwards **every** request to Prism 4010 unchanged and replaces only the body of a 200 `GET /me` with a schema-valid `CurrentUser`: `role: Field Unit Representative`, `field_unit {id: 3, name: "Mazzeh Fire Unit 3", unit_type: "Civil Defence"}` (names taken from design 02/09 for comparison), `permissions` = the seeded role codes (`assignment.view_own`, `mission.update`, `field_unit.update_own`). Metro: `EXPO_PUBLIC_API_TARGET=mock EXPO_PUBLIC_MOCK_API_BASE_URL=http://10.0.2.2:4020`.
- The proxy logged method, path and status only (never headers, tokens or bodies): 41 lines; `POST /auth/login` 200, `POST /auth/refresh` 200 (after the language reload), `GET /me` 200 swapped ×9, `GET /field/assignments` 200, `GET /me/notifications` 200, `GET /field/assignments/{id}` 500 ×10 (S7-G2, one retry per open). This is a test double, not backend behaviour, and it closes no gap.
- Sign-in used test values only (`field.rep@example.test`, a dummy password) against Prism on localhost.

### Screen inventory (P1–P6) and what could be reviewed

| Screen (phase) | Design | Route / how reached | Reviewable on Prism + `/me` double |
|---|---|---|---|
| Missions, Active (P1) | 02 | Missions tab | Yes (one generated row) |
| Missions, History (P1, Q6) | 08 | History segment | Only the disabled state "Mission history is not available yet." (Q6); page 08 data not built |
| Mission detail assigned / en route / on site / completed (P2, P3) | 03, 04, 05, 07 | tap a card | **No**: Prism 500 (S7-G2); only the error state (no design) |
| Field action report (P4) | 06 | detail → "Add field action report" | **No**: needs the detail (S7-G2) |
| Unit (P5a) | 09 | Unit tab | Yes (no availability selected, S7-G1) |
| Notifications + open mission (S6 P3, P6) | 10 | Notifications tab | Yes (one generated row); the P6 lookup cannot match on Prism (generated ids) |

### Visual review (ar/en × Light/Dark; language and theme changed in Account → Language / Appearance)

| Screen | ar Light | ar Dark | en Light | en Dark | Result |
|---|---|---|---|---|---|
| 02 Missions, Active | difference found | difference found | difference found | difference found | Complete with documented differences |
| 08 History (disabled state only) | not applicable to page 08 | not applicable | not applicable | not applicable | State checked in all 4; page 08 not comparable (Q6, S7-G3) |
| 03/04/05/07 Mission detail | blocked | blocked | blocked | blocked | Not verified (S7-G2); error state rendered correctly in all 4 (no design) |
| 06 Field action report | blocked | blocked | blocked | blocked | Not verified (S7-G2) |
| 09 Unit | difference found | difference found | difference found | difference found | Complete with documented (known) differences |
| 10 Notifications | difference found | difference found | difference found | difference found | Complete with documented differences |

- RTL/LTR: Arabic mirrors correctly (headers, cards, chips, segmented control order, radio side, tab order Missions → Account right to left, back arrow pointing right); English is LTR. Dates and numbers keep their order in Arabic ("أسندت 24 آب 2019 14:15", "#5ED7905A"). No clipped or overlapping text found in any of the 4 combinations. Dark mode uses the dark tokens throughout (navy surfaces, light-blue active segment/tab, readable secondary text); no light-only colour left.
- Reduced motion (animator/transition/window scales 0, then restored to 1): 02, 09, 10 in ar Dark render the same; no hang. Only static screens were reachable, so motion-dependent behaviour is not covered.

### Differences and findings

| # | Screen | Combination | Finding | Class | Evidence |
|---|---|---|---|---|---|
| 1 | Header 02, unit card 09 | all | No availability chip; no radio preselected on 09 | Known (Q9, S7-G1) | `02-missions-*`, `09-unit-*` |
| 2 | 02 | all | History segment disabled + notice instead of page 08 | Known (Q6, S7-G3) | `08-history-*` |
| 3 | 02 | all | "Active (0)" while one card is listed: Prism `meta.total` = 0 | Prism artifact | `02-missions-*` |
| 4 | 02, 10 | all | "string" texts, 2019 dates (no "today" form), `Severity: Low` only | Prism artifact | all |
| 5 | 02 | all | Severity chip has an icon; page 02 chips have none | Intended (DESIGN_TOKENS §5.9, never colour only) | `02-missions-*` vs `design/02-missions.*` |
| 6 | Tab bar | en only | Fourth tab reads "My account"; pages 02/09/10 (en) read "Account". Arabic "حسابي" matches | Confirmed difference (copy) | `02-missions-en-light` vs `design/02-missions.en.png` |
| 7 | 10 | all | "Mark all read" is dimmed and not underlined (page 10 underlined); Prism `unread_count` = 0 | Unresolved (probably the disabled state) | `10-notifications-*` |
| 8 | 02 | ar Dark | Active segment once showed "النشطة" without "(0)" right after the theme switch; present on the next visit | Unresolved, transient (count is undefined until the list answers) | `02-missions-ar-dark` |
| 9 | 09 | all | Generic shield tile, no map | Known (P5a; MapLibre deferred) | `09-unit-*` |
| 10 | Sign-in (S1, outside P1–P6) | en Light | Status-bar icons are white on the light background (low contrast) | Confirmed defect, out of P8a scope (not fixed) | `02-launch.png`, `03-after-login-en-light.png` |
| 11 | All tab screens | all | Dev-only "API: Prism mock" badge covers the Missions tab label (and in RTL part of the Unit tab) | Dev build overlay, not app UI | all |

- No fix was made in P8a (the plan does not ask for fixes).

### Evidence

- Screenshots (session scratchpad, not in the repo, as in S5 P5): `C:\Users\User\AppData\Local\Temp\claude\s\449234136300\scratchpad\p8a\` — `{02-missions,08-history,03-detail-error,09-unit,10-notifications,11-account}-{ar,en}-{light,dark}.png`, `*-ar-dark-reduced.png`, plus the launch/sign-in shots `00..05`. Proxy, its log and the adb helpers: `...\scratchpad\p8a-proxy\`. Design pages: `apps/mobile-field/design/02..10.{ar,en}.png`.

### Not completed

- Pages 03, 04, 05, 06, 07: **not verified** on the device (S7-G2: Prism 500 for `getFieldAssignment`). Needs Track A to fix the example (S7-G2), or the real backend (S7-G9).
- Page 08 data (history rows, cancelled note): not built (Q6 until S7-G3).
- On plain Prism (no double) the field app cannot pass sign-in: ask Track A for a Field Unit Representative `getCurrentUser` example (and how a mobile mock run selects it), to avoid the scratchpad double next time.
- EAS cloud build not run (no `eas-cli`/`eas.json`); the local dev build is the owner-approved substitute.

### Status

- P8a: **partial**. Gates green; local dev build built, installed and launched on the emulator; visual review complete in all 4 combinations for 02, 09, 10 (and the disabled History state), with the differences above; 03–07 not verified (S7-G2).
- S7 mobile: **open at P5b / P7** (P6 done with the Q12 fallback, N-G4 open); P8b after P5b, P7 and S7-G9. Never "complete" here.
- Open with Track A: S7-G1, S7-G2 (now also blocks the device review of 03–07), S7-G9, N-G4, the missing Field Unit Representative `/me` example; RT-G1..G3, N-G7 (S6) unchanged.

### Files

- Modified: `docs/progress-mobile.md` (this entry). No other tracked file changed. Generated, git-ignored: `apps/mobile-field/android/` (incl. `local.properties`).

## 2026-12-08 — S7 mobile P8a follow-up: Prism field `/me` example and device review of 03 (FR-002, FR-004, FR-011, FR-031, NFR-007, NFR-022) — partial (uncommitted)

### Sync

- Pulled main to `6993f90` (`fix(contract): correct field Prism examples`). Track A added the four mission-status examples and the `fieldUnitRepresentative` example on `GET /me`, and fixed S7-G2 on Prism. `getFieldAssignment` returns 200 with the `assigned` example. `/sync-track-a` checks are green and the baseline is marked at `6993f90`.
- Approved option (a) (CONTRACT_NOTES_TRACK_B.md "S7 P8a"): the field app sends `Prefer: example=fieldUnitRepresentative` on `GET /me` only, and only when the API target is `mock`.

### Change (Track B)

- `packages/mobile-auth/src/auth-api.ts`: `createAuthApi(api, application, meExample?)`. When `meExample` is given, only `me()` sends `Prefer: example=<name>`, as a per-request header. Shared `api-client` defaults are unchanged.
- `packages/mobile-auth/src/react.ts`: new option `MobileAuthOptions.apiTarget`. The role → example map (`Field Unit Representative` → `fieldUnitRepresentative`) applies only when `apiTarget === 'mock'`. Application-aware login and the 403 `account_not_allowed_for_application` handling are unchanged.
- `apps/mobile-field/src/lib/api.ts`: passes `apiTarget: apiTarget.target`. The citizen app is unchanged, because Prism's default example is the Citizen.
- Tests, written first (red, then green):
  - `packages/mobile-auth/test/mock-me-example.test.ts` (5): the header is sent on `GET /me` after sign-in and on session restore; it is not sent on login, refresh or PATCH `/me`; it is not sent on the `api` target, when no target is given, or by the citizen app.
  - `apps/mobile-field/test/api-me-example.test.ts` (2): the header is sent on the mock target and not on the real-API target.

### Gates (run)

- Typecheck: mobile-auth, mobile-field, mobile-citizen and ui are clean.
- mobile-auth: 63 passed, 16 skipped (opt-in live).
- Field Jest with `PRISM_URL=http://127.0.0.1:4010`: 271 passed, 4 skipped. Citizen Jest: 353 passed, 16 skipped.
- ESLint and Prettier on the four Track B paths: clean. `pnpm traceability`: exit 0.

### Device (emulator Pixel_8, dev client, `pnpm --filter mobile-field start:mock` → Prism `10.0.2.2:4010`, **no proxy**)

- Session restore, then sign-out (with confirmation), then sign-in with the Prism sample address: all pass the field role guard. The header shows Prism's field unit "دفاع مدني المزة 1". Account shows the field profile. No red-box errors.
- Page 03 (default `assigned`) reviewed in ar-dark, ar-light, en-light and en-dark: `03-detail-{ar,en}-{light,dark}.png`. Missions list re-captured as `02-missions-{ar-light,en-light,en-dark}-prism.png`.

| # | Screen | Combination | Difference | Classification |
|---|---|---|---|---|
| 1 | 03 | ar (both), en with Arabic data | Report reference shows `C41E77A2#` (the `#` on the wrong side); the source string is `… · #C41E77A2` (accessibility tree). Page 03 shows `#C41E77A2` | Confirmed defect (bidi: ID not isolated); also in `MissionCard`/`FieldActionForm`, which use the same pattern |
| 2 | 03 | ar | Coordinates show `36.2578 ,33.5061`; page 03 shows `33.5061, 36.2578`. English is correct | Confirmed defect (bidi: coordinates not isolated); `format.ts:104` and `UnitLocationCard.tsx:90` |
| 3 | 03 | all | No map tile; "Directions" is a full-width button under the address (page: overlaid on the map) | Known (S7-mobile §162: no map until MapLibre) |
| 4 | 03 | all | Timeline time 19:52 vs 22:52 on the page | Time zone of the example, not a difference |
| 5 | 03 | all | Dev-only Prism badge overlaps the footer note | Dev overlay |
| 6 | 02 | all | List rows still show schema placeholders (`string`) and "(0)" with one visible row: `listFieldAssignments` has no named example | Prism data, not UI |
| 7 | — | — | Metro warns of a require cycle `missions/index → MissionCard → notifications/index → NotificationsScreen → missions/index` | Warning only; unresolved |

- "Start moving · En route" on Prism does not advance the screen (stateless mock), as expected.
- No fix was made for the differences above (P8a records them; P8b is not started).

### Not completed

- Pages 04, 05, 07 (and 06, reachable only from `on_site`/`mission_completed`): **not verified on the device**. The app does not send `Prefer` on `GET /field/assignments/{id}`; per the Contract Notes those examples are for a direct QA request. A method for a visual review of these pages needs a decision (none chosen here).
- The two stale opt-in real-API assertions (field unit subtitle, citizen phone with LRM) are still unchanged; awaiting a decision.

### Status

- P8a: **partial** (02, 03, 09, 10 reviewed; 04–07 not verified).
- S7 mobile: still **open at P5b / P7**.
- S7-G2 is resolved on Prism by Track A. S7-G1, S7-G3, S7-G9 and N-G4 stay open. RT-G1..G3 and N-G7 (S6) are unchanged.
- Nothing committed or pushed.

### Files

- Modified: `packages/mobile-auth/src/auth-api.ts`, `packages/mobile-auth/src/react.ts`, `apps/mobile-field/src/lib/api.ts`, `docs/progress-mobile.md`.
- Added: `packages/mobile-auth/test/mock-me-example.test.ts`, `apps/mobile-field/test/api-me-example.test.ts`.
- Evidence (scratchpad, not in the repo): `C:\Users\User\AppData\Local\Temp\claude\s\449234136300\scratchpad\p8a\` (`03-detail-*`, `02-missions-*-prism`, `p8b-0*`).

## 2026-12-08 — S7 mobile P8a: device review of 04–07 through a detail proxy (FR-031, FR-032, FR-033, NFR-022) — partial (uncommitted)

### Method (owner-approved 2026-12-08: "Use detail proxy")

- Scratchpad double `p8a-proxy/detail-proxy.mjs` on `127.0.0.1:4020` (not in the repo). It forwards every request to Prism on 4010 unchanged. The only exception is `GET /field/assignments/{id}`, which gets `Prefer: example=<name>`; the name is read from `detail-example.txt` (`en_route`, `on_site`, `mission_completed`). The log records method, path, example and status only.
- No app code was changed for this. Metro ran `pnpm --filter mobile-field start:mock` with `EXPO_PUBLIC_MOCK_API_BASE_URL=http://10.0.2.2:4020` (environment only; no `.env` edit). `GET /me` still used the app's own Prism header.
- Capture scripts: `capture_detail.sh` (04, 05, 07) and `capture_form.sh` (06, opened from the `on_site` detail with "Add field action report").

### Result

| Page | ar-light | ar-dark | en-light | en-dark | Status |
|---|---|---|---|---|---|
| 04 En route | ✓ | ✓ | ✓ | ✓ | Defects found (#1, #2); otherwise matches except known items |
| 05 On site | ✓ | ✓ | ✓ | ✓ | Defects found (#1, #2); known button-colour gap |
| 06 Field action form (empty state) | ✓ | ✓ | ✓ | ✓ | Defect found (#1); page 06 shows the filled state |
| 07 Completed | ✓ | ✓ | ✓ | ✓ | Defect found (#1); action card not comparable (Prism data) |

Evidence: `04-en-route-*`, `05-on-site-*`, `06-form-*` and `07-completed-*` for `{ar,en}-{light,dark}`.

| # | Page | Combination | Difference | Classification |
|---|---|---|---|---|
| 1 | 04, 05, 06, 07 (and 03) | ar; en with Arabic data | Reference shows `0B9F2C4A#` instead of `#0B9F2C4A` | Confirmed defect (bidi; same as the 03 entry) |
| 2 | 04, 05 (and 03) | ar | Coordinates `36.2493 ,33.5024` instead of `33.5024, 36.2493` | Confirmed defect (bidi; same as the 03 entry) |
| 3 | 04, 05 | all | Voice tile reads "Voice note"/"تسجيل صوتي"; the page shows the duration `0:18` | Known (S7-mobile §167: voice duration excepted; no duration in the contract) |
| 4 | 04, 05 | all | No map tile; "Directions" is a full-width button | Known (§162) |
| 5 | 05 | all | "Mission completed" is the primary (navy / light-blue) button; page 05 draws it green | Known (`MissionActions.tsx:32`: no filled success-button token; Track A request) |
| 6 | 05 | all | Attachments block and the footnote are shown between/above the buttons; page 05 shows neither | Unresolved (page 05 may omit them for space) |
| 7 | 04 | all | Footnote "The reporter and the operations room are notified…" shown; page 04 has none (page 03 has it) | Unresolved (consistent across 03–05 in the app) |
| 8 | 07 | all | "No field action report yet." instead of the report card: Prism's `listFieldActions` row has a different `assignment_id`, and the app correctly shows only rows of this assignment | Prism data; the card needs a named `listFieldActions` example (Track A request) |
| 9 | 07 | all | Info note has no clock icon (the page has one) | Confirmed difference (minor) |
| 10 | 06 | all | Summary tile uses a document icon; page 06 shows a type icon (flame) | Confirmed difference (minor) |
| 11 | 06 | all | Empty form captured; page 06 shows the filled state (text and an attachment row) | Not compared (filled state needs the image picker; not exercised) |
| 12 | All | all | Times are 3 h earlier than the page (example `+03:00` shown in the emulator time zone) | Not a difference |

- No fixes were made (P8a records only; P8b is not started).

### Status

- P8a device review: pages 02, 03, 04, 05, 06 (empty state), 07, 09 and 10 are reviewed in all four combinations. 08 rows are not built (S7-G3). P8a is still **partial** until the differences above are triaged and the 06 filled state and 07 action card are seen.
- Requests for Track A (not sent; for the owner): a named `listFieldActions` example for assignment `…000b` (page 07 card); a filled success-button token (page 05).
- S7 mobile is still open at P5b / P7. S7-G1, S7-G3, S7-G9 and N-G4 stay open; RT-G1..G3 and N-G7 (S6) are unchanged. Nothing committed or pushed.

## 2026-12-08 — S1 follow-up: application-aware login verified against Laravel (FR-002, FR-003, FR-004, NFR-006, NFR-007) — verification only (uncommitted)

Source: `docs/plans/S1-application-login.md`, `docs/api/CONTRACT_NOTES_TRACK_B.md` § "S1 follow-up — Application-aware login" (Contract, Backend and Tested all marked). No Track B code changed.

### Sync

- `/sync-track-a`: baseline `6993f90` is still valid and nothing relevant landed since. The application-login commits (`a57758b`, `25b15b9`) were already before the baseline. Baseline not re-marked.
- Shared `packages/mobile-auth` changes (Track A, approved exception) reviewed: `createAuthApi` sends the fixed `application` (`mobile-citizen` / `mobile-field`, derived from `allowedRole`). `useLogin` turns 403 `account_not_allowed_for_application` into `RoleNotAllowedError` with `reason: 'roleNotAllowed'`, so both login screens keep showing the existing `SignOutNotice` (`errors:wrong_app_role`). The new code is in `FIELD_FOR_CODE` and maps to `errors:account_not_allowed_for_application`.

### Real API run

Laravel on `127.0.0.1:8010` against the disposable `istigaba_test` DB, served with Herd PHP 8.4. XAMPP PHP 8.2 on PATH fails Composer's platform check (`>= 8.4.1`), so the shared `api (test DB)` launch entry does not start on this machine. Demo accounts were seeded into `istigaba_test` only via `DemoSeeder` with a local, uncommitted password.

| Check | Result |
| --- | --- |
| `POST /auth/login` wrong role (Citizen→`mobile-field`, Field→`mobile-citizen`, Dispatcher→both) | 403 `account_not_allowed_for_application`, no `access_token`/`refresh_token`, `refresh_tokens` row count unchanged (11 → 11) |
| Deactivated field rep → `mobile-field` | 403 `account_deactivated`, no token fields |
| `@istigaba/mobile-auth` live integration (`API_URL`) | 12/12 passed, incl. "FR-004 the field app rejects the citizen before a session is issued": request sequence is only `/auth/login` (no `/me`, refresh or logout) |
| mobile-field live screens | 3/4. Citizen on field login shows `errors:wrong_app_role`. Field sign-in and logout pass. Profile unit-label assertion fails (below) |
| mobile-citizen live screens | 6/8. Register, consent, edit, password, logout and login pass. Phone assertion fails (below). `email_taken` failed only because repeated runs used up the register budget (5/hour/IP): the server returned 429 and the screen showed the localized retry message |

Live screen runs needed RNTL `asyncUtilTimeout` raised through a scratch `--setupFilesAfterEnv` file. Argon2id register on the single-threaded PHP server takes longer than the default 1 s `waitFor`. Repo unchanged.

### The two profile assertions

Neither is a regression or a fixture problem. Both are stale test assertions, present since the first commits (`e8d5945`, `c664e7e`, 2026-12-02). Neither component nor test has changed since, and the server returned the expected phone and `field_unit`.

- `apps/mobile-citizen/test/real-api.ui.test.tsx` expects `getByText(phone)`. `ProfileInfo` deliberately renders `LRM + phone` to keep `+963…` ordered in RTL. Fix: expect `` `‎${phone}` ``.
- `apps/mobile-field/test/real-api.ui.test.tsx` expects `` `${name} · ${unit_type}` `` in one text. `PreferencesSection` renders `name` as the row title and `` `${unit_type} · ${t('mobile:profile.unitAssignedByAdmin')}` `` as its subtitle. Fix: assert those two texts. The FR-004 test title "(server-side logout)" is stale too: no session is issued now.

### Gates

`mobile-auth` typecheck + test (63 passed, 16 opt-in skipped); `mobile-citizen` typecheck + test (353 passed, 16 skipped); `mobile-field` typecheck + test (233 passed, 42 skipped); `@istigaba/ui` typecheck; ESLint and Prettier on all Track B paths: all green.

### Fix applied (owner-approved, same session)

- `apps/mobile-citizen/test/real-api.ui.test.tsx`: the profile assertion now expects `` `‎${phone}` ``. A throwaway check signed in as the seeded citizen and rendered the real `ProfileScreen` against Laravel: the LRM-prefixed phone is found and the bare phone is not. The full citizen live suite was not rerun because the hourly register budget was still spent.
- `apps/mobile-field/test/real-api.ui.test.tsx`: the unit assertion now checks the row title (`name`) and subtitle (`` `${unit_type} · ${unitAssignedByAdmin}` ``) separately. The FR-004 test is renamed "(403, no session issued)" and also asserts there is no access token. The field live suite passed 4/4 against Laravel.
- Prettier, ESLint and typecheck for both apps passed.

### Next

- Rerun the citizen live suite once the register limit resets.
- Track A, FYI: `.claude/launch.json` `api (test DB)` calls bare `php`, which picks up an 8.2 PATH entry on this machine.

## 2026-12-08 — S3 A02 sync: published report contract checked against the mobile apps (FR-007, FR-008, FR-009, FR-010, NFR-022) — compatibility check only, M1 not complete (uncommitted)

### Sync

- Pulled `origin/main` and fast-forwarded `10fcbb3` → `14bb589c37b368eb7277de1346c96416879767d1`. The target revision is in HEAD.
- `/sync-track-a` (baseline `6993f90`, still valid) found 4 Track A commits (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`). Changed areas: contract, contract-docs, api-types, api-client, i18n, plans and progress. The lockfile and config did not change.
- Contract status, from Contract Notes "S3 A02": all six S3 report operations are contract-only. Their backend work is pending (A03–A10) and each operation still shows "Pending S3 route" on Laravel.

### Review

| Change | Mobile impact | Result |
| --- | --- | --- |
| `CreateManualReportMultipartRequest`: `location[latitude]`, `location[longitude]`, `is_anonymous` `"0"`/`"1"`, repeated `attachments[]`, max 5 | `reportsApi.createWithAttachments` already sends exactly these names (former S3 gap G1). It always sends `is_anonymous`, which the contract allows | Compatible, no change |
| JSON `is_anonymous` optional Boolean, default false | `toCreateRequest` sends a Boolean | Compatible |
| No automatic replay of `POST /me/reports` | Mutations use the TanStack default (no retry), and the shared client replays only after a 401 refresh | Compatible. A new test asserts a single POST after a 413 |
| `413 payload_too_large` | api-client catalog, i18n `errors.payload_too_large` (ar/en), Mobile Auth `FIELD_FOR_CODE` entry (owner-authorized Track A edit) and its test. `NewReportScreen` falls through to `setFormError(result.form)` | Compatible. A screen-level test was added |
| `422` with `errors.attachments.N` | `attachmentIndex()` already maps these to per-item errors | Compatible |
| `ReportStatusFilter`: comma-separated canonical, `open` query-only alias | `serializeQuery` sends `status=a,b`. The app expands "open" locally to `OPEN_STATUSES` and never sends the `open` literal, which is still valid | Compatible |
| `S3ReportQueryBadRequest` (`malformed_request`) / 422 query fixtures | `malformed_request` is already catalogued. The app builds no raw queries that could trigger it | Compatible |
| `OperationsReporter` discriminator removed | The Field app uses `FieldReporter`, which did not change. The Citizen app has no operations surface | No impact. Both typechecks pass |

### Files changed

- `apps/mobile-citizen/test/reports.test.tsx`: new test "FR-007 413 payload_too_large shows the localized form-level message and is not replayed (S3 A02)".

### Gates (all run this session)

- `@istigaba/mobile-auth`: typecheck green; test 64 passed, 16 opt-in skipped (includes "FR-007 maps report upload 413 to the localized form message").
- `mobile-citizen`: typecheck green. Report-focused suites (reports, attachments, attachment-limits, my-reports, voice-note): 60/60 passed. Full suite: 354 passed, 16 skipped.
- `mobile-field`: typecheck green. Full suite: 233 passed, 42 skipped. The first full run had a suite-level failure in `ui-primitives.test.tsx` with no failed assertion. That suite passed alone and in a second full run, so it was transient.
- `@istigaba/ui` typecheck, `@istigaba/api-client` typecheck, `@istigaba/i18n` test (8/8): green.
- ESLint and Prettier on all Track B paths: green.

### Prism (`pnpm mock:api`, 127.0.0.1:4010, published `openapi.yaml`)

- `reports.prism.test.ts` (`PRISM_URL` set): 4/4 passed. Covers `listReportTypes`, JSON `createManualReport`, `listMyReports` with a comma-separated status, and `getMyReport`.
- Direct probes:
  - `POST /me/reports` returned 201 for JSON, for JSON without `is_anonymous`, and for multipart with `location[...]`, `is_anonymous=1` and one `attachments[]` JPEG.
  - `Prefer: code=413` returned 413 with the `payload_too_large` body.
  - `GET /me/reports` with `example=ownReports` returned 200, and `status=assigned,received` returned 200.
  - `code=400, example=malformedPercentEscape` returned 400 `malformed_request`, and `code=422, example=unknownStatus` returned 422 with `errors.status`.
  - `GET /me/reports/{id}` with `example=anonymous` returned 200.
- Prism returns static examples: the omitted-anonymity branch still returns `is_anonymous: true`. The real default can only be verified on Laravel.

### Real Laravel

- Unreachable this session: neither 127.0.0.1:8000 nor :8010 accepted connections, and Laravel was not started.
- Contract Notes also say the S3 routes return 404 and the generic 413 currently renders `internal_error`. No S3 endpoint was exercised on Laravel.

### Open compatibility issues / decisions

1. **Voice-note duration rounding.** Resolved in the same session (owner decision below).
2. Runtime integration (both anonymity branches, attachment persistence, localized 413 envelope, Q7 parsing) is pending the Laravel S3 routes (A03–A10).
3. M1 is **not** complete: Laravel evidence is missing, and the Prism device pass for the S3 screens was not run this session.

### Baseline

Not marked: real-API evidence is pending. Mark manually with `pnpm sync:mark` once accepted.

### Voice-note duration fix (owner-approved 2026-12-08: "Yes, add a safety margin")

The contract allows a playable duration of at most 60 seconds "without rounding". The server stays authoritative, and the contract and backend limit are unchanged.

- `attachment-limits.ts`: adds `audio.maxDurationMs = 60_000` and `VOICE_NOTE_AUTO_STOP_MS = 59_000`. `checkAttachment` now rejects `durationMs > 60_000` with no rounding: 59,999 and 60,000 ms pass, while 60,000.4, 60,001 and 60,400 ms are refused.
- `VoiceRecorderSheet.tsx` / `NewReportScreen.tsx`: the recorder now uses `maxMs = 59_000`, so native `forDuration: 59` and the JS timer both stop at 59 s. The recorder hint, timer and "Recording stopped at" notice show 59, because that is when it actually stops. The refusal message still says 60.
- `services/audio.ts`:
  - New `readAudioFileDurationMs(uri)` loads the finalized file with `createAudioPlayer` after `recorder.stop()`, without playing it. It returns the file's own duration as `seconds * 1000`, unrounded, and always releases the player.
  - `finish` uses the file's duration and falls back to the recorder measurement only if the file never loads within 3 s or reports no duration.
  - Unmount or cancel during the read deletes the file and attaches nothing. Over-limit files are refused and deleted by the existing `addRecording` path (H2).
- Tests (`test/setup.ts` mock gains `createAudioPlayer`):
  - `attachment-limits.test.ts`: strict boundary cases and the 59 s constant.
  - `voice-recorder.test.tsx`: 59 s auto-stop (nothing at 58,999 ms, stop at 59,000 ms), duration read after the native stop (60.4 s file → 60,400 ms), the loaded event, fallbacks for unreadable and timed-out files, and unmount during the read.
  - `voice-note.test.tsx`: a 60.001 s finalized file is refused and deleted, an exactly 60 s file is attached, and the 59 s hint, timer and notice.
- Gates: `mobile-citizen` typecheck green. ESLint and Prettier green. Full suite: 362 passed, 16 skipped. Voice/report suites: 63/63.
- Not verified on a device: this was mocked in Jest only. `expo-audio`'s player-reported duration for a just-finalized m4a still needs a device check on Android and iOS.

### Device verification request and display fix (2026-12-08)

- **Real-device verification: not performed.** No physical device was reachable from this machine.
  - `adb devices -l` listed none, and no Apple or Android USB device appeared in Windows PnP.
  - iOS cannot be built or driven locally on Windows (CLAUDE.md, mobile-citizen); it needs an EAS development build and an iPhone tester.
  - No device results, measured durations or on-device cleanup evidence exist. The voice-note duration issue therefore stays **implemented and Jest-verified, not device-verified**.
- Display-only fix: `src/lib/format.ts` `formatDuration` now drops partial seconds instead of rounding (`Math.floor`), and shows `0:00` for negative or non-finite input. A 59.6 s note reads `0:59`. It is never used for validation; `checkAttachment` compares exact milliseconds.
- Tests:
  - New `test/duration-format.test.ts` covers 0.999 → 0:00, 59.6 → 0:59, 59.999 → 0:59, 60.0 → 1:00, 60.4 → 1:00, 61.0 → 1:01, and negative/NaN → 0:00.
  - `voice-note.test.tsx` adds "a 59.6 s voice note is shown as 0:59, not rounded up to 1:00".
  - Every delete path in `voice-note.test.tsx` and `voice-recorder.test.tsx` now also asserts the file no longer exists (refused, cancelled, removed, unmounted, unmounted during the duration read, recorder error, empty file, failed start). These use the mocked file system only.
- Gates: voice/report suites 66/66, including the 413 form-level test. Full `mobile-citizen` suite: 365 passed, 16 skipped. Typecheck, ESLint and Prettier green.
- Device checklist still open, Android and iPhone each:
  - auto-stop at 59 s;
  - `readAudioFileDurationMs` value right after stop vs the file's real length;
  - ≤ 60,000 ms accepted, > 60,000 ms refused and deleted;
  - cancel deletes the file;
  - closing the screen during the read attaches nothing;
  - the 3 s fallback.

  Over-limit files cannot come from the 59 s recorder on a device. That branch needs a picked or injected file, or a temporary debug cap, and is otherwise covered only by Jest.

### Android emulator verification of the voice-note fix (2026-12-08, owner request: "do it on the emulator")

Status: **Android-emulator verified. Not verified on a physical phone or on iOS.** The voice-note duration issue is therefore not marked fully verified.

#### Setup

- Device: `Pixel_8` AVD, Android 17 (API 37), `sdk_gphone16k_x86_64` emulator image. The microphone is the emulator's virtual one.
- App: a local Citizen dev build (`npx expo run:android --no-bundler --device Pixel_8`). It generates the git-ignored `apps/mobile-citizen/android/`, and `package.json` did not change.
- The same two environment fixes as the Field build were needed:
  - `JAVA_HOME` set to the Temurin 17 already in `~/.gradle/jdks` (no download);
  - `cmake.dir=…/cmake/4.1.2` in the git-ignored `android/local.properties`.
- Result: `BUILD SUCCESSFUL in 18m 57s`. The first install failed with "Broken pipe" because `system_server` crashed (SIGSEGV) under build load; a cold emulator restart fixed it.
- Metro: `EXPO_PUBLIC_API_TARGET=mock`, with `adb reverse` for 8081 and 4010 to Prism. Sign-in used test values only against Prism on localhost.
- Temporary instrumentation: a dev-only `[VOICE-DEBUG]` console log in `finish`, plus debug knobs (a read delay, a missing file to read, and a 61 s cap in the sheet). It was used for the measurements and the forced cases below, then removed.
  - `audio.ts` and `VoiceRecorderSheet.tsx` were restored from backups, with matching SHA-256.
  - `grep` finds no debug markers in `src`.
- Files were checked with `run-as example.istigaba.citizen ls -l cache/Audio`. Durations were also read from the m4a header (mvhd/mdhd) with a scratch parser.

#### Results

| Scenario | Evidence | Result |
| --- | --- | --- |
| Auto-stop at 59 s | Hint shows "Up to 59 seconds"; reason `limit`; recorder measured 59,102 ms; file read 59,257 ms (read took 989 ms); header mvhd 59,257.3 / mdhd 59,257.32 ms; notice "Recording stopped at 59 seconds."; tile `0:59` | Pass |
| Finalized file duration correct | Hand-stopped note: file read 9,845 ms vs header 9,845.26 ms (recorder timer 9,876 ms). Auto-stopped note: 59,257 vs 59,257.3 ms | Pass. The player's value matches the header to within 0.33 ms, read right after stop |
| At or below 60,000 ms accepted | 59,257 ms and 9,845 ms notes attached ("1 of 5", "2 of 5") | Pass |
| Over 60,000 ms rejected and deleted (temporary 61 s cap) | reason `limit`; measured 61,087 ms; file read 60,975 ms; "Voice notes must be 60 seconds or less."; "0 of 5"; `cache/Audio` empty | Pass |
| Cancel deletes the temp file | 106,217-byte temp file present while recording ("Recording 0:06 / 0:59"); after Cancel only the earlier attached note remained; no attach | Pass |
| Closing the sheet during the read (temporary 8 s delay, then Back) | `mounted:false`, "discarded during read", "0 of 5", `cache/Audio` empty | Pass |
| 3 s timeout fallback (read pointed at a missing file) | `fileMs:null`, `readMs` 3,075; recorder measurement 5,886 ms used; attached as `0:05`; Stop showed "busy" during the wait | Pass |
| Display without rounding up | 9,845 ms → `0:09`, 59,257 ms → `0:59` | Pass |
| No leaked files | Remove ×2 → empty; reject → empty; cancel → only the attached note; close during read → empty; leaving the form with an attached note (clean code, final pass) → empty | Pass |

#### Observations

- The recorder timer and the finalized file differ in both directions by about 150 ms (+155 ms and −112 ms). This confirms the file has to be read rather than trusting the timer.
- In the first auto-stop run, one UI sample about 30 s in showed the timer at `0:00`. Later runs showed it advancing normally ("Recording 0:06 / 0:59", "0:20 / 1:01"). This was not reproduced and is noted only.
- The microphone explanation (existing key, mobile permissions body) still says "up to 60 seconds". That is accurate for the limit, and Track B cannot edit existing keys, so it is left as is.

#### Gates after restoring the code

Voice/report suites 66/66, including "FR-007 413 payload_too_large shows the localized form-level message and is not replayed (S3 A02)". `mobile-citizen` typecheck, ESLint and Prettier green.

#### Still open

- **iPhone:** not tested. It cannot be built or driven on this Windows machine and needs an EAS iOS dev build and a tester.
- **Physical Android phone:** not tested. Native finalization on real hardware may differ from the emulator.

## 2026-12-08 — S7 P8a follow-up: bidi isolation of the report reference and coordinates (FR-021, FR-031, FR-033, NFR-022)

### Before the change

- `main` = `origin/main` at `48622ee` (0 ahead / 0 behind after `git fetch`), clean tree. The 4 Track A commits flagged by the SessionStart notice (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`) were already analysed by `/sync-track-a` in the S3 A02 session above; no new Track A commit, so no rerun.
- CI on `48622ee`: run `48095880277` (CI, push) completed `success`; all 4 jobs green (JS, AI service, Secret scan, API).

### Defects fixed (P8a entries 03 #1/#2 and 04-07 #1/#2)

1. Report reference shown as `0B9F2C4A#` in Arabic (and in English with Arabic data). The source string was `… · #0B9F2C4A` in `MissionCard`, `MissionSummaryCard` (detail 03-07) and `FieldActionForm` (06).
2. Coordinates shown as `36.2578 ,33.5061` in Arabic. `LocationCard` already set `writingDirection: 'ltr'`, but React Native honours `writingDirection` on iOS only, so Android still reordered the run.

### Fix

- `src/features/missions/format.ts`: new `isolateLtr(text)` wraps a Latin run in one LRI (`\u2066`) … PDI (`\u2069`) pair and returns an already isolated run unchanged (no double isolation). New `reportReference(reportId)` = `isolateLtr('#' + shortId(reportId))`, display only. `formatCoordinates` now returns its `lat, lng` text (4 decimals, unchanged) inside `isolateLtr`. `shortId` is unchanged.
- `MissionCard`, `MissionSummaryCard`, `FieldActionForm`: render `reportReference(mission.report_id)` instead of `#${shortId(...)}`. Requests, query keys, test ids and navigation still use the plain assignment/report ids.
- `src/features/unit/components/UnitLocationCard.tsx`: the coordinates line is wrapped in LRI … PDI locally. Importing `formatCoordinates` from `missions` would add a feature cycle (`missions` already imports `unit` for `useSendUnitLocation`).
- No new dependency, no contract or Track A change; `writingDirection: 'ltr'` on `LocationCard` stays for iOS.

### Tests (TDD: 20 failing before the fix, all green after)

- Updated the existing Arabic assertions on the reference and coordinates to the isolated form in `missions.list`, `missions.detail`, `missions.actions` and `unit` tests; `test/fixtures.tsx` gains `LRI`, `PDI`, `isolated()` and `countOf()` (characters spelled out, not imported from app code).
- New tests (12):
  - `missions.list`: "NFR-022 the short report id "#0B9F2C4A" is isolated LTR once on the card and in its accessible name (P8a bidi)"; the English list test also checks the isolated reference.
  - `missions.detail`: "NFR-022 the Arabic summary isolates "#C41E77A2" and the coordinates once each (P8a bidi)" (plus the plain id on the request); `reportReference` (one isolate, report id and `shortId` unchanged); `isolateLtr` idempotence; `formatCoordinates` for positive, negative and mixed points (order, comma inside the isolate, 4 decimals); the English detail test also checks both.
  - `missions.actions`: "FR-033 NFR-022 the form card isolates "#0B9F2C4A" once and submits on the plain assignment id (P8a bidi)" (no isolate character in the POST); the English form test checks the reference.
  - `unit`: server points in ar (positive, negative) and en (negative latitude) show `lat, lng` in one isolate; no isolate character reaches `PATCH /field/unit`.

### Gates

| Gate | Command | Result |
|---|---|---|
| Typecheck | `pnpm --filter mobile-field typecheck` | exit 0 |
| Jest | `pnpm --filter mobile-field test` | 15 suites passed, 6 skipped; 245 passed, 42 skipped (was 233 + 42) |
| ESLint | `pnpm exec eslint apps/mobile-field` | exit 0 |
| Prettier | `pnpm exec prettier --check <the 11 touched paths>` | exit 0 |
| Traceability | `pnpm traceability` | exit 0 |

### Not verified

- Device/emulator: **not re-run**. The P8a visual review entries stay as recorded; the fix is proven by Jest (string and style), not on an Android screen. A device recheck of 02-07 and 09 in ar is still needed.
- S6 gaps RT-G1, RT-G2, RT-G3, N-G7 unchanged. P8b not started.

## 2026-12-08 — S8 mobile P0 planning: AI assistant plan (FR-013..FR-018, FR-009, NFR-003, NFR-014, NFR-015, NFR-019, NFR-020) — Planned, implementation not started (uncommitted)

### Sync and CI

- `git fetch`: nothing new. `main` = `origin/main` = `632f8bac0673952438293fe48ff7c8e6075b331f`, 0 ahead / 0 behind, clean tree.
- The 4 Track A commits named by the SessionStart notice (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`) were already analysed by `/sync-track-a` in the S3 A02 session. No new Track A commit, so no rerun. Baseline stays `6993f90`.
- CI on `632f8ba`: run `48100862101` (CI, push) `completed / success`; all 4 jobs green (API, Secret scan, JS, AI service).

### What was done

- Owner approved starting S8 on mobile in parallel with Track A, on Prism + Jest; real API and NFR-003 deferred.
- Wrote `docs/plans/S8-mobile.md` (draft for owner approval): contract analysis of the six AI draft operations, audio lifecycle and deletion points, design mapping, phases P0–P5, Track A matrix, test strategy, deferred validation, S8-G1..G9 and Q1–Q17.
- Design pages: PDF pages 1, 2, 8–10, 17, 18, 24–26 of the owner's citizen PDF were rendered to a scratch folder outside the repo and inspected. PDF p1/17 are Login and p2/18 Create account; the AI home card is on the existing `design/01-home.{ar,en}.png`. The assistant, voice and review screens are PDF p8/24, p9/25, p10/26. They are **not** exported yet (P0, Q1).
- Prism probe (temporary instance on port 4019, stopped afterwards): all six operations answer; `Prefer: code=503` returns `ai_component_unavailable` with `fallback: manual_report`; bodies are schema-generated placeholders (e.g. `report_id` set on a `pending_review` draft, confirm returns `source: "sos"`); confirm without a body returns 422.

### Key findings

- `AiDraft` has no confidence field; low confidence can only be a null extracted field (S8-G4).
- The audio operation documents no MIME, size or duration limit (S8-G2); mobile will apply the D-24 voice-note limits (59 s auto-stop, 60,000 ms, 5 MB) per the owner's S8 rule.
- The client's 30 s default timeout is shorter than the backend AI pipeline (S8-G5).
- `ApiError` does not carry `fallback`; the fallback is detected by 503 + `ai_component_unavailable` (S8-G6 optional).

### Not done

- No app code, tests, packages, design exports, i18n keys or Track A files changed. No commit.
- S6 (suspended at P3) and S7 (P8a partial) unchanged; their open gaps stay open.

### Next

- Owner review of `docs/plans/S8-mobile.md` (Q1–Q17) and approval to send S8-G1..G9 to Track A. Then P0.

### Owner approval (2026-12-08, same session)

- Owner reply: "Approve as recommended". `docs/plans/S8-mobile.md` is **approved with the recommended answers to Q1–Q17**, recorded in its §19.3 "Owner decisions".
- S8-G1..G9 are approved to be sent to Track A; they are still open (no answer recorded).
- Status: **Approved — implementation not started.** P0 starts only on a separate instruction. S6 and S7 unchanged.

## 2026-12-08 — S8 mobile P0 + P1: AI draft API, checked audio delete, home AI card and assistant shell (FR-013..FR-018, FR-009, NFR-011, NFR-014, NFR-015, NFR-020, NFR-022) — Done on Jest + Prism (uncommitted)

### Before the change

- `git fetch`: nothing new. `main` = `origin/main` = `fdbc332846ac19f6b5b5a3166dfad996633f61fe`, 0 ahead / 0 behind, clean tree.
- The SessionStart notice names the same 4 Track A commits (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`) already analysed by `/sync-track-a` in the S3 A02 session. No new Track A commit, so no rerun. Baseline stays `6993f90`.
- CI on `fdbc332`: run `48110280295` (CI, push) `completed / success`; all 4 jobs green (Secret scan, JS, API, AI service). It was still running at the start of the session and finished green during it.
- Scope: `docs/plans/S8-mobile.md` §8 (P0) and §9 (P1) only, with the owner decisions in §19.3.

### P0 — Foundation and AI draft API

- **Design pages** (Q1): PDF pages 8/24, 9/25, 10/26 of "Estijaba (استجابة) — UI UX" rendered at 1x (488 × 1055, same as pages 06–08) with the Windows built-in PDF renderer → `design/09-ai-assistant`, `10-voice-message`, `11-ai-review` (`.ar/.en.png`). Each page was opened and checked against the plan's description. `design/INDEX.md` gains rows 09–11, the PDF page numbers and the note that PDF p1/17 are Login (the home card is on `01-home`).
- **`src/features/ai-draft/api/aiDrafts.api.ts`**: the six operations as typed wrappers through the shared client (`api.request` for the five JSON calls, `api.http.post` for the multipart audio):
  - `createFromText(text, {signal})` → POST `/me/ai-drafts/text` with `{ input_text }` only (`is_anonymous` is optional in the contract and is chosen on review; the generated type marks the defaulted field as required, so the body is cast with a comment).
  - `createFromAudio({uri}, {signal, onProgress})` → one multipart part `audio` = `{uri, name: 'voice.m4a', type: 'audio/mp4'}`; no `is_anonymous` (S8-G7). It never deletes the file: the caller deletes it after the promise settles (the client may re-read it for the one 401 replay; plan §6.3 D6, P3).
  - `get`, `update` (sends exactly the given changes), `cancel` (no body), `confirm(id, {location?})` (always a JSON object: `{}` without a location, S8-G9; only `location` is forwarded).
  - Per-request timeouts 65 s (text) and 150 s (audio), provisional until S8-G5 (plan §17); default stays 30 s for the rest of the app.
- **`src/features/ai-draft/errors.ts`**: `isAiUnavailable(error)` = 503 + `ai_component_unavailable` only (S8-G6: `ApiError` has no `fallback`).
- **`src/services/audio.ts`**: new `deleteRecordingChecked(uri): boolean` (plan §6.4): true only when the file is confirmed gone afterwards (an already-gone file counts); false when the delete fails, the file remains, the file system cannot tell, or the uri is empty; never throws. `deleteRecording` keeps its `void` signature and behaviour for the S3 callers (`useAttachments`, recorder) and now delegates to it. No AI flow consumes the result yet (P3).
- **`packages/ui/src/icons.ts`**: re-exports `ChevronDown`, `Lock`, `Sparkles`, `Square` (plan §1.3). No dependency added.
- **Fixtures** (`test/fixtures.tsx`): contract-shaped `draft()` and `confirmedDraft()`; tests never read Prism's placeholder values (R1).

### P1 — Home AI card and assistant shell

- `HomeScreen`: `EntryCard row` with `Sparkles`, «الإبلاغ بالمساعد الذكي» / "Report with the AI assistant", «صف الحادثة نصاً أو صوتاً» / "Describe the incident by text or voice", between the security card and the manual card (01-home). Press → `router.push('/ai-draft')`; no request. The row chevron gets a test id (`entry-chevron-left|right`); otherwise the card component is unchanged.
- Route `app/ai-draft/index.tsx` (thin) + `Stack.Screen name="ai-draft/index"` inside the signed-in `Stack.Protected` of `AuthGate`.
- `AssistantScreen` (shell): `BackHeader` with title and subtitle, the intro bubble (`ChatBubble`, start-aligned, card surface) anchored to the bottom, the identity note with a lock, and the composer (voice button at the start, text field, send at the end, send icon mirrored in Arabic). The composer is **disabled** (`editable=false`, buttons `disabled`, 60 % opacity) until P2/P3; the disabled look has **no design, needs review**. The screen sends nothing.
- `packages/i18n`: new `mobile.aiDraft.home.{title,body}` and `mobile.aiDraft.assistant.{title,subtitle,intro,privacy,placeholder,voice,send}` (ar + en), appended at the end of the `mobile` namespace. Copy from 01-home and page 09. No existing key changed.

### Tests (TDD: the new suites failed first — missing modules / missing card — then passed)

- `test/ai-draft-api.test.ts` (16): method, path, body, timeout and signal for each operation; multipart holds only the `audio` part with the m4a descriptor; upload progress only with a known total; the API layer leaves the file in place on failure; path encoding; 409/422/503 reach the caller as `ApiError`; `isAiUnavailable` true only for 503 + `ai_component_unavailable`.
- `test/audio-delete.test.ts` (9): success, already gone, delete throws with the file still there, delete returns but the file remains, delete throws but the file is gone, `exists` throws, empty uri, and `deleteRecording` unchanged (void, never throws, still deletes).
- `test/ai-drafts.prism.test.ts` (15, opt-in, node env): every operation against Prism, with `Prefer: code=…` set by a test-only interceptor. Node's `FormData` is recovered in the test (setup installs React Native's) so the audio request goes on the wire as a real multipart file part.
- `test/ai-assistant.test.tsx` (5): header/subtitle/intro/privacy in ar and en, RTL/LTR back arrow, Back → `router.back()`, composer disabled with no draft/report/API call, identity note read as one sentence with its lock.
- `test/home.test.tsx`: the order test now expects the AI card; new tests for the card copy and position (ar), English copy and LTR chevron, and navigation to `/ai-draft` with no extra API call.
- `test/sos-home.test.tsx`: the S5 test that asserted "no AI assistant" on home now expects the card between security and manual (the slice now exists); nothing else changed.

### Prism run (`pnpm mock:api`, port 4010, `--errors`)

- `PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest prism ai-assistant ai-draft-api` → 5 suites, 44 tests passed (ai-drafts 15, reports 4, notifications 4, ai-draft-api 16, ai-assistant 5).
- Prism's validator logged "The request passed the validation rules" for both audio requests; a multipart request without the `audio` part returns 422, so the check is meaningful.
- **Limits:** Prism validates request shapes and returns schema-generated bodies. It proves nothing about Laravel, the AI service, transcription, extraction, deletion on the server or timings. Real API and NFR-003 stay **deferred** (plan §16).

### Gates

| Gate | Command | Result |
|---|---|---|
| Typecheck | `pnpm --filter mobile-citizen typecheck` | exit 0 (13 routes, incl. `/ai-draft`) |
| Jest | `pnpm --filter mobile-citizen test` | 37 suites passed, 4 skipped; 398 passed, 31 skipped (opt-in Prism/live) |
| Jest + Prism | see above | 5 suites, 44 passed |
| ESLint | `pnpm exec eslint apps/mobile-citizen packages/ui packages/i18n` | exit 0 |
| Prettier | `pnpm exec prettier --check <touched paths>` | exit 0 (3 new files formatted first) |
| i18n | `pnpm --filter @istigaba/i18n test` / `typecheck` | 8 passed / exit 0 |
| ui | `pnpm --filter @istigaba/ui typecheck` | exit 0 |
| mobile-field | `pnpm --filter mobile-field typecheck` (shares ui/i18n) | exit 0 |
| Traceability | `pnpm traceability` | exit 0 |

### Android emulator check (P1 visual review against 01-home and page 09)

- Device: `Pixel_8` AVD (API 37). The snapshot boot was too slow to install anything (guest clock ~1 min per 20 host min), so the emulator was cold-booted (`-no-snapshot-load`). The existing local citizen debug APK from the S3 build was installed (`adb install -r`); P0/P1 add no native module, so no rebuild was needed. Metro: `EXPO_PUBLIC_API_TARGET=mock npx expo start --dev-client --port 8081` with `adb reverse` 8081; Prism on the host (`10.0.2.2:4010`). Signed in on Prism with the test fixture account from `test/fixtures.tsx`.
- Checked: home and the assistant shell in **en light, en dark, ar dark, ar light** (dark through the system night mode, theme preference `system`; language through Account → Language). The card opens the assistant; Back returns home. Metro logged no error; logcat's crash buffer only holds the emulator's UWB hardware service, not the app.

| # | Screen | Lang / mode | Difference from the design | Decision |
|---|---|---|---|---|
| 1 | Home | en | The page draws the row chevron as "<" in English too; the app points it to the end (">"), as the existing manual card does | Kept (existing S3 convention, plan §7.2) |
| 2 | Home | all | No "My area alerts" card, so the security card is full width | By design (S5 owner decision 6, until S10) |
| 3 | Assistant | all | Composer at 60 % opacity, send button greyed: it is disabled until P2/P3 | No design for the disabled look, needs review |
| 4 | Assistant | all | Page 09 also shows the user bubble, the result bubble and the extracted card | P2 scope |
| 5 | Assistant | all | The dev-only "API: Prism mock" badge covers part of the mic button | Dev builds only (existing `DevApiTargetBadge`); not a product difference |

- Not verified: physical phones and iOS (as for every earlier mobile slice).

### Not done / still open

- P2–P5 not started. S8-G1..G9 still open (no Track A answer). Real API and NFR-003 deferred.
- `deleteRecordingChecked` has no AI consumer yet (P3 owns deletion points D2, D3, D5, D6).
- S6 (suspended at P3) and S7 (P8a partial) unchanged; their open gaps stay open.

## 2026-12-08 — S8 mobile P2 + P3: assistant text input, extracted-data card, voice message and deletion points D1–D6 (FR-013, FR-014, FR-015, FR-017, FR-018, NFR-011, NFR-014, NFR-015, NFR-019, NFR-020, NFR-022) — Done on Jest + Prism (uncommitted)

### Before the change

- `git fetch`: nothing new. `main` = `origin/main` = `53fa17c`, 0 ahead / 0 behind, clean tree.
- The SessionStart notice listed `8a07ea7` (this track's own i18n commit) and the same 4 Track A commits (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`) already analysed by `/sync-track-a` in the S3 A02 session. No new Track A commit, so no rerun. Baseline stays `6993f90`.
- P0/P1 checked in the code, not only in this file: `aiDrafts.api.ts` (six wrappers, timeouts 65 s / 150 s), `isAiUnavailable`, `deleteRecordingChecked`, the home card, the assistant shell and their tests were present and green before any change.
- Scope: `docs/plans/S8-mobile.md` §10 (P2) and §11 (P3) with the owner decisions in §19.3. P4 not started.

### P2 — Text input and extracted-data card (design 09)

- `AssistantScreen`: the composer (`Composer`) is enabled. Send needs a trimmed, non-empty text (`schemas/assistant.schema.ts`: `input_text` minLength 1, no maximum invented). The text is sent once with `createFromText` (`useCreateTextDraft`, abort on unmount); a ref blocks a second send while pending.
- At send time the user bubble shows the trimmed text and the device time (`UserBubble`, time written LTR); a "working" bubble follows. On 201 the draft is cached under `['ai-draft', id]` (`useAiDraft`, `staleTime: Infinity`, no second request) and the result bubble shows the design text and the `ExtractedDraftCard`: type name, `SeverityBadge` (my-reports, icon + "Severity: …" label), pin + location text, and "Review the report before sending".
- Missing values are never guessed: a null type/severity/location reads "Type not determined" / "Severity: not determined" (neutral pill, no alarm colour) / "Location not determined". A blank location string is treated like null (an empty row would hide that nothing was extracted). The description is not on the card (it is shown on review, P4).
- One draft per visit (Q11): after a draft exists the field, send and voice buttons are disabled.
- Review button: `router.push('/ai-draft/<id>')` only. No update, confirm or report call (FR-017, H5). The route file of the review screen is P4, so the href is cast past the generated typed-routes table; until P4 lands, pressing it opens Expo Router's unmatched-route screen.
- Errors (`describeAiDraftError`, shared `toFormErrors` mapping): the text goes back into the composer, the user bubble is removed and an error bubble shows the message. 422 shows the server's `input_text` field text; 429 the `Retry-After` wait (`mobile:errors.rateLimitedRetry`); status 0 `errors:network_error` (also client timeouts: the client cannot tell them apart); 500 `errors:internal_error`; 503 `ai_component_unavailable` → `errors:ai_component_unavailable` ("…You can submit a manual report."), no draft, not a success. A 503 with another code is a generic error.
- **Fallback scope:** the hand-off to the manual form with the text as a route param and the 429 "Write a manual report" link are P5 in the approved plan (§13.2, Q12–Q14) and are not built. P2/P3 keep the text and show the localized notice only.

### P3 — Voice message (design 10)

- Route `app/ai-draft/voice.tsx` + `Stack.Screen name="ai-draft/voice"` in `AuthGate`. The mic button pushes it.
- `useVoiceDraft` + `VoiceMessageScreen`: permission through the reports feature's `useMicrophoneAccess` (new additive `request()` returning `granted | dismissed | blocked`; `ensure()` unchanged for S3). Granted → recording starts at once (Q3); "Not now" → back; blocked → message + "Open settings", no recorder, no file.
- Recording UI: "● Recording" (dot + word), `RecordingTimer` `mm:ss` (`formatTimer`, floored, LTR, tabular), hint, `Waveform` (elapsed time against 59 s, Q6; `direction: 'ltr'`, never mirrored), `RecordControls` (96 px record button with halo and white icon, trash at the start side, caption), `PrivacyNote` card.
- Stop sends; the 59 s cap also sends, with the notice "The recording stopped at 59 seconds". A recording ended by leaving the app (`interrupted`) stays on screen for Send or Delete (Q5). Trash deletes and returns to the assistant (Q4).
- Sending state: upload percent while < 100 %, then "Turning your message into a report…"; no trash. Back (header or Android button) during the upload asks first (Q15); confirming aborts the request.
- 201 → draft cached, `router.dismissTo({ pathname: '/ai-draft', params: { draftId } })`; the assistant shows the transcript (`input_text`) as the user bubble, the voice result text and the card (Q2). No transcript → no user bubble is invented.
- Errors: 503 `ai_component_unavailable` notice (hand-off P5), 422 audio field text, 429 wait, network/500 messages; each offers "Record again" (a new recording; the sent file is already deleted and is never resent).

### Limits (enforced in code, not by the UI timer)

| Rule | Where | Value |
|---|---|---|
| Auto-stop | `useVoiceRecorder({ maxMs: VOICE_NOTE_AUTO_STOP_MS })`: native `forDuration: 59` + JS timer | 59,000 ms |
| Max duration | `checkVoiceDraftFile`: duration of the finalized file (recorder measurement only as fallback), strict `>` | 60,000 ms (60,001 and 60,000.4 refused) |
| Max size | `checkVoiceDraftFile`: `File.size` read again right before the request | 5 MB = 5 × 1024 × 1024 = 5,242,880 bytes (same unit as `ATTACHMENT_LIMITS`) |
| Unverifiable | missing file, size unreadable, empty file, unknown/zero duration | refused, never sent |

Limits come from `reports` through its `index.ts` (`ATTACHMENT_LIMITS`, `VOICE_NOTE_AUTO_STOP_MS`), not repeated. The contract still documents no audio limit for this operation (S8-G2 open).

### Deletion points (all through `deleteRecordingChecked`)

| Point | Trigger | Path | Result used | Test |
|---|---|---|---|---|
| D1 | Trash while recording | `useVoiceDraft.discard` → `recorder.cancel()` (now resolves with the checked result) → navigation after it | file gone before `router.back` | `ai-voice-deletion` D1; `voice-recorder` "D1 cancel resolves …" (true / false + listed) |
| D2 | Trash on a finished, unsent recording | `useVoiceDraft.discard` | file gone before `router.back` | `ai-voice-deletion` D2 |
| D3 | Screen left | recording: `services/audio` unmount (checked); finished: `useVoiceDraft` unmount; uploading: abort, then D6 | deleted after the native stop / at unmount / after the call settled | `ai-voice-deletion` D3 ×3 + Q15; `voice-recorder` "D3 … listed" |
| D4 | Start failure, recorder error, empty file | `services/audio` `fail`/`finish` → `onFailed(deleted)` | `onFailed(true|false)` | `ai-voice-deletion` D4 ×2; `voice-recorder` "D4 …" ×2 |
| D5 | Refused by the limits | `submitVoiceDraft` before any request | `{ kind: 'refused', deleted }` | `ai-voice-draft` D5 ×3; `ai-voice-deletion` D5 |
| D6 | Upload settled: 201, 422, 429, 500, 503, network, timeout, abort | `submitVoiceDraft` after the promise settles (file present during the call, incl. a second read for the 401 replay) | `{ kind, deleted }` | `ai-voice-draft` D6 ×7; `ai-voice-deletion` D6 ×5 |

- The file is handed to `submitVoiceDraft` once (ownership moves with it), so no two paths delete or send the same file. A repeated delete of a gone file returns true without a second delete.
- Delete failure: `deleteRecordingChecked` now keeps an in-memory list of recordings whose deletion was not confirmed (`getUndeletedRecordings`, never persisted or sent); `retryUndeletedRecordings` tries again when the voice screen closes. Nothing shows "deleted"; a failed file is never offered for resending. Tested in `ai-voice-draft`, `ai-voice-deletion`, `voice-recorder`.
- Local file deletion and server drafts are separate: deleting the recording never cancels a draft, and nothing here cancels drafts (P4).
- D7 (app killed during upload) stays the known limitation R4 (Q16: no startup sweep).
- `services/audio` changes are additive: `deleteRecording` (S3) still returns nothing; S3 callers of `onFailed`/`cancel` ignore the new values. All S3 voice suites stay green.

### Tests (TDD: `ai-assistant` 19 red / 5 green before P2; the P3 suites failed on missing modules before the code)

- `test/ai-assistant.test.tsx` (24): P1 shell (4) + P2 send/bubble/card/null fields/blank location/blank text/pending double tap/Q11/FR-017 review navigation/English/LTR time + errors (503 ai, other 503, 422, 429, network, 500 retry, abort on unmount) + P3 assistant side (voice transcript, no transcript, mic → `/ai-draft/voice`).
- `test/ai-voice-draft.test.ts` (19): limits table, 60,000/60,001/60,000.4 ms, 5 MiB / +1 byte, size read now, missing/empty/unreadable, D5, D6 order and every failure, abort, delete failure + listing, repeated delete.
- `test/ai-voice.test.tsx` (19): design copy ar/en, timer `00:14`/`00:59`, waveform/timer LTR, send once + dismissTo, double tap, progress/processing, auto-stop 58,999 vs 59,000 ms with notice, native cap with a late JS timer, 60,000 sent, 60,001 refused, file duration wins, 5 MB vs 5 MB + 1, unreadable size, permission blocked / Not now, recorder failure + retry, 503, 422 + retry, 429.
- `test/ai-voice-deletion.test.tsx` (17): D1–D6 above, Q5 send after interruption, Q15, delete failure, retry on leaving; `afterEach` asserts no recording left in the mocked cache.
- `test/voice-recorder.test.tsx` (+5) and `test/duration-format.test.ts` (+2 `formatTimer`).
- `test/ai-drafts.prism.test.ts` (+5): text 503/429 mapping, voice 201 + delete, voice 503 + delete, > 5 MB never reaches Prism.

### Gates

| Gate | Command | Result |
|---|---|---|
| Typecheck | `pnpm --filter mobile-citizen typecheck` | exit 0 (14 routes, incl. `/ai-draft/voice`) |
| Typecheck (shares i18n) | `pnpm --filter mobile-field typecheck` | exit 0 |
| Jest | `pnpm --filter mobile-citizen test` | 40 suites passed, 4 skipped; 479 passed, 36 skipped (opt-in Prism/live) |
| Jest + Prism | `PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest prism` | 3 suites, 28 passed (ai-drafts 20, reports 4, notifications 4) |
| ESLint | `pnpm exec eslint apps/mobile-citizen packages/ui packages/i18n` | exit 0 |
| Prettier | `pnpm exec prettier --check apps/mobile-citizen packages/i18n/src` | clean (9 new/changed files formatted first) |
| i18n | `pnpm --filter @istigaba/i18n test` / `typecheck` | 8 passed / exit 0 |
| Traceability | `pnpm traceability` | exit 0 |

- Prism: a Prism instance was already listening on 127.0.0.1:4010 (`pnpm mock:api` reported EADDRINUSE; a probe `POST /me/ai-drafts/text` returned 201), so that instance was used and left running. Prism proves request shapes and documented codes only: nothing about Laravel, the AI service, transcription, extraction, server-side deletion or timings. Real API and NFR-003 stay **deferred** (plan §16).
- The `act(...)` console warnings in the full run come from existing suites (`sos-report-display`, `home`), not from the new code.

### i18n

- New keys only, appended: `mobile.aiDraft.assistant.{result,resultVoice,working,sentAt}`, `mobile.aiDraft.card.*`, `mobile.aiDraft.voice.*` (ar + en). Copy from pages 09/10; states without a design page are marked in the locale comments ("needs review"). No existing key changed.

### No design, needs review

- Pending, error and 503 bubbles; voice starting, interrupted, sending/processing, refused, failed and blocked states; the "Send" variant of the record button; the neutral "not determined" severity pill. The design's severity pill is solid red without an icon; the app reuses the my-reports `SeverityBadge` (sev tokens + icon), so severity is never colour-only.

### Not done / still open

- Android emulator pass and screenshots ar/en light/dark against pages 09/10 (plan "done when" for P2/P3): **not done in this session**. iOS and physical phones not verified.
- P4 (review screen and its route), P5 (manual hand-off with the text, 429 manual link, full flows) not started.
- S8-G1..G9 still open; client timeout vs network error not distinguishable in `ApiError` (plan §17 wanted a "took too long" message: needs an api-client change, Track A).
- S6 (suspended at P3) and S7 (P8a partial) unchanged; their open gaps stay open. No commit, push or merge.

## 2026-12-08 — S8 mobile P4 + P5: draft review, confirm/discard, manual fallback and full flows (FR-013..FR-018, FR-009, NFR-011, NFR-014, NFR-015, NFR-020, NFR-022) — Done on Jest + Prism (uncommitted)

### Before the change

- `git fetch`: nothing new. `main` = `origin/main` = `761a3e4`, 0 ahead / 0 behind, clean tree.
- The SessionStart notice counted 6 commits since `6993f90`: the same 4 Track A commits (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`) already analysed by `/sync-track-a` in the S3 A02 session, plus this track's own `8a07ea7`, `12f5434` (i18n) and `fdbc332` (plan). No new Track A commit, so no rerun. Baseline stays `6993f90`.
- P0–P3 checked in the code, not only here: `aiDrafts.api.ts` (`get`, `update`, `cancel`, `confirm` with `{}`), `isAiUnavailable`, `useAiDraft`, the assistant and voice screens and their suites were present and green.
- Scope: `docs/plans/S8-mobile.md` §12 (P4) and §13 (P5) with the owner decisions in §19.3 (Q8–Q10, Q12–Q14, Q17).

### P4 — Review screen (design 11)

- Route `app/ai-draft/[draftId].tsx` (thin) + `Stack.Screen name="ai-draft/[draftId]"` with `gestureEnabled: false` in `AuthGate`. The plan's file name was `[id]`; the owner's P4/P5 brief names `/ai-draft/[draftId]` (same URL, matches the contract's `draftId`). The assistant card now pushes `{ pathname: '/ai-draft/[draftId]', params: { draftId } }` (typed route, no cast).
- `DraftReviewScreen`: the id must be a uuid (otherwise "no longer available", no request). The draft comes from the TanStack cache (no second request after the assistant) or `getAiDraft`. `useAiDraft` now retries once, after 300 ms, only for status 0 / 5xx; 404 and other 4xx are final.
- States: loading; load error + "Try again"; 404 → "This draft is no longer available" + home; `confirmed` → "already sent" + "Open the report"; `cancelled` → "discarded" + home. Only `pending_review` / `edited` show the form.
- Form (RHF + Zod, `schemas/review.schema.ts`): type select (`name · category`, chevron; a sheet with the manual report types through `reports/index.ts` → `useReportTypes`, `purpose=manual_report`, SOS excluded, D-25; the list is requested only when the sheet opens), severity chips (selected = filled + check icon; critical = destructive surface), location description (≤ 255, contract), description, "Hide my identity" (design copy; the S3 `AnonymousField` copy differs from page 11, so Q17's condition is not met and a design-copy card is used), device location line.
- Null fields: type, severity, location text and description read «غير محدد» / "Not determined" (select text, severity caption, input placeholders). An empty input over a null value is "no change": null keeps its meaning in the PATCH.
- Confirm (Q9): validate (type required, Q8; null severity allowed) → ref guard + busy buttons → `changedFields` (only fields that differ from the latest server draft, trimmed) → `updateAiDraft` only when something changed → on success the cache and the baseline take the response → `confirmAiDraft(id, {}|{location})` only after that → 201 or 200 caches the report under `my-reports/detail`, invalidates the lists, `router.replace('/reports/[id]')`, then "Your report was sent.". A failed PATCH keeps the edits and never confirms; a failed confirm shows the error, no success, and a retry does not PATCH again. 422 field errors map to their fields (`extracted_*`); `report_type_required` / `sos_type_not_allowed` go under the type; 409/404 reload the draft.
- Device location: with permission already granted, one foreground fix (`services/location`) shown as `33.5138, 36.2765` isolated LTR (new `isolateLtr` in `lib/format.ts`); otherwise "will not be attached" + "Attach my location" (explanation first, as the manual form). Never stored or logged.
- Discard (Q10): "Discard draft", the header arrow and Android Back (button and predictive gesture) open one dialog ("Keep editing" / "Discard draft"); only the dialog's "Discard draft" calls `cancelAiDraft`, once; the screen is left (`dismissTo('/')`) only after it succeeded; a failed cancel shows the error and keeps the editable draft; while a save/confirm/cancel runs, Back is swallowed. A confirmed/cancelled draft is never cancelled again (no dialog).

### P5 — Manual fallback and flows

- `errors.ts`: `AiDraftFailure.rateLimited`; `manualFallbackHref(text)` → `{ pathname: '/reports/new', params: { fallback: 'ai', description? } }`; `manualLinkHref(text)` for the 429 link.
- Assistant: only 503 `ai_component_unavailable` → `router.replace` to the manual form with the trimmed text in `description` (Q12), once per visit (ref guard); the text also stays in the composer. Other 503s, 500, 422, network errors stay on the assistant.
- Voice: `useVoiceDraft({ onUnavailable })`; the screen replaces itself with the manual form **without** text (no transcript exists on 503; the recording is already deleted by D6 and never attached), once.
- 429 (Q14): the error bubble / voice error adds "Write a manual report"; nothing navigates until it is pressed.
- `NewReportScreen`: `fallback=ai` shows an info banner (`errors.ai_component_unavailable`, plus "Your description was moved to this form. Nothing has been sent yet…" when text was carried) on both steps (Q13, no design); `description` (non-blank) is the description default value, read once at mount; route params keep it across remounts. Nothing is sent until the citizen presses Send.

### Tests (TDD: `ai-review` failed first on the missing screen module; `ai-fallback` was written before the P5 code but not run red first; the flow suites were written after the code as integration tests)

- `test/ai-review.test.tsx` (31): load by id + loading, load error + retry (one automatic 5xx retry), 404 + home, non-uuid id, cache reuse, ar prefill per design, voice banner, «غير محدد» for four null fields, English/LTR, no-edit confirm `{}` + report opened + cached, changed-fields PATCH then confirm (call order), type sheet → `extracted_type_id` (purpose=manual_report), null type blocked, null severity allowed, 256-char location refused, PATCH 500 → no confirm + edits kept + retry, PATCH 422 field error, PATCH 409 reload, double tap, confirm 500 → no success + retry without PATCH, confirm 422 `report_type_required`, location sent and shown isolated, no prompt without permission, discard dialog keep/confirm, header back, Android Back, repeated Back events (one dialog, one cancel, Back swallowed while pending), cancel failure, confirmed/cancelled drafts read-only.
- `test/ai-fallback.test.tsx` (17): text 503 → replace with the text once; 503-other/500/network/422 no fallback; 429 link (text); English; voice 503 → empty form, file deleted; voice 503-other; voice 429 link; manual form banner + prefill, remount, editable + sent only on Send, voice (no text), blank param, normal form without banner, English.
- `test/ai-flow.test.tsx` (7, real screens through an in-memory router `test/ai-flow-router.ts` + `test/ai-flow-harness.tsx`, one query cache, stateful fake API following the draft lifecycle): scenarios 1–6 below; `afterEach` asserts no recording left.
- `test/ai-flow.prism.test.tsx` (7, opt-in, same screens and harness, real HTTP to Prism via Node's axios, a spec-compliant FormData stand-in for the multipart `audio` part, per-request `Prefer`).
- Updated: `ai-assistant` (review href object; 503 now replaces once), `ai-voice` (503 now replaces once), `ai-drafts.prism` (`rateLimited` in the failure shape; 429 → `rateLimited: true`).

| Scenario | Jest (mocked API) | Prism |
|---|---|---|
| 1 Text → review → edit → confirm | create → update → confirm; nothing before the button | `POST text 201`, `PATCH 200`, `POST confirm 201` (with `location`) |
| 2 Voice → review → confirm | 60,001 ms refused (no call), 14 s sent; transcript; update → confirm; 0 files | refused never reaches Prism; `POST audio 201` (multipart), `PATCH 200`, `POST confirm 200` (documented idempotent replay) |
| 3 Discard | keep → nothing; discard → cancel → home | `POST cancel 200`; no confirm |
| 4 AI unavailable → manual | text in the description, no `/me/reports` | `POST text 503` → form; only `GET /report-types 200` after |
| 5 PATCH fails | 500 → no confirm, edits kept, retry → confirm | `PATCH 422` → no confirm request, edits kept |
| 6 Confirm / cancel fails | network / 500 → no success, retry works | `confirm 409` → reload `GET 200`, no success; `cancel 409` → stays |

### Gates

| Gate | Command | Result |
|---|---|---|
| Typecheck | `pnpm --filter mobile-citizen typecheck` | exit 0 (15 routes, incl. `/ai-draft/[draftId]`) |
| Typecheck (shares i18n) | `pnpm --filter mobile-field typecheck` | exit 0 |
| Jest | `pnpm --filter mobile-citizen test` | 43 suites passed, 5 skipped; 534 passed, 43 skipped (opt-in Prism/live) |
| Jest + Prism | `PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest prism` | 4 suites, 35 passed (ai-drafts 20, ai-flow 7, reports 4, notifications 4) |
| ESLint | `pnpm exec eslint apps/mobile-citizen packages/ui packages/i18n` | exit 0 |
| Prettier | `pnpm exec prettier --check apps/mobile-citizen packages/i18n/src` | clean |
| i18n | `pnpm --filter @istigaba/i18n test` / `typecheck` | 8 passed / exit 0 |
| Traceability | `pnpm traceability` | exit 0 |

- Prism: an instance was already listening on 127.0.0.1:4010 (as in P2/P3) and was used and left running. Prism validates requests and returns documented codes with generated bodies; it proves nothing about Laravel, the AI service, transcription, extraction, server-side deletion, report creation or timings.

### i18n

- New keys only, appended: `mobile.aiDraft.review.*` (copy from page 11; other states marked "needs review" in the locale comments) and `mobile.aiDraft.fallback.{textCarried,manualLink}` (ar + en). Severity labels reuse `mobile.reports.severity.*`. No existing key changed.

### No design, needs review

- Loading / load error / unavailable / already confirmed / discarded states, the type sheet, the discard dialog, the "not attached" location line and "Attach my location", the text-draft banner wording, the manual-form fallback banner, the 429 "Write a manual report" button.

### S8 readiness checklist

| Item | Local (Jest + Prism) | Real backend |
|---|---|---|
| P0 foundation, API module, design pages | Done | — |
| P1 home card + assistant shell | Done (emulator checked in P1) | — |
| P2 text input + extracted card | Done | Not verified |
| P3 voice message + D1–D6 deletion | Done (Jest); emulator pass for P2/P3 still open | Not verified |
| P4 review, edit, confirm, discard | Done (Jest + Prism) | Not verified |
| P5 manual fallback, 429 link, full flows | Done (Jest + Prism) | Not verified |
| Review flow (load, null → «غير محدد», edit) | Done | Not verified |
| PATCH then confirm, no confirm after a failed PATCH | Done | Not verified |
| Discard with confirmation (button, arrow, Android Back; iOS swipe off) | Done (Jest); iOS gesture not run on a device | Not verified |
| Fallback with the text in the `description` route param | Done | Not verified (needs the AI service stopped on a real backend) |
| Full-flow tests | 7 Jest + 7 Prism scenarios green | — |
| Gates | All green (table above) | — |
| Android emulator pass ar/en light/dark vs pages 09–11 | **Not done** in P2–P5 sessions | — |
| iOS / physical phones | Not verified | Not verified |
| Real API (plan §16) | — | **Deferred**: CONTRACT_NOTES_TRACK_B still lists `/me/ai-drafts` as contract only and `ai_component_unavailable` as "no (S8)" |
| NFR-003 (voice report < 2 min) | Client timeouts only (65 s / 150 s, provisional) | **Deferred**, not measured |
| Track A requests S8-G1..G9 | Open | Open |

- Local implementation readiness: P0–P5 done on Jest + Prism. Real-backend readiness: not started (Track A S8 backend not available). Release readiness: **not reached** (real API, NFR-003, emulator/device passes open).

### Not done / still open

- Android emulator pass and screenshots ar/en light/dark against pages 09/10/11; iOS and physical phones.
- Real API tests and NFR-003 (plan §16); S8-G1..G9 still unanswered. Observed on Prism: confirm answers 200 by default (the documented replay) and 201 only on request; draft 409s use `invalid_state_transition` (S8-G3 still asks Track A to confirm).
- Client timeout vs network error still indistinguishable in `ApiError` (api-client, Track A).
- S6 (suspended at P3) and S7 (P8a partial) unchanged; their open gaps stay open. No commit, push or merge.

## 2026-12-09 — S9 mobile planning: chat with the operations room in mobile-citizen (FR-025, FR-009, FR-010, NFR-011, NFR-022) — Planning only, implementation not started (uncommitted)

### Sync and CI

- `git pull --rebase origin main`: fast-forward `654e01b` → `7d73b3b` (19 Track A commits, no local changes, no conflicts).
- `/sync-track-a` (baseline `6993f90` → `7d73b3b`): S3 contract changes (multipart report, attachment downloads, query parsing), `payload_too_large` in `api-client`, web-ops i18n keys, `CLAUDE.md` §8 "no AI attribution in commits". Nothing touches chat. No Track B file needed a change (`payload_too_large` already mapped in `packages/mobile-auth/src/errors.ts`; the lockfile change is web-ops only, `pnpm install` not run). Checks green: typecheck + tests for mobile-citizen (534 passed, 43 skipped) and mobile-field (245 passed, 42 skipped), `@istigaba/ui`, `@istigaba/mobile-auth`, `@istigaba/api-client`, `@istigaba/i18n`, ESLint and Prettier on Track B paths. Baseline marked at `7d73b3b`.
- CI (public Actions page, `gh` not installed, logs need sign-in): run #70 (`5dae1f3`) green; #71 (`7d73b3b`, HEAD) green (re-checked at the end of the session); #63/#64 (the S8 progress commits) failed on `tooling/brand-name.test.mjs` (retired product spelling in `apps/mobile-citizen/design/INDEX.md`), fixed by Track A in `2005b23`.

### What was done

- Plan written: `docs/plans/S9-mobile.md` (P0–P5, plus P4-RT kept outside local completion). Status: **draft, awaiting owner approval**.
- Design page 12 exported from the UI UX design PDF, page 15 (ar) / 31 (en), Windows PDF renderer at 1x: `apps/mobile-citizen/design/12-chat.ar.png`, `12-chat.en.png`; `design/INDEX.md` gained row 12 and the export note. The entry-point buttons already exist on `05-report-tracking` (PDF 12/28) and `07-sos-sent` (PDF 5/21); not re-exported. The brief's page numbers for 05 and 07 were swapped (plan Q11).
- Prism (read-only, temporary `pnpm mock:api`, stopped after): GET chat list 200 with schema-generated values only (no examples), `after_id` ignored, 401/403/404/400 as documented; `getMyReport` has only the `anonymous` example. No POST sent.

### Key findings

- Contract: `listMyReportChatMessages` (oldest first, `after_id`, `page`/`per_page` ≤ 100) and `sendMyReportChatMessage` (`message` 1..4000, 409 `report_closed`, 422, 429 30/min, no `Idempotency-Key`). `ChatMessageCitizen` = `id`, `report_id`, `sender_role` (`citizen` | `operations_room`), `is_mine`, `message`, `sent_at`. No read or delivery state.
- Only `closed` blocks sending; the chat stays readable after closure (D-18). Report status and `is_anonymous` come from `getMyReport`.
- No polling mechanism is documented (`after_id` is for reconnect catch-up) and S6 Q4 forbids timed polling; the plan defaults to refetch on open, focus, foreground, pull-to-refresh and after send (owner Q1). Realtime (`chat.message.created`) stays blocked by RT-G1..G5 and the new S9-G6.
- No notification type opens the chat (D-22b): no notification entry point.
- No chat backend yet (`apps/api/app/Modules/Chat/routes.php` has no routes).

### Open with Track A (new)

S9-G1 (chat backend), S9-G2 (chat examples for Prism), S9-G3 (`report_closed` 409 example), S9-G4 (pagination with oldest-first and `after_id`), S9-G5 (length unit, whitespace-only, 422 field), S9-G6 (citizen realtime channel), S9-G7 (no idempotency on send), S9-G8 (`getMyReport` closed / identified / SOS examples). RT-G1..G5 and N-G7 (S6) unchanged.

### Owner decisions requested

Q1–Q12 in `docs/plans/S9-mobile.md` §10 (refresh strategy, route, failed-send handling, trimming, length counting, new-message indicator, closed-report chat button, header label, optional 05 re-export, bubble reuse, PDF numbering, POST on Prism).

### Not done

- No application code, tests or i18n keys written; S9 P0–P5 not started. Real API integration deferred until Track A delivers S9-G1.
- S6 (suspended at P3), S7 (open at P5b/P7/P8b) and S8 (P0–P5 on Jest + Prism; real API and emulator passes open) unchanged, with their open gaps.
- Nothing committed, pushed or merged.

### Owner approval (2026-12-09, same session)

- Owner reply: "Approve as recommended". `docs/plans/S9-mobile.md` is **approved**; Q1–Q12 take the recommended answers (plan §10.1): no timed polling (S6 Q4 kept, refetch on open, focus, foreground, pull-to-refresh and after send), route `app/chat/[reportId].tsx`, no automatic send retry and no optimistic pending bubble, trim and block whitespace-only, code-point counting with a counter after 3800, a "new messages" button while reading older messages, chat button also for closed reports, `mobile.chat.typeReport` header label, no 05 re-export, separate `chat` components, actual PDF page mapping, POST on Prism allowed from P0.
- Implementation not started: P0 begins only when the owner asks for it. S9-G1..G8 and RT-G1..G5 stay open. Nothing committed.

## 2026-12-09 — S9 mobile P0–P2: chat foundation, data layer and entry points (FR-025, FR-009, FR-010, FR-006, NFR-011, NFR-022) — Jest + Prism only (uncommitted)

### Sync

- `git status` clean on `main`; `git fetch`: `main` = `origin/main` = `1c23028` (0 ahead, 0 behind). No new Track A commits, so `/sync-track-a` was not needed. No `codex/*` or `claude/*` branches, empty stash.

### P0 — Foundation

- `src/features/chat/api/chat.api.ts`: `chatApi.list(reportId, { after_id, page, per_page })` and `chatApi.send(reportId, { message })` through `@istigaba/api-client`, types from `@istigaba/api-types` (`ChatMessage`, `SendChatMessageBody`, `ChatPage`, `ListChatMessagesQuery`). The body is `{ message }` only; no Idempotency-Key (none in the contract, S9-G7).
- `src/features/chat/errors.ts`: `toChatSendError` → `closed` (409 `report_closed`), `rate_limited` (429, `Retry-After` only), `validation` (422 field `message`, or the local schema), `not_found`, `forbidden`, `uncertain` (status 0 / 5xx, Q3), `final` (400, 401, other codes; unknown → `errors:unknown_error`). Messages are shared `errors:*` keys; raw server text never shown.
- `src/features/chat/schemas/message.schema.ts`: Zod, trimmed, not empty, ≤ 4000 code points (Q4, Q5); counter threshold 3800 exported for P3.
- `packages/ui/src/icons.ts`: `MessageSquare` (from the installed `lucide-react-native`, no new dependency).
- `packages/i18n`: new `mobile.chat.*` keys only (ar + en, appended after `mobile.aiDraft`); no existing key changed.
- Fixtures `test/chat-fixtures.ts` (both roles, two days, 4000 chars, mixed ar/en).

### P1 — Data layer ("Proposed" strategy until S9-G4)

- `thread.ts`: `mergeMessages` (union by `id`, ascending, incoming copy wins, same array when nothing new), `maxId`, `lastPageFor`, `forReport` (drops another report's message).
- `hooks/useChatMessages.ts`: first load page 1 at 100; if `meta.total` > 100, the last page is loaded instead and `loadOlder()` loads earlier pages (one at a time, in-flight guard). Every later fetch catches up with `after_id` = max id, repeating from the newest id while full pages return (cap 10 requests). Results merge into the cache as it is at the end of the fetch. No `refetchInterval` (Q1). No retry for 400/401/403/404; `isNotFound` for 404.
- `hooks/useSendChatMessage.ts`: schema check (invalid text sends nothing), `retry: 0`; 201 merges the returned message then catches up; 409 `report_closed` refetches the report; 429 sets `cooldownUntil`; uncertain failures catch up before the mutation settles (Q3).
- `hooks/useChatReport.ts`: `canSend` false until the report loads and for `closed` only; `is_anonymous` from `getMyReport`.

### P2 — Entry points and route

- `app/chat/[reportId].tsx` (thin route) and `chat/[reportId]` added to the signed-in `Stack.Protected` group in `AuthGate`.
- `ChatScreen` (P2 shell): checks the id (string + UUID), else "cannot open" with no request; otherwise wires `useChatReport` + `useChatMessages` with loading / not found / load error + retry. The design 12 thread and composer are **not** built (P3).
- Tracking (05): primary "Chat with the operations room" button with `MessageSquare`, pinned at the bottom (new optional `footer` on `src/components/Screen.tsx`), once the report is loaded, closed reports included (Q7).
- SOS sent (07): the same button above "Track report status", shown when the route has an id (same rule as the track button). Back still `dismissTo('/')`.
- `chatHref` not exported (would create a `chat` ↔ `my-reports` import cycle); both screens push the typed route directly (noted in the plan).

### Tests and gates

| Gate | Result |
|---|---|
| New suites: `chat-api`, `chat-errors`, `chat-schema`, `chat-i18n`, `chat-thread`, `chat-data`, `chat-entry` | 103 passed |
| `chat.prism` against Prism on `127.0.0.1:4010` (`PRISM_URL`) | 15 passed (Prism instance was already running; its `sl-violations` header and generated chat values match plan §4) |
| mobile-citizen full Jest | 636 passed, 58 skipped, 1 failed on the first run → fixed (see below) → `sos-sent-screen` + `my-reports` re-run: 35 passed |
| mobile-field full Jest | 245 passed, 42 skipped |
| `tsc --noEmit`: mobile-citizen (with route types, 16 routes), mobile-field, `@istigaba/ui`, `@istigaba/i18n` | pass |
| `@istigaba/i18n` vitest | 8 passed |
| ESLint: apps/mobile-citizen, apps/mobile-field, packages/ui, packages/mobile-auth, packages/i18n | pass |
| Prettier check (same paths + plan) | pass |

- The one failure was the S5 test `sos-sent-screen.test.tsx` "no map and no chat button (D3, S9)", which pinned the S9 deferral. Its button list now expects back, chat, track (map check kept); header comment updated.
- Two React `act(...)` warnings (one in `chat-data`, one in `chat-entry`) are logged but fail nothing; to be cleaned up with P3 tests.

### Not done / still open

- P3 (design 12 UI), P4 (refresh triggers: focus/foreground/pull), P5 (flows, privacy suite, emulator, Real API) not started.
- Prism ≠ backend: no chat routes in Laravel (S9-G1). Real API integration not verified. S9-G1..G8 and RT-G1..G5 unchanged.
- Not visually checked on the emulator (05/07 buttons ar/en, light/dark).
- S6, S7, S8 status unchanged. Nothing committed, pushed or merged.

## 2026-12-09 — S3 Track B verification B01–B03 on real Laravel (FR-007, FR-008, FR-009, FR-010, D-23, D-24, D-25, NFR-020)

### Sync and environment

- `main` = `origin/main` = `564f53d`; `/sync-track-a` earlier this session (S4: admin-only, no mobile impact), baseline marked at `564f53d`.
- Laravel served from `apps/api/public` with `php -S 127.0.0.1:8000` and the same upload limits as the `api (dev DB)` launch entry (51M/253M/6), but with **Herd PHP 8.4.28**: the PATH `php` is XAMPP 8.2.12, which fails `composer` platform check (`php ^8.4`). `GET /health` → 200.
- Dev DB `istigaba` (PostgreSQL 18 service running): all migrations had run. Report types and system settings were missing, so `php artisan migrate --seed` was run (all seeders idempotent: Identity, FirstAdmin, ReportType, SystemSetting, Demo).
- `apps/api/.env` (local, git-ignored) had no `DEMO_USER_PASSWORD`; a random 8+ character value was added so DemoSeeder creates the demo accounts. It is not written anywhere else. `REPORT_MEDIA_FFPROBE_PATH` is also missing and FFmpeg is not installed (see blockers).
- mobile-citizen pointed at the real API only through its own script (`pnpm android:api` → `EXPO_PUBLIC_API_TARGET=api`, `.env` already `http://10.0.2.2:8000/api/v1`). No `.env` file of the app was edited.
- Emulator `Pixel_8`: the snapshot boot froze the guest (clock stopped), so it was cold-booted (`-no-snapshot-load`). The existing local citizen debug APK (built 2026-12-08, after the last `package.json` change) was installed with `adb install -r`; Metro via `adb reverse tcp:8081`.

### B01 + B02 — opt-in real-API suite (new)

- `apps/mobile-citizen/test/real-api.reports.test.ts`: the app's own `reportsApi`, `myReportsApi`, shared client and `toFormErrors` against Laravel (no API mocks). Skipped unless `REAL_API_URL` is set:
  `REAL_API_URL=http://127.0.0.1:8000/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.reports.test.ts`
- The RN multipart builder runs unchanged on Node's spec `FormData` (same `deviceFormData` pattern as the S8 Prism suites), with each `{ uri, name, type }` descriptor replaced by the file's real bytes. Registers a fresh citizen per run and uses up its hourly manual-report budget (last case).
- Result: **11/11 passed** (two runs).

| Check | Result |
|---|---|
| FR-008 D-25 type list grouped, authority present, no SOS type | pass |
| FR-007 FR-009 JSON `is_anonymous: true` → 201 `received`, `source: manual` | pass |
| FR-007 JSON `is_anonymous: false` with `location` echoed | pass |
| FR-007 FR-009 D-24 multipart `is_anonymous=1`, `location[latitude]`/`[longitude]`, `attachments[]` PNG → 1 image attachment, upload progress reaches 100 | pass |
| FR-007 multipart `is_anonymous=0`, PNG bytes in a part named `.jpg`/`image/jpeg` (bytes decide) | pass |
| D-24 six attachments → 422 `errors.attachments` (Arabic), mapped by `toFormErrors` | pass |
| D-24 non-media bytes as item 2 → 422 `errors["attachments.1"]` only, localized | pass |
| FR-010 list `status=open` and `status=received,closed` (comma serializer) contain the new reports; `closed` empty | pass |
| FR-010 FR-009 detail: timeline `[received]`, attachment `image/png` + absolute `download_url`; download with Bearer → 200 PNG bytes, without Bearer → 401 | pass |
| FR-010 unknown id → 404 | pass |
| NFR-020 11th manual report in the hour → 429 `rate_limited` with `retryAfterSeconds` > 0 | pass |

- No automatic replay: `useCreateReport` is a mutation with TanStack's default `retry: 0` (unchanged, covered by existing Jest).
- 413 `payload_too_large` not exercised (needs a body over `post_max_size` 253 MB); the client blocks oversize files before upload.

### B03 — native app on the emulator against real Laravel

Signed in as `citizen1@demo.istigaba.test`; dev badge "API: Real API".

| Step | Result |
|---|---|
| Login, `/me`, home greeting with the seeded name | pass |
| Type picker (step 1) shows the 4 seeded categories with authorities, no SOS | pass |
| Manual report: description, Hide my identity on, photo from the Android system photo picker (282 KB PNG), Send | pass: "Your report was sent"; server row `is_anonymous = true`, `source = manual`, 1 attachment `image/png` 289,052 bytes |
| Home active-report card "Received"; My reports list with "Identity hidden"; "In progress" filter (comma status) | pass |
| Detail: timeline Received + 6 pending steps, photo metadata | pass |
| Arabic RTL + Dark (language reload keeps the session) on home and detail | pass |

- Laravel request log for the session: `POST /me/reports` 201, `GET /me/reports` 200, `GET /me/reports/{id}` 200. `GET /me/notifications` → 404: S6 is contract-only, expected.
- Minor (dev builds only): in RTL the `DevApiTargetBadge` text renders as "واجهة API: الخادم الحقيقي" with the colon on the wrong side (bidi). Not app UI; not changed.

### Gates

| Gate | Result |
|---|---|
| mobile-citizen Jest (default, real-API suites skipped) | 637 passed, 69 skipped (57 suites: 50 passed, 7 skipped) |
| mobile-citizen `typecheck` (16 routes) | pass |
| ESLint + Prettier `apps/mobile-citizen` | pass |

### Blockers / open

- **Video and voice note uploads are not verifiable on this machine:** FFmpeg/`ffprobe` is not installed, and `REPORT_MEDIA_FFPROBE_PATH` is not set in `apps/api/.env`. A valid 1 s WAV voice note returned 422 `attachments.0` ("not a supported … or the file is damaged"). The server log does not record the reason (by design); the probe code (`ReportMediaProbe`) throws `InvalidReportMedia` when the decoder cannot run. Installing FFmpeg is a developer decision (new local tool). Images are fully verified.
- Environment note for Track A: the `api (dev DB)` launch entry runs the PATH `php`; on this machine that is PHP 8.2 and Laravel refuses to boot. Herd PHP 8.4 was used directly.
- Observation for Track A (no mobile impact; axios sends `Accept: application/json`): an unauthenticated request **without** `Accept: application/json` (e.g. plain `curl /api/v1/report-types`) returns 500 `internal_error` (`Route [login] not defined`) instead of 401.
- Not verified: "My current location" on the emulator (no GPS fix set), video/voice note (FFmpeg), 413, iOS.
- Left running for the developer: Laravel on `127.0.0.1:8000`, Metro (`android:api`) on 8081, emulator `Pixel_8` with the citizen app signed in (Arabic, Dark). Nothing committed.

## 2026-12-09 — S9 mobile P3–P5: chat screen, refresh without a timer and full flows (FR-025, FR-009, FR-010, FR-006, D-18, D-20, NFR-011, NFR-022) — Done on Jest + Prism (uncommitted)

### Sync

- `main` = `origin/main` = `3ad3246` (0 ahead, 0 behind; P0–P2 were already committed in `a63a9ee`). No new Track A commits, so `/sync-track-a` was not needed. No `codex/*` or `claude/*` branches, empty stash.

### P3 — Chat screen (design 12)

- `ChatScreen` now renders the thread instead of the P2 shell. New components under `src/features/chat/components/`: `ChatHeader` (wraps `BackHeader`: "Operations room", "<type> report · #XXXXXXXX" with the id isolated LTR, `StatusBadge` at the end), `AnonymityBanner` (`anon-banner-*` tokens, `EyeOff`, only for `is_anonymous`), `MessageBubble` (operations room: start side, card + border; citizen: end side, primary; `textDirection` per message; time Latin digits LTR at the bottom end; accessible label "Operations room/You, time: text", never an operator name), `DaySeparator` ("Today" / "Yesterday" / date, local calendar), `MessageList`, `ChatComposer`, `ClosedNotice`.
- `rows.ts` (pure): day separators before the first message of each local day, stable keys (`day-<date>`, `message-<id>`).
- `MessageList`: inverted `FlatList` (newest above the composer); older pages on reaching the top (`onEndReached`, guarded while loading or failed) with a loading line and an error line + "Try again"; `maintainVisibleContentPosition` (`autoscrollToTopThreshold` 80 dp) so new or older rows never move what the citizen reads; "New messages" button when a newer message arrives away from the newest one (the citizen's own sent message scrolls back instead, Q6); pull to refresh.
- `ChatComposer`: multi-line rounded field + round send button (icon mirrored in Arabic, as in the PNGs); text cut at 4000 code points while typing or pasting (Q5, an emoji is never split); counter only past 3800 (danger colour at 4000); Send off for empty/spaces-only text (Q4), while sending (spinner + "Sending" label), during a 429 cooldown, and for a closed or not-yet-loaded report; status line under the field for failures.
- Closed report (D-18): `ClosedNotice` + disabled field and Send; the messages stay. A 409 `report_closed` turns this on at once (before the report refetch lands) and keeps the text.
- New i18n keys (appended only, ar + en): `mobile.chat.olderError`, `mobile.chat.refreshError`. No existing key changed.
- No design, needs review: invalid link, loading, not found, load error, empty, closed notice, older-page line, "New messages", refresh-failure notice, the line under the composer.

### P4 — Refresh without a timer and reliability (owner Q1)

- Triggers, all catching up with `after_id` = greatest known id: (1) opening the chat (the thread query's mount fetch; a cached thread catches up instead of reloading page 1); (2) the chat regaining focus (`useFocusEffect` in the new `useChatRefresh`; the first focus is the opening and sends nothing more); (3) app back to the foreground (the existing app-wide `useRefetchOnForeground` → TanStack focus manager; nothing fetched in the background); (4) pull to refresh (own spinner state); (5) after every successful send (thread invalidated). The report is fetched with (2) and (4) so a report closed meanwhile turns the composer off.
- No interval or polling anywhere: no `setInterval`, no `refetchInterval`. The only timer is one `setTimeout` that ends a 429 cooldown at the time `Retry-After` gave.
- Concurrent triggers share one request (`refetch({ cancelRefetch: false })`); merging stays by id (no duplicates, ascending). A failed catch-up keeps the messages and shows a notice with "Try again"; the next trigger recovers.
- Bug found by the tests and fixed: the thread view subscribed to the thread and report queries a second time after the first load, which made TanStack refetch on mount (one extra `after_id` request and one extra report request on every open). The screen now subscribes once (`ChatBody`) and passes the queries down.
- Uncertain send (network / 5xx, Q3, example 4): before the send settles, the thread catches up with a fresh request made after the failure; if it brings a message of the citizen's, newer than everything known before the send and with exactly the text sent (`findStoredMessage` in `thread.ts`), the send counts as done (field cleared, no second request). Otherwise "We could not confirm…" stays, the text stays, nothing is resent automatically (no Idempotency-Key, S9-G7).
- 429: cooldown only for a positive `Retry-After`. Prism showed the contract example sends `Retry-After: 0`: the message used to appear and vanish at once. Now a wait of 0 is treated like no wait: no cooldown, plain `errors:rate_limited` (not "retry in 0 seconds").
- `act(...)` warnings fixed at the cause: RNTL 14 events are async, and `chat-entry` did not await `fireEvent` (now awaited); tests that ended while TanStack's batched notification or a request was still pending now wait for that state (`chat-data` catch-up cap, `chat-entry` loading state); the flaky `chat-data` Q3 test read `isSending` before TanStack's next tick and now waits for it. The chat suites run without act warnings (checked with a console spy over repeated runs).
- P4-RT (WebSocket `chat.message.created`) **stays deferred to Track A** (RT-G1..G5, S9-G6); no code.

### P5 — Tests

New: `test/chat-router.ts` (in-memory stack: covered screens stay mounted and lose focus; `useFocusEffect` follows the expo-router contract) and `test/chat-harness.tsx` (screens on the stack, AppState capture, API spies, data dated from the device clock, pull-to-refresh through React Native's RefreshControl mock).

| Suite | What it covers |
|---|---|
| `chat-rows` | rows and day separators, unique keys, local days; `findStoredMessage` |
| `chat-screen` (P3) | header ar/en, banner only when anonymous, status pill, order, bubble sides/surfaces, times, accessible labels, text direction, separators ar/en, empty, failed catch-up + retry, older pages (once, loading line, rows stay), older failure + retry, "New messages" show/press/hide |
| `chat-composer` (P3) | placeholder, Send states, spaces only, 4001st character, counter threshold, emoji counting, sending state + clear + no duplicate, closed on open, 409, 429 with/without Retry-After, 422 + clear on edit, 403, uncertain stored / not stored |
| `chat-refresh` (P4) | open = one thread + one report request, focus, foreground, background (nothing), pull spinner, after send, reopen from tracking (catch-up, not page 1), shared request for simultaneous triggers, network failure + recovery, unexpected body, report closed meanwhile, no refresh after leaving, no interval (source scan + runtime spy) |
| `chat-flow` (P5) | tracking → chat → reply on return (ar), English, SOS sent → chat (no banner), send → catch-up, 4001, closed read-only, pages with an overlapping older page (no duplicates, order, rows stay, later catch-up from the newest id), 409, 429 then send once, network loss + recovery, 500 uncertain + deliberate resend, stored-after-drop (no duplicate), lifecycle chain (back to chat, background, pull, after send) |
| `chat-privacy` (P5) | operator name in unexpected fields never shown or read (D-20), send body `{ message }` only, no message text in console or AsyncStorage/SecureStore |
| `chat-flow.prism` (P5, opt-in `PRISM_URL`) | GET report + page 1 (200), POST 201 + catch-up, pull, 422, 429 (`Retry-After: 0`), 409 = `invalid_state_transition` (S9-G3), 500 uncertain + one catch-up, 404, `after_id` request shape |

Existing suites updated: `chat-entry` (awaits every event; `chat-list` replaces the P2 `chat-ready` marker; the loading test now waits for the report while the thread is pending), `chat-data` (Q3 split into not-stored / stored / older-same-text; waits for TanStack's tick), `chat-errors` (+ `Retry-After: 0`), `chat-i18n` (+ the two keys).

### Gates

| Gate | Result |
|---|---|
| All chat suites (`test/chat-*`, Prism ones skipped without `PRISM_URL`) | 175 passed, 9 skipped (11 suites), no act warnings |
| `chat.prism` + `chat-flow.prism` against Prism `127.0.0.1:4010` (`pnpm mock:api`, started for the run, then stopped) | 24 passed |
| mobile-citizen full Jest | 709 passed, 78 skipped (56 suites passed, 8 skipped) |
| mobile-field full Jest | 245 passed, 42 skipped |
| `@istigaba/i18n` vitest | 8 passed |
| `tsc --noEmit`: mobile-citizen (`typecheck`, 16 routes), mobile-field, `@istigaba/i18n` | pass |
| ESLint: apps/mobile-citizen, apps/mobile-field, packages/i18n, packages/ui, packages/mobile-auth | pass (exit 0) |
| Prettier check: same paths + this file | pass |

- The full mobile-citizen run still logs 12 React `act(...)` warnings, all in older non-chat suites (`attachments` 9, `home` 2, `my-reports` 1). Out of S9 scope; not changed.
- Running one Jest file alone keeps the process alive for TanStack's 5-minute cache GC timer ("Jest did not exit"); multi-file runs force-exit their workers. Pre-existing; local runs used `--forceExit`.

### S9 readiness (local / real)

| Item | Local (Jest + Prism) | Real API |
|---|---|---|
| Read the chat, order, day separators, times, sides | Done | Not verified (no chat backend, S9-G1) |
| `after_id` catch-up on open / focus / foreground / pull / after send, no timer | Done | Not verified (S9-G4 paging semantics open) |
| Send, 4000 limit, spaces only | Done | Not verified (S9-G5 counting unit) |
| 409 `report_closed` → read-only | Done (Jest; Prism cannot produce it, S9-G3) | Not verified |
| 429 cooldown (`Retry-After`) | Done (Jest; Prism `Retry-After: 0`) | Not verified |
| Uncertain send without duplicates | Done (text match after the last known id; no Idempotency-Key, S9-G7) | Not verified |
| Anonymous banner / no operator identity | Done | H1 on the operator side is Track A's |
| Live delivery (P4-RT) | **Deferred to Track A** (RT-G1..G5, S9-G6) | — |

### Not done / still open

- **Visual check on the emulator (P3/P5 DoD) not done:** the bubbles cannot be shown on a device yet — Laravel has no chat routes (S9-G1) and Prism's generated messages carry another `report_id`, so the defensive filter drops them (S9-G2). Layout follows 12-chat by code (sides, surfaces, header, banner, composer, mirrored send icon); light/dark use semantic tokens only. Needs review on Android ar/en, light/dark once S9-G1 or S9-G2 lands; also iOS keyboard offset under the header (same `KeyboardAvoidingView` pattern as `Screen`).
- Real API checklist (plan §11) unchanged; S9-G1..G8 and RT-G1..G5 unchanged. P4-RT stays deferred to Track A.
- Plan status line updated (P3–P5 done locally). No other plan change.
- Nothing committed, pushed or merged.

## 2026-12-10 — Track A S5 sync (FR-006, FR-009, FR-010, NFR-011, D-10, D-11) — Jest + real Laravel

Sync baseline `564f53d` → HEAD `837e310` (up to date with `origin/main`, tree clean at start). Track A commits: `1a75e92`, `5471993`, `818cf3d`, `9470bd5` (S5 plan, SOS idempotency docs, close-out); `972acee` is our own i18n commit.

### Track A changes received
- `openapi.yaml` `createSosReport`: idempotency rules in the description (keys per user, 24 h; missing/non-UUID key → 400 `malformed_request`; body validated on every call, replay → 200 with the original report and the new body ignored; replay returns the current state; concurrent same-key → wait or 500 then replay; only successes remembered; replays not counted toward 3/min, 10/h); examples for 201 (with/without location), 200 replay, 422 `anonymous_sos_not_allowed` / `validation_failed`, and `PublicSettings` `{ sos_cancel_timeout_seconds: 5 }`. 422 now uses `ValidationError` inline (same shape as before).
- `packages/api-types` regenerated: doc comments only, no TypeScript shape change.
- Contract Notes: S5 section; catalog row `anonymous_sos_not_allowed` → "yes (S5)". No `packages/api-client`, `packages/config` or `mobile.*` i18n change.

### Review against mobile code (no app change needed)
- `sosApi.create` sends only `{ location }` with the attempt's UUID key; `useSosFlow` keeps one key per attempt and retries with the same key and body after offline / 5xx / 429 — matches "only successes are remembered" and the concurrent-500 rule.
- `classifySosError`: 400 `malformed_request`, 401, 403, 422 (`anonymous_sos_not_allowed`, `validation_failed`) are final with `errors:<code>`; 429 uses `Retry-After`; unknown codes → `errors:unknown_error`. Both codes are in `API_ERROR_CODES` and i18n.
- Mobile-field: no S5 surface. No Prism mock exists in app code: Prism vs real is chosen only by `start:mock` / `start:api` (`.env` untouched).

### Added
- `apps/mobile-citizen/test/real-api.sos.test.ts` (opt-in, skipped without `REAL_API_URL`): 422 anonymous (even `false`), 422 invalid latitude, 400 missing key, 429 with `Retry-After` (waits out the minute), a key rejected earlier then creates the SOS (sos/critical/not anonymous/received, one timeline row), replay with another body → same report and location kept, 4 replays then a new SOS still 201, ownership via `/me/reports` + detail, and no `location` on the list row (S5-G3). Run against real Laravel: **8/8 passed** (see Real API run).

### S5-G3
Still open in the contract: `CitizenReportSummary` has no `location`/`has_location` (Track A note: "stays open, as Track B chose S5 Q4 (a)"). App behaviour per Q4 (a) is in place and tested (`sos-report-display.test.tsx`): list row and home active card show no location line; tracking and sent screens show "Location attached / No location" from `CitizenReport.location`. Closing it needs an owner-approved contract field from Track A.

### Gates
| Gate | Result |
|---|---|
| mobile-citizen Jest | 709 passed, 86 skipped (56 suites passed, 9 skipped) |
| mobile-field Jest | 245 passed, 42 skipped |
| `@istigaba/mobile-auth` vitest | 64 passed, 16 skipped |
| `@istigaba/i18n` vitest | 8 passed |
| `typecheck`: mobile-citizen, mobile-field, `@istigaba/ui`, `@istigaba/mobile-auth` | pass |
| ESLint + Prettier check: Track B paths | pass |

| `real-api.sos.test.ts` against Laravel `127.0.0.1:8000` | **8 passed** (76.6 s) |

### Real API run
- Dev DB `istigaba`: all migrations had run; seed data present (13 report types incl. `SOS عام`, 3 system settings, 4 roles), so no `migrate --seed` was needed.
- Laravel served from `apps/api/public` with **Herd PHP 8.4.28** (`php -S 127.0.0.1:8000`, same flags as the `api (dev DB)` launch entry; the PATH `php` is XAMPP 8.2.12 and fails the platform check). `GET /health` → 200.
- `REAL_API_URL=http://127.0.0.1:8000/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.sos.test.ts` → 1 suite, **8 passed**. Confirms on the real backend: 422 `anonymous_sos_not_allowed` (also for `false`), 422 `validation_failed` on `location.latitude`, 400 `malformed_request` without a key, 429 `rate_limited` with `Retry-After` (400/422 count toward the limit), key reuse after a 4xx, 200 replay with the original report and location, replays not counted, ownership in `/me/reports`, and no `location` on `CitizenReportSummary` (S5-G3 still open).
- Laravel stopped right after the run (port 8000 free). One new citizen was registered in the dev DB by the test.

- Sync baseline marked at `837e310` (`pnpm sync:mark`).

## 2026-12-10 — S10 mobile planning: area alerts in mobile-citizen (FR-012, FR-005, FR-027, D-15, D-16, NFR-012, NFR-022) — Planning only, implementation not started (uncommitted)

### Sync

- `main` = `2364702`, tree clean at start. No `codex/*` or `claude/*` branches, empty stash. No new Track A commits since the S5 sync (baseline `837e310`), so `/sync-track-a` was not needed.

### What was done

- Plan written: `docs/plans/S10-mobile.md` (P0 11 tasks, P1 9 tasks, P2 12 tasks). Status: **approved by the owner** (see "Owner approval" below).
- Read-only Prism probe (`pnpm mock:api`, started for the check and stopped after): `GET /me/area-alerts` → 200 with generated values only (`title: "string"`, `radius_m: 0`, 2019 date, `meta` all zeros); `page`/`per_page` accepted; `per_page=101` → Prism-generated 422 (not in the contract); no token → 401; `Prefer: code=403` → 403; `/me/notifications` ignores `type` and `is_read`.
- Design pages: 01 (home card "My area alerts" with badge, Alerts tab), 04 (Alerts tab), 08 (area alert notification row). No list or detail page is exported; the PDF was not opened (root `CLAUDE.md` §9).

### Key findings

- Contract: `listMyAreaAlerts` takes only `page` / `per_page` (≤ 100); no filter, sort or `after_id`. `AreaAlert` = `id`, `title`, `hazard_description`, `center`, `radius_m`, `created_at`, all required; no severity, expiry, read state or sender. Errors: 401, 403, 500 only. `packages/api-types` matches the YAML.
- No citizen single-alert endpoint: the detail uses the list cache, with one page-1 fallback.
- The design 01 badge has no direct field; it comes from unread `geographic_alert` notifications (`type` + `is_read` filters).
- `updateMyLocation` / `updateMyLocationConsent` are implemented (S1); the existing foreground sender (60 s) already makes a consenting citizen eligible. S10 only explains consent / permission state on the alerts screen.
- No backend yet: `apps/api/app/Modules/Notifications` is empty and no route serves `/me/area-alerts`. `@maplibre/maplibre-react-native` and the realtime libraries are not in `apps/mobile-citizen/package.json`.

### Open with Track A (new)

S10-G1 (alerts and notifications backend; blocks the real-API run only), S10-G2 (400/422 and 429 not documented), S10-G3 (no `GET /me/area-alerts/{alertId}`), S10-G4 (`meta.total` with `type` + `is_read` filters; no `alert_id` filter), S10-G5 (alert visibility after its read notification is purged at 90 days), S10-G6 (D-16 still "open"), S10-G7 (no `AreaAlert` / notification examples for Prism), S10-G9 (language of alert text), S10-G10 (radius bound: contract "undefined" vs 50 000 in seeds and root `CLAUDE.md`). Deferred: S10-G8 (realtime, RT-G1..G5). N-G6 (field area alerts) unchanged.

### Owner approval (2026-12-10, same session)

- Owner reply: "Approve as recommended". `docs/plans/S10-mobile.md` is **approved**; Q1–Q12 take the recommended answers (plan §8.4): screens built as "no design, needs review" until the owner exports a page; home badge from unread `geographic_alert` notifications (`meta.total`, hidden on doubt); opening a detail marks its notification read; an area-alert notification opens its alert; one page-1 fallback for a missing detail; inline consent / permission / settings callouts; radius text only (no map, no coordinates); no distance; no timer; tab "Alerts" 3rd of 4; feature `src/features/area-alerts/`; page size 20.

### Not done

- No application code, tests or i18n keys written; S10 P0–P2 not started. P0 begins only on a separate instruction.
- Real-API run waits for S10-G1. S6 (suspended at P3), S7, S8 and S9 open items unchanged.
- Nothing committed, pushed or merged.

## 2026-12-10 — S10 mobile implementation: area alerts in mobile-citizen, P0–P2 (FR-012, FR-005, FR-027, D-15, D-16, NFR-012, NFR-022) — Implemented, uncommitted

Plan: `docs/plans/S10-mobile.md` (approved, Q1–Q12 recommended answers). Nothing committed or pushed.

### P0 — data layer
- New feature `apps/mobile-citizen/src/features/area-alerts/` (public surface `index.ts`: `AreaAlertsScreen`, `AreaAlertDetailScreen`, `useAreaAlertsHomeBadge`).
- `api/areaAlerts.api.ts`: `GET /me/area-alerts` with only `page`/`per_page`; badge read `GET /me/notifications?type=geographic_alert&is_read=false&per_page=1`; `POST /me/notifications/{id}/read`. All through the shared `api.request`, types from `@istigaba/api-types`.
- `schemas/areaAlert.schema.ts` (Zod row guard, unknown fields stripped), `format.ts` (next page, merge + dedupe by id in server order, radius "500 m" / "2.5 km").
- Hooks: `useAreaAlerts` (infinite, page size 20, Q12), `useAreaAlert` (list cache first, else one page-1 lookup with `per_page` 100, Q5), `useAreaAlertsBadge` (`meta.total`, `undefined` while pending, on error or on an invalid total, Q2), `useMarkAlertNotificationRead` (scans up to 100 unread rows for the matching `alert_id`, silent on failure, Q3), `useLocationReadiness` (consent off / permission needed / blocked / ready; asks for permission only on tap; opens settings; Q6, D-15), `useRadiusText`, `useAreaAlertsHomeBadge`.
- `packages/i18n`: `mobile.tabs.alerts` and the `mobile.areaAlerts.*` block, ar and en, insertions only (`ar.ts` +41/−0, `en.ts` +43/−0).

### P1 — UI
- Routes: `app/(tabs)/alerts.tsx` (tab "Alerts", third of four, Q10) and `app/alerts/[alertId].tsx`. Route files only render screens.
- List: cards (icon, title, description excerpt, day/time), newest first as returned; loading, empty, error with retry, rows-kept refresh error, next-page loading/error with retry, pull to refresh; location callout above the list.
- Detail: icon, "Area alert", title, sent date and time, description, radius text (hidden when unusable, Q7; no map, no distance, Q8), D-16 note; loading, error with retry, "no longer available" with back to list. Opening marks the matching notification read once.
- Home: security report and "My area alerts" cards share one row (design 01); count badge only above 0, "9+" above 9, count in the accessibility label; refetched on re-focus.
- Notifications: a `geographic_alert` row with `alert_id` opens its alert (Q4); rows without `alert_id` keep the S6 gentle notice.
- Refresh: list refetch on screen re-focus, app foreground (TanStack `focusManager`) and pull; nothing in background; no timer anywhere in the feature (Q9).
- Semantic tokens only, logical direction, alert text in its own direction (`textDirection`), meaning never by colour alone. `apps/mobile-citizen/CLAUDE.md` Features line now lists `area-alerts`; design INDEX marks list and detail "no design, needs review".

### P2 — tests
- New suites (test names carry FR/NFR IDs): `area-alerts-api` (12), `area-alerts-format` (9), `area-alerts-i18n` (7), `area-alerts-data` (28 cases, 32 tests with `it.each`), `area-alerts-screen` (20), `area-alert-detail` (14), `area-alerts-entry` (12), `area-alerts-refresh` (9, includes a source scan for `setInterval`/`setTimeout`/`refetchInterval`), `area-alerts-privacy` (6), `area-alerts.prism` (5, `PRISM_URL`-gated), `real-api.area-alerts` (4, gated on `REAL_API_URL` + dispatcher credentials). Shared: `area-alerts-fixtures.ts`, `area-alerts-harness.tsx`.
- Updated suites (the planned "hidden until S10" assertions now assert the S10 behaviour): `home`, `sos-home` (two-card row), `notifications` (alert row opens its alert; gentle notice kept for `alert_id: null`), `notification-bell` (four tabs; bell count ignores the badge request), and `my-reports`, `sos-report-display` (only a `useFocusEffect` no-op in the `expo-router` mock). `home` and `sos-home` now wait for the badge request inside `act` after each test.

### Gates (2026-12-10, final runs)
| Gate | Command | Result |
|---|---|---|
| Typecheck citizen (18 routes) | `pnpm --filter mobile-citizen typecheck` | Passed |
| Typecheck field, i18n, ui, mobile-auth | `pnpm --filter <pkg> typecheck` | Passed (all four) |
| Jest citizen | `pnpm --filter mobile-citizen test` | Passed: 850 passed, 97 skipped, 0 failed (65 suites passed, 11 skipped) |
| Jest field | `pnpm --filter mobile-field test` | Passed: 245 passed, 42 skipped |
| i18n | `pnpm --filter @istigaba/i18n test` | Passed: 8 passed |
| ESLint | `pnpm exec eslint apps/mobile-citizen packages/i18n` | Passed (exit 0) |
| Prettier | `pnpm exec prettier --check apps/mobile-citizen packages/i18n docs/plans/S10-mobile.md docs/progress-mobile.md` | Passed |
| Traceability | `pnpm traceability` | Passed (FR-005, FR-012, FR-027, NFR-012 listed with the new files) |
| Android export | `pnpm --filter mobile-citizen export` | Passed (bundle 8.4 MB, `dist/` is git-ignored) |
| Prism | `pnpm mock:api`, then `PRISM_URL=http://127.0.0.1:4010 npx jest test/area-alerts.prism.test.ts test/notifications.prism.test.ts` | Passed: 11 (7 area alerts + 4 notifications); Prism stopped after |
| Real API | `real-api.area-alerts.test.ts` | **Skipped / Blocked**: not run, waits for Track A S10-G1 |

- One flaky test found in the first full run (`area-alerts-data`, badge "undefined while pending": the instant mock resolved inside the awaited render under parallel load). Fixed by holding the response with a deferred promise; the assertion is unchanged.
- One ESLint error (`no-console` in the privacy spy that passes calls through) fixed with the same one-line disable already used in `ai-flow.prism.test.tsx`. Prettier formatted 10 new S10 files.
- `act(...)` warnings: final full run 10 (`attachments` 9, `chat-composer` 1), below the S9 baseline of 12 (`attachments` 9, `home` 2, `my-reports` 1). `sos-home` showed new warnings caused by the badge request (7 when run alone); fixed with an after-each settle in `act` (0 over two runs), the same applied to `home` (0 over two runs). The `chat-composer` and `my-reports` warnings appear only under load and come from code S10 did not touch.
- Known and unchanged: Jest workers are force-exited at the end of the citizen and field runs, and a single-file run does not exit by itself (also true for `profile.test.tsx`, untouched by S10).

### Deviations from the plan
- `useAreaAlert` keeps its page-1 lookup under its own key `['area-alerts','lookup']` instead of writing into the list cache, so a deep link never changes the list's pages or paging. The acceptance (zero requests on a cache hit, exactly one on a miss) still holds and is tested.
- Mark-read is a plain callback (`useMarkAlertNotificationRead` returns an async function) instead of a `useMutation`, to avoid re-renders of the detail after it is done; it still invalidates `['notifications']` when a row was marked.
- Refresh refetches the pages already loaded (TanStack infinite-query default), not only page 1.

### Not done / open
- P2-10 real-API run: suite written, never run; blocked by Track A S10-G1 (no `/me/area-alerts`, no alert creation, no notifications backend). Run it when Track A ships S10 with `REAL_API_URL`, `REAL_API_DISPATCHER_EMAIL`, `REAL_API_DISPATCHER_PASSWORD`.
- P2-12 emulator visual pass (ar/en, light/dark, compare with 01/04/08): not done; needs an EAS dev build.
- Track A requests still open: S10-G1 (blocking the real run only), S10-G2, G3, G4, G5, G6, G7, G9, G10. Deferred: S10-G8 (realtime, RT-G1..G5). N-G6 (field area alerts) unchanged.
- List and detail screens: no design, need owner review.
- Commit not done (instruction: no commit or push). Suggested split when asked: i18n in its own commit, then the mobile-citizen feature, tests and docs.

## 2026-12-10 — S11 mobile planning: statistics and export (FR-029, FR-030, D-14, D-14b, D-19b, D-34, NFR-007) — Planning only, no application change (uncommitted)

### Sync

- `main` = `4f3db37`, 0 behind `origin/main`, tree clean at start. No `codex/*` or `claude/*` branches, empty stash. `pnpm sync:status` lists only `e494cfe` (our own `mobile.*` area alerts strings), so `/sync-track-a` was not needed.

### What was done

- Plan written: `docs/plans/S11-mobile.md`. Status: **draft, waiting for owner approval** (Q1–Q3).
- Finding: **S11 has no mobile implementation scope.** FR-029/FR-030 belong to the Dispatcher only (SRS §3.4 and use-case table; SRS §5.1 puts the statistics board in the operations web app); the three operations (`getStatisticsOverview`, `getStatisticsHeatmap`, `exportReports`) are `/operations`, role Dispatcher, `statistics.view` / `report.export`; `IdentitySeeder` grants those codes to Dispatcher only; both mobile apps refuse any role but their own (`allowedRole`); the only S11 design page is web-ops `11-statistics-export`.
- `packages/api-types` matches the YAML for the three operations and `StatisticsOverview`, `Heatmap`, `HeatmapCell`. Backend for S11 not started (no route in `apps/api/app/Modules/*/routes.php`); Track A's last finished slice is S5.
- Contract observations for Track A, not mobile blockers: D-14 metric definitions still proposed (S11-O1), export audit action marked "proposed" (S11-O2), no 422 on overview / heat map (S11-O3).

### Not done

- No application code, tests or i18n keys written or changed. Remaining Track B work is the owner's approval, then a `/sync-track-a` pass when Track A's S11 commits land (plan P1-01).
- Nothing committed, pushed or merged.

### Owner approval and close-out (2026-12-10, same session)

- Owner reply: "Approve as recommended". `docs/plans/S11-mobile.md` is **approved** with Q1–Q3 = (a): S11 has no mobile implementation scope (Q1); no audience guard test, P0-03 dropped (Q2); S11 mobile **closed now** (Q3).
- P0-01, P0-02 and P2-01 done. P1-01 is no longer a separate task: when Track A pushes its S11 commits, the normal `pnpm sync:status` / `/sync-track-a` step covers them, with the Track B gates re-run if `packages/*`, `pnpm-lock.yaml` or `eslint.config.js` change (root `CLAUDE.md` §12 rule 4).
- Next mobile work: the open items of earlier slices (S6 suspended at P3; S7–S10 real-API runs, emulator passes and Track A requests), not S11.
- No application code, tests or i18n keys changed. Nothing committed, pushed or merged.

## 2026-12-13 — S6 P4/P5 + S7 P7: live updates in both mobile apps (FR-010, FR-011, FR-031, FR-032, NFR-002, NFR-013) — Implemented, uncommitted

### Approval

- Owner approved `docs/plans/S6-mobile.md` §14 and the packages ("i went to be live", then "Include S7 P7 too"): `laravel-echo` 2.6.3 and `pusher-js` 8.6.0 in `packages/mobile-auth`; `@react-native-community/netinfo` 12.0.1 in both apps (`npx expo install`; P4a proved the pusher-js React Native build imports it). This is also the approval TB-S7-1 asked for.

### What was done

- `packages/mobile-auth/src/realtime.ts`: `reverbConnection`, `startRealtimeClient` (private `user.{id}` / `field-unit.{id}` only, other channels throw; envelope dedupe by `event_id`; only the event name reaches the app; `onConnected` on every (re)connect), `createRealtimeLifecycle`, `createChannelAuthorizer`, `interopDefault`. 18 tests in `test/realtime.test.ts`.
- `createChannelAuthorizer`: signs `POST <API origin>/broadcasting/auth` through the API client http instance (Bearer + refresh). Not `authorizeChannel` from `@istigaba/api-client`: its `broadcastingAuthUrl()` reads `window.location.href` whenever `window` exists, and React Native has `window` without `location` ("Cannot read properties of undefined (reading 'href')"). **Track A request (api-client):** make `broadcastingAuthUrl()` check `window.location` too, so the mobile apps can use `authorizeChannel`.
- `interopDefault`: under Metro, `import Pusher from 'pusher-js'` is `{ Pusher: class }` (the RN build sets `module.exports.Pusher`, no default), which failed on device with "Object cannot be used as a constructor".
- Citizen `src/lib/realtime.ts` (`useRealtime`, called in `AuthGate`): `private-user.{id}`; `notification.created` invalidates `['notifications']`, report/assignment events invalidate `['my-reports']`; reconnect invalidates both. Connected only while signed in and in the foreground (D-32). 9 tests.
- Field `src/lib/realtime.ts`: `private-user.{id}` (notifications) and `private-field-unit.{id}` (assignment created/reassigned/status changed, report status changed → `['missions']`). 8 tests. `apps/mobile-field/CLAUDE.md` realtime line updated (S6 Q3).
- `.env.example` of both apps: `EXPO_PUBLIC_REVERB_*` (key empty). Local `.env` files hold the real key (gitignored).
- Test fix worth knowing: in these app tests `act()` must be awaited (`await act(async () => ...)`) or later tests in the file never render; `AppState.currentState` is set with `writable: true`.

### Gates

- `packages/mobile-auth`: typecheck clean, 82 passed / 16 skipped. Citizen Jest 864 passed (97 skipped), field Jest 253 passed (42 skipped). ESLint and Prettier clean on the changed files.
- Both Android dev builds rebuilt with JDK 17 (`eclipse_adoptium-17`; JDK 25 fails in `react-native-worklets` CMake). The field build needed `android/build/generated/autolinking` removed once: the cached `autolinking.json` (Dec 7) did not list netinfo.
- Emulator: citizen app signed in and subscribed to `private-user.{id}` (Reverb debug log shows `pusher:subscribe` with a server signature). Field app opens at sign-in.

### Not done / open

- Manual live check across apps (web-ops status change / assignment / reassignment → mobile without refresh; Reverb stop/start → resync) not yet done by the owner.
- Open question (plan §14.5): TB-S7-1 item 5 connection indicator vs S6 owner Q4 "no indicator". Not built.
- `docs/engineering/VERSIONS.md` is Track A: request Track A to record `laravel-echo` 2.6.3 / `pusher-js` 8.6.0 as installed in `packages/mobile-auth` and `@react-native-community/netinfo` 12.0.1 in both mobile apps.
- Nothing committed (commits only when the owner says).

## 2026-12-14 — Connection indicator in both mobile apps (TB-S7-1 item 5; FR-011, FR-031, NFR-004, NFR-018) — Implemented, uncommitted

### Decision

- Owner chose "Add the indicator" (2026-12-14), resolving the open question in `docs/plans/S6-mobile.md` §14.5 against S6 Q4. Scope recorded in §14.8.

### What was done

- `packages/ui` `LiveIndicator` (exported with `LiveIndicatorStatus`): dot + localized label, never colour alone; filled `live-dot` when connected, empty ring otherwise; `tone="header"` for the field navy bar; accessible label "<Live updates>: <state>", polite live region.
- Both apps: `src/stores/realtime.store.ts` (Zustand, not persisted) fed by the realtime client's `onStatus`, reset to `idle` when the connection key goes null (signed out, background, no Reverb) and on unmount; `src/components/LiveIndicator.tsx` (hidden while idle).
- Placement: field Missions header (`AppBar` action); citizen Home (under the name) and My reports (`AppBar` gains an optional `action`).
- i18n: new `mobile.live.{label, connected, connecting, reconnecting, offline}` in ar and en (new keys only).
- No design page: **no design, needs review**.

### Gates

- Typecheck clean (both apps, `packages/ui`, `packages/i18n`). ESLint and Prettier clean on the changed files.
- Citizen Jest 869 passed (97 skipped), field Jest 258 passed (42 skipped); new: `test/live-indicator.test.tsx` in each app (3 tests) and 2 status-store tests in each realtime test file.

### Device check (citizen, emulator, real API + Reverb)

- Home: «مباشر» with a filled green dot under the name; screen reader reads "التحديث المباشر: مباشر". Checked dark and light, Arabic (RTL) and English (LTR, "● Live").
- Reverb stopped, app reopened: «جارٍ الاتصال…» then «غير متصل» with an empty ring. Reverb restarted: back to «مباشر» by itself after about 35 s.
- My reports header: indicator at the end side, vertically centred with the title (a `self-start` that pushed it up was removed).
- The emulator (4 GB, software GPU) killed the citizen app once for low memory (logcat `lowmemorykiller`), not an app crash.
- Field app: not checked on device (its saved login was cleared earlier; needs the owner to sign in).

### Open

- Owner device checks: field Missions header indicator; web-ops changes appearing live on both apps (TB-S7-1 "Done when").
- Track A requests still open: `authorizeChannel` `window.location` check in api-client; `VERSIONS.md` rows.
- Nothing committed.

## 2026-12-15 — S7 close-out: TB-S7-2 unit read, TB-S7-3 History tab, C3 small fixes (FR-021, FR-031, FR-033) — Implemented, uncommitted

Plan: `docs/plans/S7-mobile.md` §12, approved by the owner on 2026-12-15 with C3. Session start: `git pull --rebase` (only `docs/plans/S8.md` from Track A), baseline field tsc clean, Jest 258 passed / 42 skipped. No Track A file, package or dependency changed.

### C1 — TB-S7-2: unit read with `GET /field/unit` (FR-021)

- `unitApi.get()` (getMyFieldUnit). `useUnit()` reads `['unit','self']`; a 403 (`forbidden`, rep without a unit) is final, other failures retry once. Readers that only display the state (chip, location sender) reuse the cache (`refetchOnMount: false`, `retryOnMount: false`) so a late mount never reads twice.
- A PATCH 200 is still written to the same key (ticket order kept); a read still in flight is cancelled first, so it can never overwrite the newer answer.
- Refetch on app foreground (focus manager), on Unit/Missions tab focus (`useRefetchUnitOnFocus`) and on pull-to-refresh (Unit screen).
- Unit screen: availability preselected from the read; the "not shown yet" notice is no longer rendered; loading (cards locked, nothing checked), read error + Retry, 403 "not linked to a unit" notice (no picker, no location card); location card from the read on first render, "Last updated: never" without a fix.
- `UnitAvailabilityChip` (dot + label on `avail-{level}-bg/-fg/-border`, accessible "Unit availability: Busy") on the unit card (09) and in the Missions header next to the LiveIndicator (02). Hidden while unknown.
- On duty = availability from the server ≠ `offline`; unknown (pending, error, 403) = not on duty (D-21). The sender now also starts from the read alone (tab layout), without opening the Unit tab.
- Map preview (design 09, optional): not done (MapLibre not installed in mobile-field).

### C2 — TB-S7-3: History tab with `active=false` (FR-031)

- `missionsKeys.history = ['missions','list',{active:false}]`, `useHistoryMissions(enabled)`: infinite, 20 per page, first requested when History is opened, never shared with Active.
- `MissionTabs` controlled (both radios); `MissionsScreen` keeps the tab in local state, per-tab loading / empty (new History empty state) / error + Retry / paging / pull / tab-focus refetch; the "ordered by severity" note on Active only.
- Client sort removed (`sortMissions` and its test): both lists keep the server order (S7-G3).
- History card (design 08): severity, type, short id, labelled status badge, end time "Today 23:28" / "Yesterday 09:40" / "14 Nov 16:22" from `completed_at`/`cancelled_at` (assigned time if neither); cancelled card adds the neutral Q7 note (also in its accessible name).
- Detail: unchanged for completed (design 07) and cancelled (Q7 notice, no step buttons); "Add another action report" is hidden once the report is `closed`.
- Notification → mission lookup: the second search is now `active=false`.
- Realtime: `['missions']` prefix invalidation covers History; proved by a test (no code change).

### C3 — smaller S7 findings (FR-033)

- Photo size: whole KB below 1 MB ("30 KB", minimum 1), "1.8 MB" from 1 MB (new key `mobile.missions.action.sizeKb`).
- 422 on submit: nested `attachment.*` keys go under the photo; a 422 on a field the form does not show displays the server's field message instead of the generic `validation_failed` text. Note: the "generic error" Track A saw on 2026-12-11 came from their :8000 API without `upload_tmp_dir` (PHP temp-file failure), which the app could not map. With the correctly started API the `attachment` message already showed under the photo.
- Not done here: address line / map preview on detail and completed (MapLibre); the same 422 handling in mobile-citizen (separate session).

### i18n (new keys only, ar + en)

`mobile.missions.{historyEmptyTitle, historyEmptyBody, endedToday, endedYesterday}`, `mobile.missions.action.sizeKb`, `mobile.unit.{chipLabel, loading, loadError, noUnit, locationNever}`. `mobile.missions.historyUnavailable` and `mobile.unit.availabilityUnknown` are now unused and left in place (removal is Track A's call).

### Gates

- mobile-field: `tsc --noEmit` clean, ESLint clean, Prettier clean, Jest **294 passed / 45 skipped** (baseline 258 / 42; the 3 new skips are opt-in Prism smokes: `getMyFieldUnit` 200 and 403, `listFieldAssignments active=false`).
- `packages/i18n`: typecheck clean, Vitest 8 passed. mobile-citizen typecheck clean. Root `pnpm traceability` exit 0.
- Prism smokes not run in this session (no `pnpm mock:api` running).

### Not done / open

- **Device checks (owner)** — S7 stays open until they pass:
  - TB-S7-2: set Busy, restart the app → Busy is selected and the Missions chip says Busy; change availability from another session of unit 2 → shows after focus or pull; the location card shows the server value on first render.
  - TB-S7-3: as a rep of unit 2 «شرطة المزة 2», History lists the unit's finished missions newest first (more than the 3 rows in the contract notes, because of the 2026-12-14 tests); a completed one opens design 07, a cancelled one the neutral notice without step buttons; a realtime event updates History.
  - ar/en and light/dark on 02/08/09; compare with the PNGs (no design: unit loading/error/403, History empty/error, chip + live indicator side by side).
- Track A requests still open: api-client `broadcastingAuthUrl()` `window.location` check; `VERSIONS.md` rows (laravel-echo 2.6.3, pusher-js 8.6.0, netinfo 12.0.1).
- Nothing committed (commits only when the owner says).

### Device check by the agent (2026-12-15, Pixel_8 emulator, real API + Reverb + queue)

Setup: API `php84 -S 127.0.0.1:8000` with `upload_tmp_dir` (not `artisan serve`), `reverb:start` on 8080, `queue:work`, Metro on 8082 with the API and Reverb on `localhost` through `adb reverse` (8000, 8080, 8081, 8082). Signed in as a unit 2 «شرطة المزة 2» rep; a second session of the other unit 2 rep (police.rep, same unit) made the "change elsewhere" calls.

- TB-S7-2 passed: one `GET /field/unit` at start and one on Unit tab focus; availability preselected and the location card from the read on first render ("updated 9 Dec 16:35"); set Busy → force-stop and reopen → Missions chip Busy and Busy checked; second session sets Available → shown on Missions tab focus; second session sets Offline while the app is in the background → shown on return to the foreground; second session sets Busy → shown after pull-to-refresh on Unit. Chip checked ar/en, light/dark.
- TB-S7-3 passed: History lists the unit's 2 finished missions (the server has only 2 for unit 2, not "more than 3"), newest first as returned by `active=false`: cancelled «ابتزاز» "Yesterday 21:17" with the neutral notice, completed «انهيار» "Yesterday 20:25". Cancelled detail: Q7 notice, stepper, no step buttons. Completed detail (design 07): steps, action report, "waiting to be closed"; "Add another action report" shown because the report is `mission_completed`, not closed. Checked ar (RTL) and en, light and dark.
- C3 passed: a 135 KB photo shows "135 KB" (was "0.1 MB"). The form was left without submitting. The 422 paths were not triggered on the device (Jest only).
- Bug found and fixed: in Arabic the unselected (and any re-mounted) Active label drew «النشطة» without "(1)": Android laid it out a pixel too narrow and wrapped " (1)" onto a hidden second line (the accessibility text was right). `MissionTabs` labels now use `numberOfLines={1}`; new test "both tab labels stay on one line"; verified on the device in both states, light and dark. Gates after the fix: tsc, ESLint, Prettier clean; Jest 295 passed / 45 skipped.
- Finding, not changed (S7 P5a code): `getCurrentPosition` asks for `Accuracy.Balanced`, which on this emulator needs Google "Location Accuracy". It was off (the Google consent dialog was declined), so every fix failed even with an emulator GPS fix: the periodic sender sent nothing and "Update location now" showed "could not be determined". Location permission was granted to the field app through adb for the test.
- Not checked by the agent: a realtime event moving a mission into History (needs a dispatcher action), the 403 "no unit" and "never" states (need other data), comparison with the design PNGs.
- Device left as found: availability Available, language English, theme System. Servers, emulator and Metro left running for the owner's manual check. Nothing committed.

### Owner manual check (2026-12-15) — done

- The owner tested on the emulator with web-ops (localhost:5173) against the same API and Reverb and reported the check finished.
- A new assignment from web-ops («حادث مروري», unit 2) appeared in Active; Active stays oldest first within the same severity (S7-G3, as designed).
- Questions answered from the contract, no change: a Busy unit can be assigned (`createAssignment`: "Any unit may be chosen whatever its availability", D-21); "Update location now" stays available while Offline (Q10), while the periodic sender stops (server `location_updated_at` unchanged).
- Language switch reloads the app (RTL/LTR); the white flash comes from the OS-themed native splash, and the yellow LogBox toast (pre-existing require cycle missions ↔ notifications) is dev-only.
- Committed: `feat(i18n)` (keys) and `feat(mobile-field)` (code + tests), then this docs commit. Not pushed.
- Still open: location fix fallback when Google Location Accuracy is off (owner: not now); Track A requests (`broadcastingAuthUrl()` window.location check, `VERSIONS.md` rows); remove the two unused i18n keys (Track A).

## 2026-12-21 — Track A sync and S8 client gaps (FR-013, FR-014, FR-016, FR-017, NFR-003, NFR-020, NFR-022) — Implemented, committed

**Sync:** `/sync-track-a`, baseline `24b5244` → `84f30c2` (48 commits; S6 close-out, S7, S8). Lockfile already installed (`pnpm install --frozen-lockfile`: up to date). S7 close-out items were already on `main` (History, unit read, server order, field realtime). Details and the joint phone test: `docs/plans/S8-mobile.md` §21.

**Changed (Track B only):**
- `packages/mobile-auth/src/errors.ts`: `input_too_long` → `input_text` (replaces Track A's placeholder `null`); any 413 → `errors:payload_too_large` (S8-G2).
- `apps/mobile-citizen` ai-draft: G5 timeouts 30/90/15 s; `input_too_long` message and manual link below the composer, full text kept; review limits 4000/255 code points from `@istigaba/config`, no `maxLength` truncation; PC-1 notice above Confirm; 404 → expired message and "Back to the assistant" (owner decision 2026-12-21); outdated `ApiError.fallback` comment removed, 503 fallback unchanged.
- `packages/i18n` (new keys only): `mobile.aiDraft.review.{sharedNotice, expired, backToAssistant}`. `mobile.aiDraft.review.unavailable` is now unused and left in place.

**Gates:** mobile-citizen, mobile-field, `@istigaba/ui`, `@istigaba/mobile-auth` typecheck clean; Jest citizen 942 passed / 31 skipped with Prism (`ai-drafts.prism`, `ai-flow.prism` included), field 295 / 45; mobile-auth Vitest 84 / 16; i18n 8; ESLint and Prettier clean; root `pnpm traceability` exit 0. Prism started only for the tests, then stopped.

**Open:** joint test on a physical phone against the real backend with Track A (plan §21.2, J1–J9), incl. NFR-003 timing; "Back to the assistant" navigation (home, then `/ai-draft`) to confirm on the device. Not pushed.

## 2026-12-21 — S8 J6 input confirmed by Track A (FR-013) — Tests added, committed; real-backend run pending (joint phone session)

- Track A confirmed J6 is reachable on the real backend: `'!'.repeat(4600)` → 422 `input_too_long` with `errors.input_text`. Plan §21.2 row J6 updated with the input and expected results.
- Jest (`ai-fallback.test.tsx`, mocked API): the 4600 characters are sent once and kept exactly in the composer; message and manual link below the composer; no draft card, review, report request or automatic hand-over; the link carries the full text.
- Opt-in real-API test `real-api.ai-drafts.test.ts` (skipped without `REAL_API_URL`): 422 `input_too_long`, `errors.input_text`, mapped to `errors:input_too_long`, report list of a new citizen stays empty. Not run yet: no backend reachable on this machine; run it in the joint session.

## 2026-12-25 — S8 client close-out: J7 crash, stale draft, keyboard, labels (FR-013, FR-014, FR-016, FR-017, NFR-020, NFR-022) — Implemented; commit and push approved by the owner (2026-12-25)

Started on `449e437`; Track A's release `3bde1bb` (6 commits, no contract, shared-package or mobile source change) was then fast-forwarded in, the lockfile installed, and the suites below rerun. Before the commit, Track A's S9 release `2682e29` was fast-forwarded in as well and all suites, lint, typecheck and contract checks passed again with the same counts. Root causes and corrections: `docs/plans/S8-mobile.md` §21.3. Track A steps: §21.4.

**Changed (Track B only):**
- `packages/ui`: new `KeyboardAvoider`; `Button` label on one line, shrinks when too long.
- `apps/mobile-citizen`: `Composer`, `AssistantScreen`, `VoiceMessageScreen`, `ReviewFields` (ai-draft), `ChatScreen`, `components/Screen`.
- `apps/mobile-field`: `components/Screen` (keyboard only).
- Tests: new `ai-lifecycle.test.tsx` (15) and `keyboard-avoider.test.tsx`; additions to `ai-fallback`, `ui-primitives`, `ai-flow-harness`, `ai-flow-router`.
- Jest teardown (asked by Track A): TanStack Query's 5-minute cache timers kept Jest alive after the tests. `test/setup.ts` in both apps now unrefs them. Before: a single screen suite never exited; after: it exits by itself and the "worker failed to exit gracefully" warning is gone.
- No i18n, contract or dependency change by Track B, and no Track A file edited.

**Gates:**
- Jest citizen: 900 passed / 98 skipped, 0 failed.
- Jest field: 295 passed / 45 skipped. Prism suites run separately against `pnpm mock:api`: citizen 66 passed, field 41 passed (they are among the skipped ones above).
- mobile-auth Vitest with Prism: 88 passed / 12 skipped (the skipped ones need the real backend). i18n: 8 passed.
- Typecheck (both apps, `ui`, `mobile-auth`, `i18n`), ESLint and Prettier on the Track B folders clean; root `pnpm traceability` exit 0.
- Root tooling Vitest: 63 passed. (An earlier run had one 5 s timeout while other suites were running.)
- Native field debug build (x86_64, JDK 17): successful in 23 min. It was not installed; the emulator check used the 2026-12-12 build with the current JS. The citizen native build was not repeated (no native or dependency change).
- Not run: the `real-api.*` tests (no AI service on this machine).

**Emulator checks (Pixel_8, dev builds of 2026-12-12 with the current JS):**
- Real local Laravel with the assistant off (genuine 503): the old code crashed twice; the fixed code passed for text with the keyboard open and closed, and for voice. The recording was deleted. No report was sent.
- Local stub for `/me/ai-drafts` only (simulated AI answers, confirm returned an existing report, nothing written to the database): text and voice draft → review → confirm → Back → fresh assistant; expired draft; discard; J6 with exactly 4600 characters kept, message and manual link reachable, no draft. Arabic light and dark, English light.
- Field app against the real API: mission list and detail, password form with the keyboard, English dark. No mission action was taken.

**Limitations:** the AI service and its models are not on this machine, and its database lacks the pending S8 migration, so real drafts were not made here. Track A passed J1–J6, J8 and J9 on its emulator with the real stack (`docs/plans/S8.md`, 2026-12-24); that run predates these fixes. Chat answers 404 here (no S9 backend), so its keyboard was only covered by the shared component test. An AI-created mission and live updates in the field app were not checked natively (Jest only). No physical phone was used.

**Remaining:**
- Track B engineering for S8: none known.
- Joint: J7 and S8-04 again with the real stack, then J1–J9 on a physical phone (§21.4).
- Track A: provide the running stack.
- Deferred by the owner on 2026-12-25: speech and audio improvement.

## 2026-12-25 — S9 P4-RT: live chat, forward cursor, sign-out clearing (FR-025, FR-010, D-18, NFR-004, NFR-007, NFR-011, NFR-013) — Implemented and verified on the emulator with the real backend; joint phone acceptance pending

S8 close-out published first: `dd3bf47`, `20b5e21`, `033c1f6`, `c59a5e2`, `1304e74` on `main`; CI run 51844393632 green (secrets, JS, API, AI). Base: Track A's S9 release `2682e29`. Decisions and results: `docs/plans/S9-mobile.md` §11–§12.

**Changed (Track B only):**
- `packages/mobile-auth`: `joinReportChat` on the shared realtime client (one report UUID, no payload leaves the module, 403/404 leaves the channel).
- `apps/mobile-citizen`: `useChatRealtime`; `useChatMessages` keeps a separate forward `cursor` (S9-G4), queues one trailing read per burst of signals, drops messages on 403/404; `useRealtimeClient`; `clearCacheOnSignOut` (a session that expires now clears server data from memory, as logout did); NUL refused in the message schema.
- **Defect fixed (S9-G4):** catch-up started from the greatest message shown, so a sent message could hide an earlier unread operator message for good.
- `apps/mobile-field`: test mock only. No i18n, contract, dependency or Track A file change.

**Gates:** Jest citizen 916 passed / 102 skipped, field 295 / 45; with Prism citizen 70, field 41; mobile-auth 97 / 12 skipped; i18n 8; typecheck, ESLint, Prettier clean; traceability exit 0. Three deliberate breakages (sign-out clearing, read on signal, focus-only join) each failed the new tests.

**Emulator (Pixel_8, real Laravel, Reverb, `broadcasts` worker; operator role played over REST, not in the Web Ops UI):** operator message on screen without a touch (server read about 1 s after the send), also while typing; composer above the keyboard; send from the phone; Reverb stopped, message sent, Reverb back: caught up on reconnect (the retried broadcast had gone out earlier, to nobody); nothing read in the background, caught up on return; connection cut during a send: text kept, nothing resent, one copy stored after the manual send; report closed while writing: composer off, draft and history kept; operator sees "Anonymous Reporter". Arabic dark and English light. Three fictional reports were created in the local demo database and closed.

**AI bundle:** received (`istigaba-S8-Track-B.zip`, checksums match), installed outside the repository. Text extraction runs here on CPU (58 and 227 ms on two fictional sentences). Voice does not: Whisper large-v3 is not downloaded, FFprobe is not installed, and the standard launcher needs an NVIDIA GPU (this machine has Intel Iris Xe). The CUDA wheels were left out of the environment. Real drafts through Laravel also need the pending local migration `2026_12_14_000001_add_s8_columns_to_ai_extractions`.

**Remaining:**
- S8, Track B: none known in code. Joint: J7 and S8-04 by Track A on the real stack, J1–J9 on a physical phone.
- S9, Track B: none known in code. Joint: chat on a physical phone with Web Ops.
- To check: `mobile-field` also keeps server data in memory when a session expires without a logout.

## 2026-12-26 — S8 on the real AI stack; label truncation fixed (FR-008, FR-010, FR-013, FR-014, FR-016, FR-017, NFR-020, NFR-022) — Verified on the emulator; not committed; joint phone acceptance pending

Base `1304e74` (= `origin/main`, contains `3bde1bb`; no new Track A change). The uncommitted S9 work of 2026-12-25 is untouched.

**Local setup (outside Git):** Attempt 2 checksums match; Whisper large-v3 downloaded with the project script, every file matches its manifest; FFmpeg 9.1 (winget, approved by the owner); migration `2026_12_14_000001` applied to the local database. No NVIDIA GPU, so `s8-demo.mjs --serve` cannot run: the START-HERE §5 CPU fallback was used, with an in-memory key. No `.env` file was changed.

**Passed (Pixel_8 emulator, Arabic, real API badge; dispatcher in the real Web Ops page):**
- Text: real draft, edited, identity hidden, confirmed once: one report, live in Web Ops about 1 s after creation, "Anonymous Reporter". A second confirm over the API returned the same report.
- Voice: recording, transcript, edit, anonymous confirm, one report live in Web Ops; no identity on the detail page; recording deleted from the phone and none left on the server.
- J6: `real-api.ai-drafts.test.ts` (4600 characters); in the app 4849 characters kept, message and manual link, no draft.
- J7 / S8-01, AI process stopped, Laravel 503: text with the keyboard open and closed, clean launch, dark and light, and voice. No crash, one manual form, text kept.
- S8-04: a fresh assistant after confirm and Back, text and voice.

**Voice on this CPU (cap: 40 s for transcription):** the voice was synthetic (Windows Arabic voice, injected into the emulator), not a person. A 7 s sentence took 13–20 s with `OMP_NUM_THREADS=10` (28–29 s without) with the emulator idle. In the app it took 15 s once warm with the emulator at a lower priority; 36–55 s otherwise, and above 40 s the app fell back to the manual form. A 60 s recording took 55 s and fell back. One word was misheard ("وبدن" for "وبدنا").

**Defect fixed (Track B):** chip labels lost their last letters or word ("تسرب غاز" → "تسرب"). The 2026-12-25 `Button` correction used the same shrinking that turned out to drop words. New `LabelText` (`packages/ui`), used by `Button`, `ChoiceGroup`, `TypeStep`, `FilterChips`; whole on four visits on the emulator. New `chip-labels.test.tsx`; the old Button test moved there. Both apps use `Button` and `ChoiceGroup`; the field app was not opened natively.

**Gates:** mobile-citizen Jest 920 passed / 102 skipped, mobile-field 295 / 45 skipped, mobile-auth Vitest 93 / 16 skipped (skipped = need Prism or the real API); Jest exits by itself with no worker-shutdown warning. ESLint, Prettier, typecheck of the four Track B workspaces and traceability pass.

**For Track A:** the START-HERE §5 PHP command lacks `max_execution_time`. With the php.ini default (30 s) on Windows a slow transcription ends in a 500 instead of a draft; `docs/plans/S8.md` §3.6 already asks for ≥ 75 s. 75 was used here.

**Remaining:** J5, J8, J9, English, a human voice and a physical phone with Track A. `mobile-field` still keeps server data in memory when a session expires without a logout. Local demo data: 4 fictional AI reports left open, some unconfirmed drafts (purged after 7 days), one J6 test citizen.

## 2026-12-26 — Track A sync to `e5e8fc6` (S10/S11): live alerts list, P2-10 dispatcher session (FR-005, FR-012, FR-027) — Jest and Prism green; real API and device not run; not committed

Baseline `1304e74` → `e5e8fc6` (3 commits touch shared files). No breaking contract change for mobile. S11 needs nothing from Track B.

**Changed (Track B only):**
- `mobile-citizen/src/lib/realtime.ts` (S10-G8): `geographic_alert.received` on the existing `private-user.{id}` subscription refreshes the alerts list; a reconnect does too. The badge still follows `notification.created`. The payload is not read.
- `test/real-api.area-alerts.test.ts` (P2-10): the Dispatcher has its own client with `getAccessToken`; the manual `Authorization` header, which the shared client removes, is gone.
- `test/area-alerts.prism.test.ts` (S10-G7): the named examples `areaAlerts` and `geographicAlert`, and the 400 and 429 responses.

**Gates:** Jest citizen 921 passed / 105 skipped, field 295 / 45 skipped; Prism citizen 73, field 41; mobile-auth 93 / 16 skipped; i18n 8; typecheck, ESLint, Prettier clean. P2-10 against Prism only showed that the dispatcher request is now authenticated.

**Remaining:** run P2-10 (4 cases) on real Laravel with a queue worker on `broadcasts,notifications,alerts,default`; then badge, list, detail, notification tap, read, opt-out and foreground reconnect on a device (P2-12). `composer install` in `apps/api` first (Carbon 3.17.0).

## 2026-12-27 — S10 on real Laravel, field session expiry, first position without network location (FR-005, FR-012, FR-025, FR-027, FR-021, NFR-007, NFR-016, NFR-022) — Verified on the emulator; joint phone acceptance pending

Base `e5e8fc6`. The owner approved commit and push. Everything ran against the test database `istigaba_test`; the development database and the `.env` files were not changed.

**Changed (Track B only):**
- `mobile-field`: a session that expires now clears cached server data, as `mobile-citizen` already did (`clearCacheOnSignOut`). The new `session-expiry.test.tsx` failed without it.
- **Defect fixed, both apps:** with Google Location Accuracy off, the balanced request never answers and never tries GPS, so no position reached the server and the citizen could not receive any area alert. `getPosition` now gives it 5 s, then also asks GPS, and takes the first answer. The 15 s limit is unchanged.

**Real Laravel:** P2-10 `real-api.area-alerts.test.ts` 4 of 4. The first run failed 4 of 4: the demo accounts of the test database had an old password. `real-api.ui.test.tsx`: citizen 8 of 8, field 4 of 4; repeated runs reach the login and register limits (429), so the test cache was cleared once between runs.

**Emulator (Pixel_8, real API, Reverb, queue worker):**
- Citizen: an alert appeared in the open list without a touch, newest first; badge; detail; opening an alert lowered the unread count; notification tap opened its alert; an alert sent while the app was in the background was there on return. After opt-out the stored position was gone, the next alert had 0 recipients and nothing arrived.
- Field: with the account deactivated on the server, the next request led to the sign-in screen with its notice; another unit then signed in and saw only its own data. Positions of both units were stored.
- Citizen alerts list in Arabic and English, each light and dark. Field missions and account in English dark, account in English light, missions and unit in Arabic light.

**Gates:** Jest citizen 924 passed / 105 skipped, field 298 / 45 skipped; Prism citizen 73, field 41, mobile-auth 97; mobile-auth 93 / 16 skipped; i18n 8; repository scripts 64; typecheck, ESLint, Prettier, traceability, OpenAPI lint, generated types and tokens, both Android bundles, and `pnpm audit --audit-level high` pass.

**Limits:**
- After the location permission is granted, the first position can take up to one 60 s cycle to reach the server; until then no alert can arrive.
- The field app opens no alert from a `geographic_alert` notification (N-G6, deferred).
- Not run: a physical phone, iOS, an alert with Web Ops as the sender (the dispatcher role was played over REST).

**Remaining:** joint acceptance on a physical phone (S8 J1–J9, S9 chat, S10 alerts) with Track A.

## 2026-12-27 — S9 chat: access denied on any request, one delayed retry per signal (FR-025, NFR-007, NFR-011) — Jest and Prism green; not run on a device or on real Laravel; joint phone acceptance pending

Base `efbc394`. Track A's review of the push found two Citizen issues; S10 P2-10 is closed (Track A passed 4 of 4 independently). Decisions: `docs/plans/S9-mobile.md` §13.

**Changed (Track B, `mobile-citizen` chat only):**
- S9-G6: a 403/404 on an older page or a send now drops the thread as a denied forward read does (new `hooks/chatAccess.ts`). A read still running is cancelled first, so a late answer brings nothing back. The history and the composer go, the channel is left, nothing is resent. 409, transient errors and the cursor fix (41/42) are unchanged.
- S9-G5: a signal gets at most one delayed read after `Retry-After`; signals during the wait share it, a later signal starts again. Leaving the channel (another screen, background, expired session, lost access) or closing the chat cancels the waiting read.
- **Defect found and fixed on the way:** a chat refused by both REST and the channel was joined and read again in a loop, because the re-read hid the denial. Access now stays lost until a read succeeds.

**Tests:** red first: 21 of the new tests failed before the fix, including the five checks of the review, which also pass as written. One published test changed on purpose: "a final error (403) … the text stays" now uses 400, and a denied send asserts that the composer is gone.

**Gates:** Jest citizen with Prism 1023 passed / 32 skipped (real API); mobile-auth 93 / 16 skipped, with Prism 97 / 12 skipped; api-client 44; i18n 8; typecheck (mobile-citizen, mobile-auth, ui), ESLint, Prettier and traceability pass.

**Remaining:** joint sign-off on a physical phone with Web Ops.

## 2026-12-29 — Huawei follow-up: AI review guidance, attachments on older Android, chat denial, recording counter (FR-007, FR-014, FR-015, FR-016, FR-017, FR-025, FR-031, FR-033, NFR-007, NFR-018, NFR-022) — Jest, Prism and emulator green; Android 9 and the physical phone pending; not committed

Base `2f2e7b8`. Plan, causes and corrections H1–H8: `docs/plans/huawei-followup-mobile.md`. Track B files only; new `mobile.*` keys only; no contract, dependency, permission or backend change.

**Changed:**
- `mobile-citizen` AI review: a refused Confirm leads to the first field that needs attention and names the fields above the button; a missing or changed type asks for a look at severity and description without blocking; voice drafts show the original transcript next to the editable text.
- Both apps: photo and video picking uses the phone's files app on Android below API 30, where the system picker needs a Google Play download. A failed or unreadable choice gets a message (citizen).
- `mobile-citizen` chat: a refused-subscription signal no longer re-reads a thread whose last read was denied. The six list calls were reproduced, then fixed; the bound in the test is unchanged.
- `mobile-citizen` recorder: the counter keeps the last time while stopping and after the native limit.
- `mobile-field`: the require cycle missions ↔ notifications is gone (`textDirection`, `useDayTime` in `src/lib`).

**Tests:** red first for each correction. One published Prism assertion changed on purpose (`ai-flow.prism`, scenario 5): when the server names a field, its own message and its name above Confirm replace the general text.

**Gates:** Jest with Prism: citizen 1075 passed / 32 skipped, field 349 / 4 skipped, mobile-auth 97 / 12 skipped (all skipped tests need the real API); i18n 8; typecheck (citizen, field, mobile-auth, ui, i18n), ESLint, Prettier, traceability and both Android bundles pass.

**Real local API (development database):** `real-api.ai-drafts` and `real-api.reports` 12 of 12. Not run: `real-api.sos`, `real-api.area-alerts`, `real-api.ui` (nothing changed there).

**Emulator (Pixel_8, API 37, real API, local AI model on CPU):**
- Review: Confirm without a type, keyboard closed and open; Arabic dark, English light, 360×640 dp with 1.5× text; type and severity chosen, anonymous report stored.
- Voice draft from a synthetic clip (no person recorded): the original stayed as heard while the description was edited; Ops received only the edited description; no audio file remained.
- Manual report: picker cancelled, then photo and video sent anonymously. The Dispatcher account downloaded both over REST; the reporter was "Anonymous Reporter".
- The files-app path was forced for one run, because this image is not Android 9: a photo came back with its size. The code was restored afterwards.
- Field: mission detail with the action bar free of the development warning. No mission action was taken.
- Left in the local development database: a few fictional test citizens, drafts and reports.

**Remaining (joint, physical phone with Track A):** photo and video on Android 9 up to Web Ops; new anonymous voice review with a real recording; GPS in a manual report; interrupted chat and foreground recovery; missed Field assignment and attachment; SOS cancellation and denied GPS; S10 alerts inside, outside and with consent off. Deletion of the private recording needs a device build, not Expo Go.

**2026-12-31 — Owner-authorized joint follow-up (FR-025, NFR-022).** On Samsung SM-A065F, Android 15, Expo Go 57.0.9, restored the live channel without leaving chat. See [disconnection evidence](verification/joint-acceptance.md#31-december-foreground-chat-outage). Owner requested hiding the real API overlay. Both apps retain a localized development warning only for the mock. Each test suite failed on the original real overlay, then passed all four checks. Verified the real badge disappeared on the physical Citizen chat. Both typechecks, targeted ESLint, Prettier and traceability passed. No API target or authentication changes. S10 N-G6 Field personal alerts remain outside the approved mobile scope.

**2026-12-31 — Standalone Citizen [FR-014, FR-017, FR-018, NFR-003].** [Samsung evidence](verification/joint-acceptance.md#31-december-standalone-citizen-and-j9). Embedded debug APK installed alongside Expo Go with owner approval. Confirmed voice-file cleanup on the phone and checked server temporary storage. Three confirmed reports without GPS, only the middle one anonymous as chosen. One separate long attempt fell back under GPU pressure. Approximate J9 median 61 s, worst 201 s. Target not met. The long confirmation retained Medium instead of the scripted High. No model or timeout changes.

**2026-12-31 — [Long voice follow-up](verification/joint-acceptance.md#31-december-long-voice-review-follow-up) [FR-014–018, NFR-003].** With owner approval, pinned Review for long voice drafts and made the unedited original expandable. Added a severity reminder on unchanged types, direct navigation to severity and a return to confirmation. No automatic selection or send. The Samsung received the updated standalone build in place. Citizen 1,082 passed, Field 350, mobile-auth 97 with Prism and i18n 8. The separate live suites were opt-in. Both workspace typechecks and lint passed.

**2026-12-31 — Owner-approved NFR-011 follow-up [FR-001, FR-006, FR-007, FR-013, FR-014].** Updated real-API checks for 15 hourly report attempts and the 5/minute SOS burst. Failed validation attempts exercise the boundary without filling the dashboard. The final calls used the local demo with disposable citizens. Citizen 32/32 including J6, SOS and geographic alerts, Field 4/4 and mobile-auth 12/12. The registration limit is per IP, separate from the per-citizen report allowance. See [Track A contract notes](api/CONTRACT_NOTES_TRACK_B.md).

**31 December 2026 · Owner-authorized mobile follow-up.** Registration form, email code, image selection, identity status and rejected-pair replacement are implemented. See [Track A notes](progress.md) and [emulator evidence](verification/joint-acceptance.md). Citizen 1,086 and Field 350 with Prism. The previously skipped opt-in groups passed separately, Citizen 32 and Field 4. Mobile-auth 97 plus 12 live. Gmail delivery and the new signup flow on physical hardware were not tested. Earlier physical voice evidence remains separate.

**31 December 2026 · Citizen registration and profile (FR-001, FR-009).** The owner confirmed Gmail delivery and finished signup on Pixel 8 with test images. Verified the approved account on the emulator before signing out with permission. Added the single profile card and compact status label, refreshed login and split registration into details, document selection and email confirmation. The Arabic emulator flow preserved both sample images on Back. The OTP screen accepts Western, Arabic and Persian digits. Focused auth and profile tests passed 28/28. See the [walkthrough](verification/joint-acceptance.md#owner-mailbox-and-profile-follow-up) for the distinction between the original Gmail signup and the revised UI checks. No physical signup claim.

**31 December 2026 · Joint local regression.** Pixel 8 and the test SMTP service completed the revised registration flow. The citizen saw pending, replacement requested, pending again and verified after two decisions in Admin. Both web profiles and the mobile account were checked using fictional content. See [walkthrough](verification/joint-acceptance.md#isolated-registration-and-identity-review) and [suite results](progress.md). No new physical run.
