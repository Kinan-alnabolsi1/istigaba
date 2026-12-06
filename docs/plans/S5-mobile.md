# S5 SOS — mobile plan (Track B: mobile-citizen)

Status: **Approved by the owner on 2026-12-06**, with the recommended answer to every question Q1–Q7 (see "Questions for the owner"). Progress is logged in `docs/progress-mobile.md` (append-only). Track B never edits `docs/progress.md`.

## Context

- S3 mobile is complete on `main` (`149e25b`, `docs/progress-mobile.md` 2026-12-06 P7). S3 still has open Track A items (G1–G3, the S3 backend). S5 does not depend on them, except that viewing a sent SOS in "My reports" needs the S3 backend when the app runs against the real API.
- **Why S5:** `docs/plans/SLICES.md` gives S4 (FR-037 identity reveal) only a web-admin frontend ("web-admin reveal dialog"), so S4 has no Track B work. S5 (FR-006) lists "SOS button, 5 s countdown, offline error" for the frontend.
- **Apps:** `apps/mobile-citizen` only. `apps/mobile-field` has no S5 scope.
- **Track A state (checked 2026-12-06):**
  - `GET /settings/public` is implemented and tested (S2 B-1): it returns `{ "sos_cancel_timeout_seconds": <int> }`, seeded 5, settable from 3 to 30 by an administrator (`CONTRACT_NOTES_TRACK_B.md`).
  - `POST /me/reports/sos` exists in the contract only. `apps/api` has no route for it yet, and none for `/me/reports` either (S3 backend not started). `CONTRACT_NOTES_TRACK_B.md` has no S5 section yet. The error code `anonymous_sos_not_allowed` is listed as "Backend emits it today: no (S5)".
- Today `src/features/sos/index.ts` is `export {}`, and the home screen hides the SOS banner (S3 D2).
- Screens are built and tested against Prism (`pnpm mock:api`, app script `start:mock`). They are wired to the real API when Track A's S5 backend lands.

## Requirements (sources, read-only)

| Source | Rule |
|---|---|
| SRS FR-006 | The app tries to get the location, shows a 5 s cancellation window, then sends if not cancelled. If the location cannot be determined, the user is told. |
| SRS FR-036 | The administrator can change the SOS cancellation timeout. |
| D-09 | The countdown is client-side only. No report exists during it, so a cancel sends nothing. The location is optional. |
| D-10 | `Idempotency-Key` (UUID) is required. A replay with the same key returns the original report with 200 and never creates a second one. |
| D-11 | An SOS report always gets `severity = critical`, set by the server. |
| D-12 | `GET /settings/public` exposes only `sos_cancel_timeout_seconds`. |
| D-25 | The type is the seeded `SOS عام`, chosen by the server. The client never sends a type. |
| D-32 | No OS push, no background location. |
| FR-009 / root `CLAUDE.md` | No anonymous SOS. The body never contains `is_anonymous`: the server answers 422 `anonymous_sos_not_allowed` even for `false`. |
| Root `CLAUDE.md` §4 | Offline, the SOS fails fast with a localized error. It is never queued silently. |
| `apps/api/CLAUDE.md` rate limits | SOS create: 3/min, 10/hour per user. Idempotent replays do not count. 429 carries `Retry-After`. |
| `apps/mobile-citizen/CLAUDE.md` | Countdown length from `sos_cancel_timeout_seconds`; send with `Idempotency-Key`; foreground location only. |

## Owner decisions (2026-12-06)

1. **Design pages:** pages 4–5 (ar) and 20–21 (en) of the original citizen mockup PDF are exported to `apps/mobile-citizen/design/06-sos-countdown.{ar,en}.png` and `07-sos-sent.{ar,en}.png`, and listed in `INDEX.md`. The error states, the "sending" state and the other location panel states have no page. They are built from the tokens and marked **no design, needs review**.
2. **Location during the countdown:** only the permission the app already has is used. The countdown is never paused, and no permission prompt is shown on the SOS screen.
3. **Offline detection:** at send time, from the network error of the shared Axios client. No new library.
4. **After success:** a "SOS sent" screen with a "Track report status" button.
5. **Back and background during the countdown:** Back cancels. Moving the app to the background keeps the countdown running; if it reached zero meanwhile, the SOS is sent when the app comes back.
6. **Home layout:** the "Security report" card stays full width until S10 (the area alerts card stays hidden).
7. **SOS without `location_text`:** show "Location attached" or "No location" instead of the address line.

