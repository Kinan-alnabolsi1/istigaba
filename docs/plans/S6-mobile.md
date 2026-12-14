# S6 Ops workflow + realtime — mobile plan (Track B: mobile-citizen, mobile-field)

Status: **Approved by the owner on 2026-12-06**, with the answers to Q1–Q10 recorded in §10.3 ("Owner decisions"). The packages in §11 are approved in principle only: nothing is installed and `VERSIONS.md` is not changed until P4 starts after Track A answers. The Track A requests (§10.2) are still open. Progress is logged in `docs/progress-mobile.md` (append-only). Track B never edits `docs/progress.md`.

Labels used: **Confirmed** (stated in the roadmap, SRS, contract or an approved decision), **Proposed** (this plan's suggestion), **Needs Confirmation**, **Blocked by Track A**, **No Design**.

## 1. Purpose and scope

### Why S6 now

- `docs/plans/SLICES.md` (approved) defines **S6 Ops workflow + realtime, FR-011, FR-024, FR-028, FR-038**:
  - backend: review/edit/status transitions (409), notifications, Reverb channels/events, auth for channels;
  - frontend: "queue live updates, notification center";
  - exit criterion: "Privacy suite covers WebSocket + notifications".
- S4 had no Track B work (web-admin only). S5 (SOS) is complete on Track B (`d7c5bc6`), with S5-G1..G4 still open for Track A.
- **Confirmed:** the slice's mobile work is the **notification center** and the **realtime foundation**. "Queue live updates", review, edit (FR-024) and close (FR-028) are Dispatcher actions in `apps/web-ops` (Track A). Mobile only *shows their effects* to the reporter.

### Requirement → mobile meaning

| FR | SRS text (summary) | Mobile meaning | Apps | Status |
|---|---|---|---|---|
| FR-011 | Notify the citizen of important updates (status update, assignment to a unit, closure); the notification is linked to its report | In-app notification centre: list, unread badge, mark read, mark all read, open the linked report | citizen | Confirmed |
| FR-011 | Contract roles for `/me/notifications*`: Citizen, Dispatcher, Field Unit Representative, System Administrator | The same notification centre in the field app | field | Confirmed (owner Q1: build in S6). No field notification is created before S7 (assignments), so S6 shows Prism data only |
| FR-038 | Automatic reporter notification on assignment, mission status update and closure; it reaches the reporter **even when anonymous** | Notifications of the citizen's own anonymous reports are shown like any other; nothing in the app hides them | citizen | Confirmed |
| FR-024 | Dispatcher edits report data (audited) | No mobile action. The citizen's tracking screen shows the current data after a refetch or a realtime update | citizen (read only) | Confirmed |
| FR-028 | Dispatcher closes with a mandatory reason and the reporter is notified | No mobile action. The `closure` notification (FR-038) and the closed state with its reason in tracking (already built in S3, D-26) | citizen (read only) | Confirmed |
| FR-010 (live) | Track status; REALTIME_EVENTS §3.2 sends `report.status_changed` to the reporter | Tracking, My reports and the home active card refresh when an event arrives | citizen | Confirmed (event), **Blocked by Track A** (transport, see §10.2) |

### In scope (approved)

- `mobile-citizen`: notifications screen (design 08), the home bell with unread badge in the home header only (design 01, Q9), mark read / mark all read, open the linked report or show a gentle notice when there is none (Q5), refetch on screen focus and app foreground (Q4), the realtime connection on `private-user.{id}` (`notification.created`, `report.status_changed`, and the reporter forms of `assignment.created` / `assignment.reassigned`) that only invalidates queries.
- `mobile-field` (Q1): Notifications tab and screen (design 10), mark read / mark all read, gentle notice on tap (no openable target in S6), refetch on focus and foreground; realtime on its own `private-user.{id}` for `notification.created` (Q3, pending Track A N-G7), with `private-field-unit.{id}` kept for unit events in S7.
- Shared: the realtime client factory and its lifecycle in `packages/mobile-auth` (Q6), new `mobile.notifications.*` i18n keys.

### Out of scope

See §12.

## 2. Sources of truth (read-only in this slice)

| Source | Used for |
|---|---|
| `docs/plans/SLICES.md` | S6 scope and exit criterion |
| `docs/srs.md` FR-010, FR-011, FR-024, FR-028, FR-038, §7 status rules | Requirements |
| `docs/api/openapi.yaml` | `listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `Notification`, `NotificationType`, `PageMeta.unread_count`; `startReportReview`, `closeReport`, `updateOperationsReport` and the mission transitions (where notifications are created) |
| `docs/api/REALTIME_EVENTS.md` | Channels, envelope, events §3.2–3.5 and §3.9, privacy rules §2, resync with REST |
| `docs/api/API_REQUIREMENTS_TRACEABILITY.md` | FR-011 = endpoints + WebSocket + backend logic; FR-038 = backend logic + notification endpoints |
| `docs/api/API_DESIGN_DECISIONS.md` | D-21 (unit reps get `assignment` notifications), D-22b (no chat or cancellation notification type; unit cancellation is an `assignment` notification), D-32 (no OS push), privacy matrix ("Notifications" and "Real-time events" rows) |
| `docs/api/CONTRACT_NOTES_TRACK_B.md` | "WebSocket events: realtime starts in S6"; `/me/notifications` is contract only (no backend) |
| `docs/erd_v1.1.dbml` `notifications` | `title varchar(150)` and `body text` are stored text (see N-G1) |
| `docs/design/DESIGN_TOKENS.md` | `--link` (unread dot, "Mark all read"), `--surface-raised` (unread rows), `micro` (count badge), `--live-dot` |
| `docs/engineering/VERSIONS.md` | `laravel-echo` 2.6.3 / `pusher-js` 8.6.0 recorded for S6; Expo SDK 57 |
| `docs/engineering/API_ENVIRONMENTS.md` | "From S6, also `php artisan reverb:start` and `php artisan queue:work`" |
| `apps/mobile-citizen/CLAUDE.md`, `apps/mobile-field/CLAUDE.md` | Feature `notifications`; realtime channels per app; `lib/` holds echo |
| `apps/mobile-citizen/design/` 01, 05, 08; `apps/mobile-field/design/` 10 | Layout |

## 3. Current state (checked 2026-12-06 at `d7c5bc6`)

### Repository and Track A

- `main` = `origin/main`, clean tree. Every commit after the sync baseline `b22c645` is by the Track B developer (S3 close, S5). No Track A commit since then, so `/sync-track-a` was not run.
- Track A last shipped S2 (web-admin, 2026-12-04). `apps/api` has routes for S1 and S2 only. `app/Modules/Notifications` holds only `.gitkeep` files and an empty `routes.php`. No Reverb install, no `routes/channels.php` channels, no broadcast events.
- No `laravel-echo`, `pusher-js` or `@react-native-community/netinfo` in any `package.json` or in `pnpm-lock.yaml`.
- `packages/api-types` has the notification operations and schemas (generated). There are **no TypeScript types for WebSocket events**.
- `packages/i18n` has no notification keys (shared or mobile).

### mobile-citizen (reusable)

- Expo Router: `(tabs)` = `index` (home), `reports`, `profile`; stack routes `reports/[id]`, `reports/new`, `sos/*`, `profile/*`, all guarded in `AuthGate`.
- `features/notifications/index.ts` is an empty stub (`export {}`).
- `features/my-reports`: `myReportsKeys` (`['my-reports', …]`), `useMyReport`, `useReportDates` (Latin digits, "Today hh:mm", ar/en), `StatusBadge`, `BackHeader` (with `backLabel`). Tracking already shows the close reason (D-26) and the timeline.
- `HomeScreen`: SOS banner, security card, manual report, active report card. The bell is hidden (S3 D2).
- `packages/mobile-auth`: session controller with `getAccessToken()`, single-flight refresh, session states (`signedIn`, `signedOut`, `offline`), `createMobileAuth` with TanStack Query hooks, `resolveApiTarget` (`mock` | `api`).
- `src/lib/api.ts` (api-client wiring, `newIdempotencyKey`), `src/services/*` (location, audio, media, secure-store), Zustand stores for theme and language only.
- TanStack Query's `focusManager` is **not** wired to `AppState`, so queries do not refetch when the app returns to the foreground.
- Tests: Jest + RNTL (30+ suites), opt-in Prism smoke (`PRISM_URL`) and real-API suites (`REAL_API_URL`).

### mobile-field (reusable)

- `(tabs)` = `index` (`HomePlaceholder`) and `profile` (Account, navy `AppBar` with the `field-header` tokens). Lucide tab icons with the 3 px active indicator.
- `features/notifications`, `features/missions`, `features/unit`: empty stubs.
- No `src/services/location` yet (S7), no `lib/format`, no dates helper.
- Jest 24 passed + 4 skipped.

### What S6 must add

- Citizen: notifications API, hooks and screen; bell and badge on home; foreground refetch; realtime client and event handlers.
- Field: notifications API, hooks and screen; a third tab; foreground refetch; realtime on its own `private-user.{id}` (Q3, pending N-G7).

## 4. Dependencies

### Track A / backend

| Item | Needed for | State |
|---|---|---|
| `/me/notifications*` in the contract | P1–P3 against Prism | **Confirmed** (Ready for Prism) |
| `/me/notifications*` backend routes | real-API run | **Blocked by Track A** (S6 backend not started) |
| Notifications created by `startReportReview` and `closeReport` | real data in the citizen app | **Blocked by Track A** (S3 + S6 backend) |
| Notifications for field reps (`assignment`) | real data in the field app | **Blocked by Track A** (S7 backend) |
| Channel authorization endpoint and how to call it through `api-client` | P4, P5 | **Blocked by Track A** (RT-G1) |
| Reverb connection settings for the emulator and builds | P4, P5 | **Blocked by Track A** (RT-G2) |
| Wire event names and envelope; typed payloads; a way to emit test events | P4, P5 | **Needs Confirmation** (RT-G3, RT-G4) |

### Design

- Pages 01 (bell), 05 (tracking), 08 (citizen notifications) and 10 (field notifications) exist. Empty, loading and error states and the "offline / reconnecting" indicator have **No Design** (§5.4).

### Packages and tools

- P1–P3 need **no new package** (FlatList, existing Lucide icons, TanStack Query, existing `api-client`).
- P4–P5 need the realtime packages (§11). They are recorded in `VERSIONS.md` for S6 but not installed. Owner Q2: approved in principle; nothing is installed and `VERSIONS.md` is not edited until P4 starts after Track A answers RT-G1..G3.
- WebSocket traffic cannot be mocked with Prism. P4–P5 tests use a mocked Echo client in Jest; a device check needs a local Reverb (Track A).

### Decisions before coding

- Q1–Q10 are answered (§10.3). P1–P3 can start. P4 waits for RT-G1..G3 (Track A) and then the package install (Q2). P5 also waits for N-G7.

## 5. Design pages

`.en.png` sets the layout, `.ar.png` is checked for RTL and Arabic copy, dark mode uses `DESIGN_TOKENS.md`.

| Page | App | Source | S6 use | State |
|---|---|---|---|---|
| `01-home` | citizen | already in the folder (S3) | The bell at the top end of the header with a count badge; today hidden (S3 D2) | Confirmed, reuse |
| `05-report-tracking` | citizen | already in the folder (S3) | Unchanged layout; refreshes on realtime events | Confirmed, reuse |
| `08-notifications` | citizen | citizen PDF p13 (ar), p29 (en), exported 2026-12-06 | Notifications screen | Confirmed (new) |
| `10-notifications` | field | field PDF p10 (ar), p21 (en), exported 2026-12-06 | Notifications tab and screen | Confirmed (new) |

### 5.1 Page 08 (citizen)

- Header: back arrow + "Notifications" / «الإشعارات» (start side), "Mark all read" / «تعليم الكل كمقروء» link (`--link`) on the end side.
- Row: circular icon tile by type, bold title, body (up to 2–3 lines), time ("Today 22:47", "12 Nov 14:20"), blue unread dot (`--link`) on the end side; unread rows on `--surface-raised`, read rows on the page background; dividers.
- Icon by `type` (Proposed, from the mockup): `status_update` → clock; `assignment` → document; `closure` → check-circle; `geographic_alert` → triangle alert in the danger tint.
- The mockup's "Area alert" row is a `geographic_alert` example; such rows appear only once S10 creates them. The list shows whatever the server returns.

### 5.2 Page 10 (field)

- Navy app bar (`field-header` tokens, as Account) with "Notifications" and an underlined "Mark all read".
- Same row anatomy as page 08. Icons: "New mission" → document (`assignment`), "Assignment cancelled" → X, "Area alert" → triangle.
- Tab bar: Missions, Unit, Notifications, Account. Missions and Unit are S7. S6 tab bar (Q1): Home (placeholder), Notifications, Account; Missions and Unit replace Home in S7.
- **Needs Confirmation (N-G4):** a cancellation is an `assignment` notification (D-22b), so the app cannot pick the X icon from `type`. Proposed: the document icon for every `assignment` until Track A answers.

### 5.3 Page 01 bell (citizen)

- Bell icon button in the header end; a red count badge (`micro` type) when `meta.unread_count > 0`; "9+" above 9 (owner Q10; the mockup shows "2"). Accessible name "Notifications, N unread".

### 5.4 No design, needs review

- Notifications: empty state, first-load state, load error with retry, next-page loading, pull-to-refresh.
- "Mark all read" while nothing is unread (Proposed: disabled) and its failure message.
- Field app bar layout while the list is empty.
- The gentle notice shown when a tapped notification has nothing to open (Q5): a non-blocking info notice on the notifications screen, not a native `Alert` (the native dialog ignores the app theme, S3 P7 known issue).
- Connection indicator: none in S6 (owner Q4).

### 5.5 Known differences to accept

- Notification text comes from the server as stored (N-G1); the mockups show text in the UI language.
- Mockup rows from later slices (area alerts, missions) are not produced in S6.

## 6. Design

### A. Structure (approved)

`apps/mobile-citizen`:

```
app/notifications.tsx                         # thin route, guarded in AuthGate
src/features/notifications/
  api/notifications.api.ts                    # list, markRead, markAllRead via api-client
  hooks/useNotifications.ts                   # infinite list, keys ['notifications', …]
  hooks/useUnreadCount.ts                     # per_page=1 list → meta.unread_count
  hooks/useMarkRead.ts, useMarkAllRead.ts     # optimistic, then invalidate
  components/NotificationRow.tsx, NotificationIcon.tsx, NotificationBell.tsx
  screens/NotificationsScreen.tsx
  index.ts
src/lib/realtime.ts                           # app wiring of the realtime client (P4)
src/stores/realtime.store.ts                  # connection status only (Zustand, no server data)
```

`apps/mobile-field`: the same `features/notifications` layout, `app/(tabs)/notifications.tsx`, its own `lib/realtime.ts` (P5).

Shared (owner Q6): the realtime client factory (Echo + pusher-js, authorizer through `api-client`, token refresh, `event_id` de-duplication, connect/disconnect by session and `AppState`) lives in `packages/mobile-auth` (already shared by both apps, owns the access token and the API client, tested with Vitest). Each app keeps only its channel list and handlers.

Apps never import each other; each app keeps its own row and screen components (the two layouts differ: back header vs navy tab app bar).

### B. Data flow (approved)

- REST is the source of truth (REALTIME_EVENTS.md, opening paragraph). Server data stays in TanStack Query, never in Zustand or AsyncStorage.
- List: `GET /me/notifications?page=N&per_page=20`, newest first, infinite scroll. Unread count: `GET /me/notifications?per_page=1` → `meta.unread_count` (key `['notifications','unread']`).
- Tap a row (owner Q5): if unread, `POST /me/notifications/{id}/read` (optimistic, rolled back on error; a failed mark read does not block opening); then:
  - citizen with `report_id`: open `/reports/[id]`. If the report cannot be opened (404, network error), the tracking screen's existing "not found" / error state is the notice; no extra request is made before navigating;
  - citizen without `report_id` (e.g. `geographic_alert`, S10): stay on the list and show the gentle notice;
  - field: no screen can open a notification target in S6 (missions are S7, N-G4), so every tap marks read and shows the gentle notice.
- "Mark all read": `POST /me/notifications/read-all`, optimistic, then invalidate `['notifications']`.
- Refetch triggers: screen focus, app return to the foreground (`focusManager` + `AppState`, both apps; owner Q4: no timed polling), pull-to-refresh, realtime reconnect, and an incoming event.
- Realtime handlers only invalidate:
  - `notification.created` → `['notifications']`;
  - `report.status_changed`, `assignment.created`, `assignment.reassigned` (reporter forms) → `['my-reports', 'detail', report_id]` and the `['my-reports']` lists.
  - Payload fields are never copied into the cache, so a payload with unexpected fields cannot leak into the UI.

### C. Realtime lifecycle (approved; Blocked by Track A until RT-G1..G3)

- Connect only while the session is `signedIn` and `AppState` is `active` (foreground only, D-32). Disconnect on background, logout, session end and role mismatch.
- Citizen: subscribe to `private-user.{me.id}` only. Field (owner Q3, pending Track A N-G7): its own `private-user.{me.id}` for personal notifications, and `private-field-unit.{field_unit.id}` for unit events from S7. Never `private-report-chat.*` (S9) and, in the field app, never chat.
- Channel auth: the authorizer calls the Track A endpoint through `api-client` (Bearer access token). On 401/403 it refreshes once through the session controller; a second failure stops retrying and leaves the app on REST refetch only.
- De-duplicate by `event_id` (bounded in-memory set; at-least-once delivery, REALTIME_EVENTS §1).
- On (re)connect: invalidate `['notifications']` and `['my-reports']` so missed events are covered by REST.
- Connection status lives in `realtime.store.ts` (`idle | connecting | connected | unavailable`), UI state only. No visible indicator in S6 (owner Q4).
- Coordinates, tokens and payload bodies are never logged.

### D. Errors

- 401: the existing S1 behaviour (refresh, then sign out). 403: localized `errors:<code>`. 404 on mark read: refetch the list (the notification may have been deleted by retention). Network error: keep the cached list, show the localized offline message, allow retry. 429 is not listed for these operations; handled by the generic mapping if it happens.

### E. i18n (`packages/i18n`, append only, ar + en, `mobile.*` only)

- `mobile.notifications.*`: title, mark all read, unread (accessibility), bell label with count (plural forms), empty, error, retry, the "9+" form (Q10), the gentle notices for "no linked report" and "cannot be opened here yet" (Q5).
- Notification `title` and `body` are server text and are shown as returned, never translated in the app (owner Q8, N-G1).
- Tab label for the field app (`mobile.tabs.notifications` or the existing `tabs` block, per the existing key layout).

### F. Accessibility and theme

- Unread is never colour only (owner Q10): the dot, the light `surface-raised` background and an accessible "unread" state. The badge has a text count ("9+" above 9).
- Server text keeps its own direction (owner Q8): `title` and `body` are laid out from the UI's start edge, and each text's bidi direction follows its content (first strong character), so an English body in the Arabic UI is not reordered; tested with Arabic, English and mixed text.
- Each row is one button with its title, body and time in the label; "Mark all read" is a button.
- Logical properties; the dot and the chevron mirror in RTL; Latin digits for times (as S3).
- Light and Dark from tokens (`surface-raised`, `link`, `field-header`).

## 7. Implementation phases

Every phase ends with the S3/S5 gate:
1. tests first (red), then the code (green);
2. typecheck, ESLint and Prettier on the touched paths, Jest (`--forceExit`) of the touched apps, the i18n parity test when i18n changed, `pnpm traceability`;
3. Prism smoke where listed;
4. emulator check in Expo Go (`start:mock`) for UI phases: ar/RTL and en/LTR, Light and Dark, compared with the design page;
5. a short report, then the question **commit and push?**;
6. on "yes": a `docs/progress-mobile.md` entry, explicit `git add <paths>`, one commit, `git pull --rebase origin main` (re-run the checks if it brought `packages/*`, `pnpm-lock.yaml` or `eslint.config.js` changes), `git push origin main`.

### P0 — Discovery, design pages, plan (this session, uncommitted)

- Goal: S6 scope, contract gaps, design pages, this plan.
- Files: `apps/mobile-citizen/design/08-notifications.{ar,en}.png`, `apps/mobile-citizen/design/INDEX.md`, `apps/mobile-field/design/10-notifications.{ar,en}.png`, `apps/mobile-field/design/INDEX.md` (new), `docs/plans/S6-mobile.md`.
- Acceptance: done. Owner approved the plan and answered Q1–Q10 on 2026-12-06.
- Commit (on approval): `docs(mobile): S6 design pages and plan [FR-011,FR-038]`.

### P1 — Citizen notification centre (FR-011, FR-038)

- App: `mobile-citizen`. Depends on: P0 (approved). Decisions applied: Q4, Q5, Q8, Q9, Q10.
- Work: `notifications.api.ts`, list and mutation hooks, `NotificationRow`, `NotificationIcon`, `NotificationsScreen` (page 08), route `app/notifications.tsx` in `AuthGate`, `mobile.notifications.*` keys, Lucide icons added to `packages/ui` `icons.ts` (`Bell`, `Clock`, `CircleCheck` as needed).
- API: `listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead` (Ready for Prism).
- Tests (names carry IDs):
  - `FR-011 the notifications screen lists my notifications newest first with title, body, time and an unread marker`
  - `FR-011 the next page loads on scroll and pull-to-refresh refetches`
  - `FR-011 tapping an unread notification marks it read and opens its report`
  - `FR-011 a notification without report_id is marked read, stays on the list and shows the gentle notice`
  - `FR-011 a failed mark read does not block opening the report and the unread marker comes back`
  - `FR-011 title and body are shown exactly as the server returns them, Arabic, English and mixed text keep their own direction`
  - `FR-011 mark all read clears every unread marker and rolls back on failure`
  - `FR-011 empty, loading and error-with-retry states`
  - `FR-038 a closure notification of my anonymous report is listed like any other`
  - `NFR-022 unread is shown by a dot, a light background and an accessible state, not colour alone; strings exist in ar and en`
- Prism smoke: `listMyNotifications` (incl. `meta.unread_count`), `markNotificationRead` (204), `markAllNotificationsRead` (204).
- Emulator: screen in ar/en, Light/Dark vs page 08; mark one, mark all.
- Acceptance: all tests green; Prism smoke 3/3; page 08 layout matched apart from §5.5.
- Commits: `feat(i18n): mobile notification strings [FR-011,NFR-022]`, `feat(mobile-citizen): notification centre [FR-011,FR-038]`.

### P2 — Citizen bell, badge and foreground refetch (FR-011, FR-010)

- App: `mobile-citizen`. Depends on: P1.
- Work: `NotificationBell` on home (page 01), unread count hook, `focusManager` wired to `AppState` in `AppProviders` (all queries refetch on return to the foreground, subject to their `staleTime`), invalidate the unread count after mark read / mark all.
- Tests:
  - `FR-011 the home bell shows the unread count from meta.unread_count and opens the notifications screen`
  - `FR-011 no badge when unread_count is 0, missing or the request failed; 9+ above 9`
  - `FR-011 the bell is in the home header only; no notifications tab is added`
  - `FR-011 the badge updates after mark read and mark all read`
  - `FR-010 returning to the foreground refetches notifications and my reports`
  - `NFR-022 the bell has an accessible name with the unread count in ar and en`
- Prism smoke: `listMyNotifications?per_page=1`.
- Emulator: bell and badge in ar/en, Light/Dark vs page 01; background and return.
- Acceptance: tests green; home matches page 01 with the bell shown (AI and area alert cards stay hidden).
- Commit: `feat(mobile-citizen): notification bell and foreground refresh [FR-011,FR-010]`.

### P3 — Field notification centre (FR-011) — approved (Q1)

- App: `mobile-field`. Depends on: P1 (pattern). Decisions applied: Q1, Q4, Q5, Q7, Q8, Q10.
- Work: field `features/notifications` (api, hooks, row, screen in the navy app bar, page 10), `app/(tabs)/notifications.tsx`, tab bar Home (placeholder), Notifications, Account, a small date helper (field has none; the citizen helper cannot be imported across apps), `focusManager` + `AppState`.
- API: the same three operations (Ready for Prism). Real data only from S7 (N-G5).
- Tests:
  - `FR-011 the field notifications tab lists my notifications newest first with an unread marker`
  - `FR-011 tapping marks read, navigates nowhere in S6 and shows the gentle notice; mark all read`
  - `FR-011 title and body are shown exactly as the server returns them, with their own direction`
  - `FR-011 empty, loading and error-with-retry states`
  - `NFR-013 a field notification shows only title, body and time, even if the payload carries other fields` (H1)
  - `NFR-022 tab label and strings exist in ar and en; unread is shown by a dot, a light background and an accessible state`
- Prism smoke: field-role `listMyNotifications`.
- Emulator: tab and screen in ar/en, Light/Dark vs page 10.
- Commit: `feat(mobile-field): notification centre [FR-011,NFR-013]`.

### P4 — Realtime foundation + citizen live updates (FR-011, FR-010, FR-038) — Blocked by Track A

- App: shared factory in `packages/mobile-auth` (Q6) + `mobile-citizen`. Depends on: P2; Track A RT-G1, RT-G2, RT-G3. Packages approved in principle (Q2); P4 is the first moment they may be installed, after the P4a report.
- Pre-step (P4a, no code): verify on the registry and in the installed package whether the `pusher-js` React Native build imports `@react-native-community/netinfo`, and whether `laravel-echo` 2.6.3 needs a Jest `transformIgnorePatterns` entry (ESM). Report before installing.
- Work: install the approved packages (`npx expo install` for native ones), `VERSIONS.md` rows, the realtime factory and lifecycle (§6.C), `src/lib/realtime.ts`, `realtime.store.ts`, handlers that invalidate queries (§6.B), Jest mock of Echo.
- Tests:
  - `FR-011 the realtime client connects only while signed in and in the foreground, and disconnects on background and logout`
  - `FR-011 it subscribes to private-user.{id} only and never to a chat channel`
  - `FR-011 notification.created invalidates the notification list and the unread count`
  - `FR-010 report.status_changed refreshes the report detail and my reports lists`
  - `FR-011 duplicate event_id is handled once`
  - `FR-011 reconnect refetches notifications and my reports`
  - `FR-011 channel auth failure refreshes the token once, then falls back to REST without a loop`
  - `NFR-013 event payload fields are never written to the cache or shown` (H1 on the WebSocket surface)
- Device: a local Reverb from Track A emitting a test event (RT-G4); Prism alone cannot exercise it.
- Commits: `build(mobile): add realtime client packages [FR-011]`, `feat(mobile-citizen): realtime notifications and report updates [FR-011,FR-010]`.

### P5 — Field realtime (FR-011) — approved in principle (Q3), Blocked by Track A

- App: `mobile-field`. Depends on: P3, P4, Track A N-G7.
- Work: field `lib/realtime.ts`; subscribe to its own `private-user.{id}` for `notification.created`. `private-field-unit.{id}` stays the channel for unit events (`assignment.*`, `report.status_changed` for the unit), wired in S7. Once N-G7 is confirmed, update the realtime line of `apps/mobile-field/CLAUDE.md` to name both channels (Track B file, owner Q3).
- Tests: connect/disconnect lifecycle; `notification.created` invalidates; no chat channel; no field-unit channel in S6.
- Commit: `feat(mobile-field): realtime notifications [FR-011]`.

### P6 — Closure: gates, emulator pass, real API when available

- Apps: both. Depends on: the phases that ran.
- Work: full gates (`pnpm lint`, `pnpm typecheck`, citizen, field, ui, i18n, mobile-auth suites, `pnpm traceability`), Prism smoke, full emulator pass (ar/en × Light/Dark), compare with pages 01, 05, 08, 10. Real API run and opt-in `real-api` notification tests only once Track A ships the S6 backend.
- Commit: `docs: S6 mobile progress [FR-011,FR-038]`.

### Phase dependencies

```
P0 → P1 → P2 → P4 (blocked: RT-G1..G3, then install) → P5 (blocked: N-G7) → P6
       └→ P3 ─────────────────────────────────────────────────┘
```

P1–P3 can be finished against Prism while Track A works on the S6 backend. P4–P5 stay blocked until Track A answers RT-G1..G3.

## 8. Cross-app considerations

| Topic | mobile-citizen | mobile-field | Shared? |
|---|---|---|---|
| Endpoints | `/me/notifications*` | same | same contract types (`@istigaba/api-types`) |
| Notification types seen | `status_update`, `assignment`, `closure`, `geographic_alert` (S10) | `assignment` (S7, incl. cancellations, D-22b), `geographic_alert` (S10, see N-G6) | — |
| Entry | home bell → stack screen with back header | tab with navy app bar | No: different layouts, app-local components |
| Tap target | report tracking (`report_id`) | none in S6 (missions S7; N-G4) | No |
| Channels | `private-user.{id}` | own `private-user.{id}` for personal notifications (Q3, pending N-G7); `private-field-unit.{id}` for unit events in S7 | factory in `packages/mobile-auth` (Q6), channel lists per app |
| Events | `notification.created`, reporter `report.status_changed`, `assignment.created`, `assignment.reassigned` | `notification.created` (S6); `assignment.*`, `report.status_changed` (S7) | handlers per app |
| Privacy | own data only | H1: no reporter identity in UI or cache | — |
| Date format | `useReportDates` (citizen) | needs its own helper | candidate for `packages/ui` later (not in S6) |

## 9. Testing strategy

- **Unit (Jest / Vitest):** API wrappers (paths, params, 204 handling), unread count derivation, icon mapping by type, optimistic mark read with rollback, realtime factory (connect, subscribe, de-dup, auth refresh, lifecycle) with a mocked Echo.
- **Integration (RNTL):** notifications screen, bell, tab; navigation to tracking; foreground refetch with mocked `AppState`; event → query invalidation → re-render.
- **API / Prism (opt-in `PRISM_URL`):** the three notification operations for a citizen token and a field token.
- **Navigation:** citizen bell → screen → row → `/reports/[id]` → back; field tab switching; Android Back.
- **UI / visual:** emulator screenshots vs pages 01, 08, 10 in ar/en × Light/Dark.
- **Realtime on device:** only with a local Reverb and a Track A test trigger (RT-G4).
- **Accessibility and localization:** i18n parity (ar/en, Arabic plural forms for the count), accessible names and states, RTL mirroring, Latin digits.
- **Privacy:** field rows render only title/body/time; event payloads never reach the cache (NFR-013, H1).
- **Regression:** all S1/S3/S5 suites of both apps, mobile-auth, ui, i18n.
- **Manual emulator verification:** the P6 pass.

## 10. Risks and open questions

### 10.1 Risks

- **Realtime is fully blocked by Track A** (no backend, no auth endpoint in the contract, no event types). P4–P5 may move to a later session or slice; P1–P3 still deliver FR-011 through REST.
- **No WebSocket mock:** realtime can only be proven in Jest until a local Reverb exists.
- **pusher-js on React Native** may need `@react-native-community/netinfo` (native module, bundled in Expo SDK 57 and in Expo Go). To be verified in P4a.
- **Expo Go:** WebSocket works in Expo Go; native permission and icon checks still need an EAS dev build (as in S3/S5).
- **Notification language** (N-G1): stored text may be in one language only.
- **Field app with no data before S7:** the field screen can only be shown with Prism data in S6.

### 10.2 Track A contract gaps (hand-off list)

| ID | Feature | App | API | Contract state | Gap | Request to Track A |
|---|---|---|---|---|---|---|
| RT-G1 | Realtime channel auth | both | channel authorization (Laravel default `POST /broadcasting/auth`) | **Missing** | Not in `openapi.yaml`; `api-client` is typed to contract paths, and apps may not call Axios or `fetch` directly | Document the endpoint (path and prefix, Bearer, `socket_id`, `channel_name`, response, 401/403), and either add it to the contract or export a channel-authorizer helper from `@istigaba/api-client`. Blocks P4–P5 |
| RT-G2 | Realtime connection | both | Reverb host, port, scheme, app key | **Missing** | No env names or values for mobile; `API_ENVIRONMENTS.md` has no WebSocket section for the emulator (`10.0.2.2`) or builds | Env var names (`EXPO_PUBLIC_REVERB_*`?), local values, production `wss`. Blocks P4–P5 |
| RT-G3 | Event wire format | both | events §3.2–3.5, §3.9 | **Needs Confirmation** | Exact broadcast names (`broadcastAs`, Echo `.name`), and whether the WebSocket data is the whole envelope `{event, event_id, occurred_at, data}` or only `data` | Confirm; add an S6 section to `CONTRACT_NOTES_TRACK_B.md` |
| RT-G4 | Event types and test path | both | — | **Missing** | No TypeScript types or JSON fixtures for event payloads; no way to emit a test event | Typed payloads in a Track A package (or fixtures in `docs/api`), and a local trigger (e.g. an artisan command or seeded actions) |
| RT-G5 | Token expiry on an open socket | both | — | **Needs Confirmation** | REALTIME_EVENTS §1: "an expired or revoked token closes the connection"; access tokens live 15 min | Confirm whether the socket is closed at token expiry or only at subscribe time, so mobile knows when to re-authorize |
| N-G1 | Notification text language | both | `Notification.title/body` | **Needs Confirmation** | Stored `varchar(150)`/`text`; `users` has no language column, so the language of a stored notification is undefined | Say which language is stored (or whether text is built per request from `Accept-Language`). Mobile shows the text as returned |
| N-G2 | Unread badge | both | `PageMeta.unread_count` | **Partial** | Optional in `PageMeta` ("Only on notification lists"); Prism sends it only as an example | Make it required in the `listMyNotifications` response, or confirm it is always sent |
| N-G3 | Mark read semantics | both | `markNotificationRead`, `markAllNotificationsRead` | **Needs Confirmation** | Already-read notification: 204 or an error? `read-all` with nothing unread: 204? | Confirm (mobile treats 204 as idempotent success) |
| N-G4 | Field notification target and cancellation | field | `Notification` | **Needs Confirmation** (affects S7) | No `assignment_id`; field reads go by assignment id. A cancellation and a new assignment share type `assignment` (D-22b), but page 10 uses different icons | Add `assignment_id`, or confirm the field app maps `report_id` to its assignment; confirm one icon for all `assignment` rows |
| N-G5 | Backend | both | `/me/notifications*`; notification creation in review/close/mission transitions | **Missing** (backend) | `app/Modules/Notifications` is empty; S3 and S6 backends not started | Ship S6 backend and its Contract Notes; real-API run waits for it |
| N-G6 | Area alerts for field reps | field | `geographic_alert` | **Needs Confirmation** (S10) | Page 10 shows an area alert, but the field app has no location consent (S1) and S10 needs consent + `last_known_location` | Decide in S10; noted only |
| N-G7 | Field realtime channel | field | `notification.created` on `private-user.{id}` | **Needs Confirmation** | REALTIME_EVENTS sends `notification.created` to `private-user.{notification.user_id}`, while `apps/mobile-field/CLAUDE.md` says "Realtime on `private-field-unit.{id}` only" | Confirm field reps may subscribe to their own `private-user.{id}`. The owner approved this in principle (Q3); P5 waits for this answer |

### 10.3 Owner decisions (2026-12-06)

The owner approved the plan and answered every question. Each answer is final for S6 unless a Track A reply changes its premise (noted where it applies).

| Q | Topic | Decision |
|---|---|---|
| Q1 | Field app in S6 | **Build the field notification centre now (P3)** against Prism. Tab bar in S6: Home (placeholder), Notifications, Account; Missions and Unit arrive in S7. |
| Q2 | Realtime packages | **Approved in principle:** `laravel-echo` 2.6.3 and `pusher-js` 8.6.0; `@react-native-community/netinfo` 12.0.1 only if P4a proves pusher-js needs it. **No install and no `VERSIONS.md` change now**: installation is deferred to the start of P4, after Track A answers RT-G1..G3. |
| Q3 | Field channels | **Yes in principle:** the field app may subscribe to its own `private-user.{id}` for personal notifications, and keeps `private-field-unit.{id}` for unit events (S7). Pending Track A confirmation of N-G7; `apps/mobile-field/CLAUDE.md` is updated in P5 after that confirmation. |
| Q4 | Without a WebSocket | **Refetch on screen focus and on return from the background** (plus pull-to-refresh and reconnect). **No polling and no connection indicator.** |
| Q5 | Tap behaviour | **Tap marks the notification read, then opens the linked report.** If the notification has no linked report, or it cannot be opened, the app shows a **gentle notice** (non-blocking, in-app). In S6 every field tap shows the notice (no openable target before S7). |
| Q6 | Realtime factory | **Shared in `packages/mobile-auth`**; each app keeps only its channel list and handlers. |
| Q7 | Field design numbering | **Arabic PDF page number** (`10-notifications`). |
| Q8 | Notification text | **`title` and `body` shown exactly as the server returns them**, keeping each text's own direction (bidi from content, laid out from the UI start edge). |
| Q9 | Citizen entry point | **Bell in the home header only**; no bottom tab for notifications. |
| Q10 | Unread presentation | **Dot + light background + accessibility description** for unread rows; the badge shows **"9+"** above 9. |

## 11. Package recommendations (approved in principle, Q2; nothing installed until P4)

| Package | Version | Why | Feature | Current alternative | Compatibility | Kind | Approval |
|---|---|---|---|---|---|---|---|
| `laravel-echo` | 2.6.3 | Channel/event API for Reverb (Pusher protocol); named in both mobile CLAUDE.md stacks and recorded for S6 in `VERSIONS.md` | P4, P5 | none (REST refetch only) | peers `pusher-js` `*` (and optional `socket.io-client`); ESM, may need a Jest `transformIgnorePatterns` entry (P4a) | dependency (`packages/mobile-auth`, Q6) | Approved in principle (Q2); install at P4 start |
| `pusher-js` | 8.6.0 | WebSocket transport for Reverb; recorded for S6 in `VERSIONS.md` | P4, P5 | none | has a `react-native` entry (`dist/react-native/pusher.js`); dependency `tweetnacl` | dependency (`packages/mobile-auth`, Q6) | Approved in principle (Q2); install at P4 start |
| `@react-native-community/netinfo` | 12.0.1 (Expo SDK 57 `bundledNativeModules.json`) | Only if P4a confirms the pusher-js React Native build requires it | P4, P5 | — | SDK 57 version, install with `npx expo install`; included in Expo Go | dependency (both apps; native module) | Approved in principle (Q2), only if P4a proves it is needed |

- P1–P3 need no package. No other package is proposed.
- Without these packages FR-011 still works through REST (P1–P3); only live delivery (seconds instead of the next refetch) is missing.

## 12. Out of scope

- Dispatcher review, edit, status transitions and live queue (FR-023/024/028 actions, web-ops; Track A).
- Assignments, missions, mission status, unit availability, field location sending and `private-field-unit.{id}` events (S7: FR-021, 026, 031–033, 039).
- AI drafts (S8), chat and `private-report-chat.{id}` (S9), area alerts screen, Alerts tab and `geographic_alert.received` handling (S10), statistics (S11).
- OS push notifications, device tokens, background delivery (D-32).
- Notification deletion or settings (not in the contract).
- Changes to `openapi.yaml`, `packages/api-types`, `packages/api-client`, `packages/config`, CI or `docs/progress.md` (Track A).

## 13. Git workflow (Track B)

- `git pull --rebase origin main` at the start and before every push. No force push.
- Explicit `git add <paths>`. Commits only when the owner says so. Proposed series: the commits listed per phase in §7.
- Commits that touch `packages/i18n` or `packages/ui` are announced to Track A together with RT-G1..G5 and N-G1..G7.

## 14. Addendum 2026-12-12: P4/P5 unblocked (approved 2026-12-13, with S7 P7)

### 14.1 Track A answers (`CONTRACT_NOTES_TRACK_B.md` §S6, 2026-12-10)

- RT-G1: `POST <API origin>/broadcasting/auth`; use `authorizeChannel(api.http, …)` and `broadcastingAuthUrl()` from `@istigaba/api-client`.
- RT-G2: Pusher protocol v7; emulator `10.0.2.2:8080` `http`; production `wss` 443. Env names are ours: `EXPO_PUBLIC_REVERB_APP_KEY`, `EXPO_PUBLIC_REVERB_HOST`, `EXPO_PUBLIC_REVERB_PORT`, `EXPO_PUBLIC_REVERB_SCHEME`.
- RT-G3: listen to `.<broadcastAs>`; the WebSocket data is the whole envelope `{ event, event_id, occurred_at, data }`. Types `RealtimeEnvelope`, `ReporterReportStatusChangedEvent`, `NotificationCreatedEvent`, names `REALTIME_CHANNELS` / `REALTIME_EVENTS` in `@istigaba/api-client`.
- RT-G4: local trigger = start a review and close a report in Web Ops (2 × `report.status_changed`, 2 × `notification.created`).
- RT-G5: token checked at subscribe time only; every reconnect re-authorizes through the authorizer.
- N-G7: yes. `private-user.{id}` for every role; `private-field-unit.{id}` for an active representative (S7 events).
- `notification.created` carries the stored Arabic text: on that event, refetch the list (never render the event text).

### 14.2 P4a result (checked in the pnpm store, nothing installed)

- `pusher-js` 8.6.0 `react-native` entry (`dist/react-native/pusher.js`) **imports `@react-native-community/netinfo`**. The Q2 condition is met: netinfo 12.0.1 is needed in **both apps**.
- netinfo is a **native module**: both dev builds must be rebuilt and reinstalled (`gradlew app:installDebug`, JDK 17; about 18 min each on this machine).
- `laravel-echo` 2.6.3 is `"type": "module"` with a CJS `main` (`dist/echo.common.js`). Jest may need it in the citizen/field `transformIgnorePatterns` list; confirmed in the first red test.
- `laravel-echo` and `pusher-js` are already in the workspace store (web-ops), so no new version enters the lockfile.

### 14.3 Proposed work (unchanged from §6.C, §7 P4/P5)

1. `packages/mobile-auth`: `laravel-echo` + `pusher-js` dependencies; shared `createRealtimeClient` factory (connect only while signed in and `AppState` active; authorizer = `authorizeChannel`; `event_id` de-duplication; reconnect → invalidate; status store; no logging of payloads or tokens).
2. Both apps: `npx expo install @react-native-community/netinfo`; `EXPO_PUBLIC_REVERB_*` in `.env.example` (and local `.env`); `VERSIONS.md` rows.
3. Citizen (P4): `private-user.{id}`; `notification.created` → invalidate notification list + unread count; `report.status_changed` → invalidate report detail + my reports.
4. Field (P5): `private-user.{id}`; `notification.created` → invalidate. Update the realtime line of `apps/mobile-field/CLAUDE.md`.
5. Tests first, with the §7 P4/P5 test names (FR-011, FR-010, NFR-013).
6. Gates, rebuild both dev builds, emulator check with the RT-G4 trigger.

### 14.4 Owner approval (2026-12-13)

- §14 approved, with **S7 P7 included** ("Include S7 P7 too").
- Packages approved: `laravel-echo` 2.6.3 and `pusher-js` 8.6.0 (`packages/mobile-auth`), `@react-native-community/netinfo` (SDK 57 version through `npx expo install`, both apps).

### 14.5 S7 P7 in this work (`docs/plans/S7-mobile.md` P7, Track A TB-S7-1)

- Field app also subscribes to `private-field-unit.{me.field_unit.id}` (only when the user has a unit). Never `private-operations` or `private-report-chat.*`.
- `assignment.created`, `assignment.reassigned`, `assignment.status_changed`, `report.status_changed` → de-duplicate by `event_id`, invalidate `['missions']` (lists and the open detail). Never render from the payload.
- A mission cancelled or closed by an event: the refetched detail shows the existing cancelled/closed state with the step buttons disabled.
- Tests: `test/missions.realtime.test.tsx` (FR-031, FR-032, NFR-002, NFR-013).
- **Open question:** TB-S7-1 item 5 asks for a visible connection state (live / reconnecting); S6 owner Q4 says no connection indicator. Not built until the owner decides.

### 14.6 Out of this addendum

- Commits: only when the owner says so (§13).

### 14.7 Result (2026-12-13)

Implemented as planned, with two device findings handled in `packages/mobile-auth`: `createChannelAuthorizer` (api-client `authorizeChannel` reads `window.location.href`, missing in React Native; Track A request) and `interopDefault` (pusher-js RN build has only a named `Pusher` export). `VERSIONS.md` rows not written: that file is Track A's, requested instead. Details and gates: `docs/progress-mobile.md` 2026-12-13.

### 14.8 Connection indicator (owner decision 2026-12-14: "Add the indicator")

Resolves the §14.5 open question in favour of TB-S7-1 item 5; it replaces S6 owner Q4 ("no indicator").

- `packages/ui` `LiveIndicator`: dot + localized label (never colour alone), `live-dot` / `live-fg` tokens; hidden while the status is `idle` (signed out, background, or Reverb not configured, e.g. Prism). Labels: Live / Connecting… / Reconnecting… / Offline.
- Each app: `src/stores/realtime.store.ts` (Zustand, UI state only, not persisted) fed by `startRealtimeClient`'s `onStatus`; `src/components/LiveIndicator.tsx` reads it and the `mobile:live.*` strings.
- Placement: field Missions header (`AppBar` action); citizen Home (under the name) and My reports (`AppBar` action, new optional prop).
- New i18n keys: `mobile.live.{label, connected, connecting, reconnecting, offline}` (ar + en).
- No design page: built from the existing badge/caption styles, **no design, needs review**.
- Tests: FR-011 / FR-031 status reaches the store and resets to idle on sign-out; indicator labels per status, hidden when idle, with an accessible label (NFR-004, NFR-018).