**Already decided earlier and applied here:**
- S3 D1: type names are stored Arabic text in both languages, so the English pages' "General SOS" renders as `SOS عام`.
- S3 D2: parts of later slices stay hidden: the chat button on page 07 (S9), the notification bell, the AI assistant card and the area alerts card on page 01 (S6, S8, S10).
- S3 D3 and S3 owner decision 3: no map until an EAS dev build exists, and no reverse geocoding. The place name in pages 06 and 07 ("Mazzeh, Damascus") is not available, so the location panel and card show the coordinates only (Latin digits, LRM, as in S3).

## Track B boundaries (hard)

**May edit:**
- `apps/mobile-citizen/**`
- `packages/ui/**`: only if a primitive is clearly generic (likely none: the countdown ring is SOS-specific and stays in the app)
- `packages/mobile-auth/src/react.ts` and its tests: only for Q1 (pass a UUID generator to `createApiClient`)
- `packages/i18n/src/locales/{ar,en}.ts`: append `mobile.sos.*` and a few `mobile.reports.*` keys inside the existing `mobile` block. No existing key is edited, renamed, reordered or reformatted.
- `docs/engineering/VERSIONS.md`: append a row only if Q1 adds a dependency
- `pnpm-lock.yaml`: regenerated by `npx expo install` / `pnpm install` only
- `apps/mobile-citizen/design/*`, `docs/plans/S5-mobile.md`, `docs/progress-mobile.md`

**Never:**
- `packages/api-types`, `packages/api-client`, `packages/config`, `packages/web-ui`; the rest of `packages/mobile-auth`
- `docs/api/openapi.yaml`, `docs/api/CONTRACT_NOTES_TRACK_B.md`, `docs/progress.md`, `eslint.config.js`
- CI, tooling, `apps/api|ai-service|web-*`, `apps/mobile-field`

## Scope

**In (FR-006, plus the SOS parts of FR-010 display):**
- Home: the "Emergency now" banner with the SOS button (page 01).
- The SOS countdown screen (page 06) with the location panel.
- Sending: one `POST /me/reports/sos` with an `Idempotency-Key`, the location when available.
- The "SOS sent" screen (page 07).
- The error states (offline, 429, server error, other) with retry using the same key.
- SOS reports in "My reports", the home "active report" card and tracking: the location line rule (decision 7).

**Out:**
- Chat (S9), notifications and realtime (S6), area alerts (S10), AI assistant (S8).
- Map display on the sent screen (MapLibre needs an EAS dev build) and reverse geocoding.
- Any server-side cancel (D-09: none exists).
- Haptics, sounds, or calling a phone number (not in the requirements or the design).
- Any contract, backend or `api-client` change.

## Contract facts used (from `openapi.yaml`, read-only)

| Op | Path | Notes |
|---|---|---|
| `getPublicSettings` | `GET /settings/public` | `PublicSettings { sos_cancel_timeout_seconds?: integer }`. No `required`, no example. Any role. Implemented (S2 B-1). |
| `createSosReport` | `POST /me/reports/sos` | Header `Idempotency-Key` (required, `format: uuid`). Body `CreateSosRequest { location?: GeoPoint \| null }`, `additionalProperties: false`. **201** `CitizenReport` (created), **200** `CitizenReport` (replay). 400, 401, 403, 422 (`anonymous_sos_not_allowed`), 429 (`Retry-After`), 500. Citizen only. `x-rate-limited: true`. Not implemented in `apps/api`. |
| `getMyReport` | `GET /me/reports/{reportId}` | Used by "Track report status" (existing S3 screen). |
| `listMyReports` | `GET /me/reports` | `CitizenReportSummary` has `location_text` but **no `location`** (see gap S5-G3). |

**What Prism returns today (checked 2026-12-06 with `pnpm mock:api`):**
- `GET /settings/public` → `{"sos_cancel_timeout_seconds":0}` (no example in the contract).
- `POST /me/reports/sos` → **200** by default (the replay response). `Prefer: code=201` gives 201. The generated body does not follow D-11 (`is_anonymous: true`, `severity: "low"`, placeholder text).
- Missing `Idempotency-Key` → 422 with Prism's generic validation example. The real server's answer (400 or 422) is not documented (S5-G1).
- `Prefer: code=429` → 429 with `Retry-After: 0`.

So the app treats 200 and 201 the same, never relies on the response's `is_anonymous` or `severity` values for logic, and falls back to 5 s when the timeout value is not usable (Q2).

## Design pages

Pages are in `apps/mobile-citizen/design/` (`INDEX.md`). The `.en.png` pages set the layout, the `.ar.png` pages are checked for RTL and Arabic copy, and dark mode uses `DESIGN_TOKENS.md`. Per §2 rule 5, the SOS screen stays saturated red in both modes (`--sos-surface` `#9B1C1C` light, `#7A1515` dark).

| Page | S5 build |
|---|---|
| 01 Home | The "Emergency now" banner at the top (`--sos-surface`, `--radius-2xl`): title, body with the countdown length from settings (Q2, Q3), and the 112 px white SOS button (`--sos-button-bg`, `--sos-button-fg`, 8 px `--sos-button-ring` halo, `sos-label` "SOS" in Inter). The whole card is one button (accessible label + hint). Then the full-width "Security report" card (decision 6), "Manual report" and "Your active report" as in S3. |
| 06 Countdown | Full screen, no header, light status bar. "SOS" label; heading "Sending your emergency request in"; the ring (track `--sos-ring-track`, white progress arc, linear per second; one step per second under reduced motion, §7.5) with the digit (`display-sos`, Inter, tabular, Latin digits in both languages) and the plural "seconds" unit; the location panel (`--sos-panel`); the info note (identity and highest severity, no anonymous SOS); the white "Cancel request" button (64 px) with the footnote "Nothing is sent if you cancel before the countdown ends". |
| 07 Sent | Header "SOS request" with a back arrow (back → home). Success mark, title "Your SOS request was sent", body "The operations room has your request. Stay somewhere safe." Summary card: type name (stored Arabic), short id (first 8 characters, upper case, LRM), severity badge (existing `SeverityBadge`), status badge (existing `StatusBadge`), time. Location card **without the map** (D3): "Location sent" + coordinates, or "No location" (no design, needs review). "Track report status" (secondary button) opens `/reports/[id]`. The chat button is hidden (S9). |
| 04 My reports | SOS rows: no address line (no `location_text`); see Q4 for the "Location attached / No location" line, which the list data cannot support today. |
| 05 Tracking | For an SOS report: severity "Critical" badge (already shown when `severity` is set); in place of the address line, "Location attached" + coordinates or "No location" (decision 7; `CitizenReport.location` is available here). |

**Not in the mockups, built from the tokens (no design, needs review):**
- Location panel states other than "Location found": locating, location access off, location could not be determined. Same panel, icon and text, no check mark.
- The "sending" state: after zero, the ring is full, the heading reads "Sending your emergency request…", and the cancel button is replaced by a disabled "Sending…" state (a request in flight cannot be cancelled).
- Error states on the red screen: a callout-style panel (`--sos-panel`, white text, an icon and a text, never colour alone) with the message, a white "Try again" button and a secondary "Back to home". Offline: "No connection. Your SOS was not sent." 429: "Too many requests. Try again in N s." (the button is disabled until then). Server or unknown error: "Your SOS could not be sent." 422 or any other final error: the localized `errors:<code>` message and "Back to home" only.
- The sent screen without location.
- The SOS line in tracking ("Location attached" / "No location").

## Design

### A. Structure (`apps/mobile-citizen`)

```
app/
├── sos/index.tsx              → SosCountdownScreen (Stack, protected, no header)
└── sos/sent/[id].tsx          → SosSentScreen      (Stack, protected)
src/features/sos/
├── api/sos.api.ts             createSosReport(body, idempotencyKey), getPublicSettings
├── hooks/
│   ├── usePublicSettings.ts   TanStack Query ['public-settings']
│   ├── useSosTimeout.ts       valid integer 3..30 → that value, otherwise 5 (Q2)
│   ├── useSosLocation.ts      permission check (no prompt) + one silent fix
│   └── useSosFlow.ts          state machine: countdown → sending → sent | error
├── components/                SosBanner, CountdownRing, LocationPanel, SosNote, SosErrorPanel,
│                              SentSummaryCard, SentLocationCard
├── screens/                   SosCountdownScreen, SosSentScreen
└── index.ts                   SosBanner + screens
```

- `AuthGate` adds `sos/index` and `sos/sent/[id]` to the `signedIn` guard. Signing out or a session end unmounts the countdown, which cancels it.
- Server state:
  - `['public-settings']` is prefetched when the home screen mounts. The SOS screen never waits for it: if no value is cached when the countdown starts, it uses 5 s (Q2).
  - After a send, the returned `CitizenReport` is written to `['my-report', id]` and `['my-reports']` is invalidated. The sent screen reads `['my-report', id]`, so it needs no extra request. No report data goes to Zustand or AsyncStorage.
- The countdown → sent move uses `router.replace`, so Back on the sent screen never returns to the countdown.

### B. Countdown and background (decision 5)

- The countdown works from a **deadline** (`startedAt + timeout`), not from counting ticks. The digit is `ceil((deadline - now) / 1000)`, refreshed each second.
- Leaving the screen before zero by any means (the Cancel button, Android Back, the iOS back gesture, sign-out) cancels: the timer is cleared and nothing is sent.
- Background: the timer may stop while the app is in the background. On `AppState` `active`, the flow checks the deadline: if it has passed, it sends at once (once); otherwise the countdown continues with the right digit. If the OS kills the app in the background, nothing is sent (no SOS data is ever persisted). This is listed under Risks.
- The SOS button on home opens the screen once: a second tap while it is opening does nothing.

### C. Location (decision 2)

- On mount: `getLocationPermission()` (no prompt).
  - `granted` → `getCurrentPosition({ silent: true })`. `silent` stops Google's "Location Accuracy" dialog from covering the countdown (P5 finding).
  - Anything else → the panel says location access is off and the SOS will be sent without a location.
- The fix runs in parallel with the countdown and never delays it. At zero, the body has the fix if it arrived, otherwise `location: null` (FR-006: the panel already told the user).
- Q7: whether to use a recent last-known position when no fix arrived by zero.
- Coordinates are never logged. The foreground 60 s sender (S3 P5) already runs app-wide while consent is on; S5 adds nothing to it.

### D. Sending, retry and errors

- Exactly one request in flight. Body: `{ location }` only. Never `is_anonymous`, never a type or description.
- `Idempotency-Key`: one UUID per **SOS attempt**, created when the countdown starts. "Try again" after an error reuses the same key (D-10), so a request that reached the server but lost its answer cannot create a second report. A new SOS from home gets a new key. The 401 refresh retry in `api-client` resends the same headers, so the key stays the same there too.
- Results:
  - 201 or 200 → sent screen.
  - Status 0 (no connection or timeout) → offline error, not queued.
  - 429 → retry time from `retryAfterSeconds` (NFR-011).
  - 5xx → "could not be sent", with retry.
  - 422 (including `anonymous_sos_not_allowed`, which the app never causes), 403 or any other code → the localized `errors:<code>` message, no retry.
  - 401 after a failed refresh → the session ends and `AuthGate` shows login (existing S1 behaviour).
- Q6: "Try again" sends at once, without a new countdown.
- **UUID source (Q1):** `api.withIdempotencyKey()` uses `crypto.randomUUID` unless the client was created with `generateId`. Expo SDK 57's runtime polyfills (`expo/src/winter`) do not include `crypto.randomUUID`, and Hermes does not provide it, so calling it without a generator would likely throw on the device. This is checked on the emulator in P1 before any SOS code relies on it.

### E. i18n (`packages/i18n`, append only, ar + en)

- `mobile.sos.*`:
  - home: title, body with `{{seconds}}`, accessibility hint;
  - countdown: label, heading, `seconds` with i18next plural forms (Arabic needs zero/one/two/few/many/other), note, cancel, cancel footnote, sending;
  - location panel: locating, found, access off, unavailable, "will be sent without location";
  - sent: header, title, body, location sent, no location, track button;
  - errors: offline, rate limited `{{seconds}}`, failed, try again, back to home.
- `mobile.reports.location.{attached,none}` for tracking (decision 7).
- The parity test must stay green. Track A is told about the new keys.

### F. Accessibility and theme

- The countdown screen announces the start and the remaining seconds (an Android polite live region; an announcement on iOS). Focus starts on "Cancel request".
- Reduced motion (`AccessibilityInfo.isReduceMotionEnabled`): the ring steps once per second.
- Severity and status always pair colour with text and an icon (existing badges). Error panels carry an icon and text.
- Light and dark: the SOS surfaces use the `sos-*` tokens (fixed red); the sent screen uses the normal card tokens. No hard-coded colours.
- RTL: logical properties; the ring progress direction mirrors as in page 06 ar.

## API contract gaps: hand-off list for Track A

| # | Gap | Mobile handling until resolved |
|---|---|---|
| S5-G1 | Idempotency edge cases are not documented: the answer to a missing key (400 or 422), the same key with a different body, and a second request while the first is still running. | The app always sends a key, keeps one body per key, and sends one request at a time. Please document the server rules. |
| S5-G2 | `PublicSettings` has no `required` and no example, so Prism returns `0`. The `createSosReport` 201/200 bodies have no example that follows D-11, and no 422 example shows `anonymous_sos_not_allowed`. | Fallback to 5 s (Q2). The app's logic does not read `severity` or `is_anonymous` from the response. Tests use their own fixtures. Please add the examples. |
| S5-G3 | `CitizenReportSummary` (list) has no `location` or `has_location`, so "My reports" and the home active-report card cannot show "Location attached / No location" for an SOS (owner decision 7). | Q4. Changing the contract needs the owner's approval and Track A. |
| S5-G4 | No route for `POST /me/reports/sos` (and none for `/me/reports`) in `apps/api`; no S5 section in `CONTRACT_NOTES_TRACK_B.md`. | Prism until Track A ships S3 and S5. Then the real-API smoke and an opt-in `real-api` SOS test. |

## Questions for the owner (before coding)

**Answered 2026-12-06, all with the recommendation:** Q1 (a) `expo-crypto` if the device lacks `crypto.randomUUID`; Q2 yes; Q3 (b); Q4 (a); Q5 (a); Q6 (a); Q7 (b), last-known position at most 2 minutes old.

Original questions:

- **Q1 — UUID for `Idempotency-Key`.** If P1 confirms that `crypto.randomUUID` is missing on the device: (a) add `expo-crypto` (SDK 57 version via `npx expo install`, a new dependency) and pass its `randomUUID` as `generateId` from `packages/mobile-auth` (Track B) to `createApiClient`; (b) a local UUID v4 built on `Math.random`. **Recommended: (a).** It is the Expo module made for this; (b) is not a strong random source. If the device already has `crypto.randomUUID`, nothing is added.
- **Q2 — Countdown length when the setting is not usable.** Use the value if it is an integer from 3 to 30 (the server's range); otherwise (missing, failed request, not loaded yet, 0 from Prism, out of range) use 5 s, the SRS default. Never wait for the request before starting. **Recommended: yes.**
- **Q3 — Home banner copy.** The design text says "One press sends an immediate help request with your current location. You get 5 seconds to cancel." (a) Keep it, with the number taken from the setting; (b) also change "with your current location" to "with your location when it is available", because FR-006 only *tries* to get the location. **Recommended: (b)**, so the text never promises a location the app may not send.
- **Q4 — SOS rows in "My reports" and the home active-report card** (gap S5-G3). (a) Show no location line on these SOS rows now; tracking and the sent screen show "Location attached / No location"; ask Track A for a contract field later. (b) Wait for a contract change before building the rows. **Recommended: (a).** Decision 7 still holds on every screen that has the data, and nothing waits on Track A.
- **Q5 — Feedback after cancelling.** (a) Go back home with no message (the footnote already says nothing is sent); (b) a short "SOS cancelled" message on home. **Recommended: (a).**
- **Q6 — "Try again" after an error.** (a) Send at once with the same key, no new countdown; (b) start a new countdown. **Recommended: (a).** The user already chose to send, and the same key prevents a duplicate.
- **Q7 — No fix by zero.** (a) Send `location: null` (strictly decision 2); (b) if the device has a last-known position from the last 2 minutes (`expo-location`, already installed), send it and show "Location found". **Recommended: (b).** A GPS fix often takes longer than 5 s, and a 2-minute-old position is usually accurate. It needs your yes because it sends a position that is not live.

## Tasks (in order, each test-first)

| # | Task | FR/NFR |
|---|---|---|
| T1 | Device check of `crypto.randomUUID`; Q1 outcome (dependency + `generateId`, or nothing) | FR-006 |
| T2 | i18n: `mobile.sos.*`, `mobile.reports.location.*` (ar/en, parity green) | FR-006, NFR-022 |
| T3 | `features/sos/api`, `usePublicSettings`, `useSosTimeout`; routes and `AuthGate` | FR-006, FR-036 |
| T4 | `useSosFlow` (deadline, cancel, background, one request, key per attempt) and `useSosLocation` | FR-006, FR-009 |
| T5 | Countdown screen (page 06): ring, digit, location panel states, note, cancel, Back | FR-006 |
| T6 | Send result handling: sent screen (page 07), error panels, retry with the same key | FR-006, NFR-011 |
| T7 | Home banner (page 01) and the SOS location line in tracking (and in the list, per Q4) | FR-006, FR-010 |
| T8 | Gates, Prism smoke, emulator pass, progress entry | — |

## Phases

Every phase ends with the same gate as S3 (`docs/plans/S3-mobile.md`, "Phases"):
1. tests first (red), then the code (green);
2. citizen typecheck, ESLint and Prettier on the touched paths, citizen Jest (`--forceExit`), the i18n parity test when i18n changed, `pnpm traceability`;
3. Prism smoke where listed;
4. emulator check in Expo Go (`start:mock`) for UI phases: ar/RTL and en/LTR, Light and Dark;
5. a short report, then the question **commit and push?**;
6. on "yes": a `docs/progress-mobile.md` entry, explicit `git add <paths>`, one commit, `git pull --rebase origin main` (re-run the checks if it brought `packages/*`, `pnpm-lock.yaml` or `eslint.config.js` changes), `git push origin main`.

| Phase | Tasks | Tests (names carry the IDs) | Prism smoke | Emulator | Commit |
|---|---|---|---|---|---|
| P0 (done, uncommitted) | Design pages 06–07, `INDEX.md`, this plan | — | — | — | `docs(mobile-citizen): S5 design pages and plan [FR-006]` (on approval) |
| P1 | T1, T2 | i18n parity; `FR-006 an SOS attempt gets a UUID Idempotency-Key` | — | UUID generator check | `feat(i18n): mobile SOS strings [FR-006,NFR-022]` (+ `build(mobile-citizen): add expo-crypto for idempotency keys [FR-006]` if Q1 (a)) |
| P2 | T3, T4, T5 | countdown length, cancel paths, background, location states, body shape | `getPublicSettings` | countdown, cancel, Back, background and return, location off | `feat(mobile-citizen): SOS countdown [FR-006]` |
| P3 | T6 | send once, 201/200, offline, 429, 5xx, 422, retry key, sent screen, back to home | `createSosReport` (default 200 and `Prefer: code=201`) | full send, sent screen, track button, offline (airplane mode) | `feat(mobile-citizen): SOS send and sent screen [FR-006,NFR-011]` |
| P4 | T7 | home banner, tracking location line, list rows per Q4 | `listMyReports`, `getMyReport` | home in ar/en, Light/Dark; SOS report in list and tracking | `feat(mobile-citizen): SOS home entry and SOS report display [FR-006,FR-010]` |
| P5 | T8 | the whole citizen, i18n, ui and mobile-auth suites | all of the above | the full flow (Verification) | `docs: S5 mobile progress [FR-006]` |

## Tests first (red → green), IDs in names

**Jest + RNTL (`apps/mobile-citizen/test/`), API, location and `AppState` mocked, fake timers:**
- `FR-006 the countdown length comes from sos_cancel_timeout_seconds; a missing, failed, zero or out-of-range value uses 5 s and the countdown never waits for it`
- `FR-006 cancelling before zero sends nothing: the cancel button, Android back and leaving the screen`
- `FR-006 at zero it sends POST /me/reports/sos exactly once with an Idempotency-Key`
- `FR-006 FR-009 the SOS body contains only location and never is_anonymous`
- `FR-006 location permission not granted: no prompt is shown, the panel says it will be sent without location, and location is null`
- `FR-006 the fix arrives before zero: the panel shows the coordinates and the body carries them`
- `FR-006 no fix by zero (timeout or unavailable): the panel says so and the SOS is sent without location` (plus the Q7 case if approved)
- `FR-006 backgrounded past zero: sent once when the app returns; returning before zero continues the countdown`
- `FR-006 offline fails fast with the localized message and nothing is queued; try again reuses the same Idempotency-Key`
- `FR-006 NFR-011 429 shows the retry time and disables try again until it passes`
- `FR-006 a server error offers try again with the same key; a 422 shows the localized message without retry`
- `FR-006 both 201 and 200 open the sent screen with the short id, the critical severity, the received status and the location line`
- `FR-006 back from the sent screen goes home, never to the countdown; track report status opens the report`
- `FR-006 a new SOS from home uses a new Idempotency-Key`
- `FR-006 the home banner shows the countdown length from settings and opens the countdown once`
- `FR-010 an SOS report in tracking shows "Location attached" with coordinates, or "No location"`
- `NFR-022 SOS strings exist in ar and en, including the Arabic plural forms of "seconds"`
- `NFR-022 under reduced motion the ring steps once per second`

**Prism smoke (opt-in, `PRISM_URL`):** `getPublicSettings`, `createSosReport` (default 200 and `Prefer: code=201`).

## Git workflow (Track B)

- `git pull --rebase origin main` at the start and before every push. No force push.
- Explicit `git add <paths>`. Commits only when the owner says so. Proposed series:
  0. `docs(mobile-citizen): S5 design pages and plan [FR-006]` (design PNGs, `INDEX.md`, this plan)
  1. `build(mobile-citizen): add expo-crypto for idempotency keys [FR-006]` (only if Q1 (a); with `packages/mobile-auth`, `pnpm-lock.yaml`, VERSIONS.md)
  2. `feat(i18n): mobile SOS strings [FR-006,NFR-022]`
  3. `feat(mobile-citizen): SOS countdown [FR-006]`
  4. `feat(mobile-citizen): SOS send and sent screen [FR-006,NFR-011]`
  5. `feat(mobile-citizen): SOS home entry and SOS report display [FR-006,FR-010]`
  6. `docs: S5 mobile progress [FR-006]`
- Commit 2 touches `packages/i18n`, so Track A is told about the new keys, together with S5-G1..G4.

## Risks

- **App killed in the background during the countdown:** nothing is sent, because no SOS data may be persisted. This follows decision 5; the user sees home on the next launch.
- **No UUID generator on the device:** handled by T1 before any SOS code relies on it.
- **Cold GPS:** with a 5 s countdown many first fixes will not arrive in time. Q7 covers this; either way the user is told.
- **Expo Go:** location and timers work in Expo Go 57, so the flow can be checked on the emulator. Native permission texts and the map still need a dev build.
- **Real API later:** S5-G1 may change error handling at the edges; the result handling sits in one function.

## Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (citizen, i18n, ui, mobile-auth), `pnpm traceability`.
- Prism smoke with `pnpm mock:api` running.
- Emulator (Expo Go, `start:mock`): start an SOS and cancel (button and Back); let it send; background during the countdown and return before and after zero; location off; airplane mode; sent screen and "Track report status"; home banner; ar/RTL and en/LTR; Light and Dark. Compare with pages 01, 06 and 07 and list every difference with its reason.
- Real API: waits for Track A's S3 and S5 backends, then an opt-in `real-api` SOS test like S1.
