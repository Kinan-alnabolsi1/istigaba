# S10 Area alerts — mobile plan (Track B: mobile-citizen)

Status: **Approved by the owner on 2026-12-10, with the recommended answers to Q1–Q12** (§8.4, "Owner decisions"). **P0–P2 implemented on 2026-12-10**: data layer, Alerts tab, list, detail, home card with badge, notification tap, timer-free refresh and the P2 suites; Jest, typecheck, ESLint, Prettier, traceability, Android export and the Prism suite are green (results in `docs/progress-mobile.md`, 2026-12-10 S10 entry). **P2-10 passed on real Laravel and P2-12 done on the emulator on 2026-12-27** (progress entry of that date). **Still open:** the joint check on a physical phone; area alerts in `mobile-field` (N-G6).
Date: 2026-12-10. Scope: `apps/mobile-citizen` only (see §1.3 for `mobile-field`).
Requirements: **FR-012** (view area alerts), with **FR-005** (home entry "My area alerts"), **FR-027** (citizen side only: consent and foreground location that make a citizen eligible), D-15, D-16, D-32, NFR-007, NFR-012, NFR-022.

Labels used: **Confirmed** (stated in the SRS, ERD, contract, an approved decision or a CLAUDE.md rule), **Proposed** (this plan's suggestion), **Needs Confirmation**, **Track A Contract Gap**, **Blocked by Track A**, **No Design** (built from existing tokens and marked "no design, needs review").

Language note: written in English per root `CLAUDE.md` ("technical docs are in English"), like S3–S8 mobile plans.

---

## 1. Overview & Scope

### 1.1 Goal

A signed-in citizen sees the geographic alerts the operations room sent to their area, newest first, with hazard title, description and time (FR-012), reachable from the home card "My area alerts" (FR-005, design 01) and from a new "Alerts" bottom tab (designs 01 and 04). The citizen also understands why they may receive no alerts (location consent off, OS permission missing) and can fix it from the same screen.

### 1.2 In scope

| # | Item | Label |
|---|---|---|
| 1 | Data layer for `GET /me/area-alerts` (`listMyAreaAlerts`) | Confirmed (contract) |
| 2 | Area alerts list screen (Alerts tab) with loading, empty, error, pagination, pull to refresh | Confirmed (FR-012) / No Design for the screen itself |
| 3 | Alert detail screen (title, description, time, affected radius) | Proposed (no citizen detail endpoint, §3.6) / No Design |
| 4 | Home "My area alerts" card in a two-card row with "Security report" (design 01), with an unread badge | Confirmed (design 01) / badge source Proposed (Q2) |
| 5 | Fourth bottom tab "Alerts" between "My reports" and "Account" (designs 01, 04) | Confirmed (design) |
| 6 | Notification centre: a `geographic_alert` row opens its alert instead of the "no report" notice | Proposed (Q4) |
| 7 | Location state callouts on the alerts screen (consent off; OS permission missing/blocked) | Proposed (Q6) |
| 8 | Refresh without a timer (focus, foreground, pull) | Confirmed (S6 Q4, S9 Q1 rule) |
| 9 | i18n keys `mobile.areaAlerts.*`, `mobile.tabs.alerts` (ar + en, appended only) | Confirmed (CLAUDE.local.md exception) |
| 10 | Jest unit/component/flow tests, opt-in Prism contract test, opt-in real-API test (deferred run) | Confirmed (§7 DoD) |

### 1.3 Out of scope

- Any backend, migration, contract, `packages/api-types`, `packages/api-client` or `packages/config` change (Track A).
- Composing or sending alerts (`createGeographicAlert`, web-ops, Track A).
- Realtime delivery `geographic_alert.received` (deferred: RT-G1..G5 from S6, §7).
- OS push notifications (D-32) and background location (D-32).
- A map in the alert detail: `@maplibre/maplibre-react-native` is **not** in `apps/mobile-citizen/package.json` (verified) and the app has never shown a map (S3/S5 "the map waits for an EAS dev build"). See Q7.
- `mobile-field` area alerts: S6 gap N-G6 (field reps have no location consent UI in S1). Stays open; this plan does not touch `apps/mobile-field`.
- Distance from the citizen to the alert centre (not in the contract or design; Q8).

---

## 2. Repository Analysis

### 2.1 Sources read

| Source | What it gave this plan |
|---|---|
| `CLAUDE.md`, `CLAUDE.local.md`, `apps/mobile-citizen/CLAUDE.md` | Track B boundaries; features layout; Do/Don't; location rules (foreground every 60 s, D-15, D-32); i18n mobile namespace exception |
| `docs/plans/SLICES.md` | S10 row: "geographic alerts (≤50 km, 15 min freshness, consent), area alerts / in-app alerts / eligibility edge-case tests" |
| `docs/progress-mobile.md` (last entries) | S9 done on Jest + Prism, Track A S5 sync done; sync baseline `837e310`; S6 suspended at P3 (no realtime in the app); S3 D2 / S5 decision 6 keep the area alerts card and tab hidden "until S10" |
| `docs/progress.md` (tail) | Track A finished S5; next is S6. No S10 backend work started |
| `docs/srs.md` FR-005, FR-012, FR-027 | Home shows "تنبيهات منطقتي"; alerts for the user's area with hazard, description, time, newest first; eligibility = last known location inside the circle + location permission |
| `docs/erd_v1.1.dbml` | `geographic_alerts` (id, created_by, title varchar(150), hazard_description text, center geography, radius_m int, created_at); `notifications.alert_id`; no severity, no expiry, no read state on alerts |
| `docs/api/openapi.yaml` | `listMyAreaAlerts`, `AreaAlert`, `PageParam`, `PerPageParam`, `PageMeta`, `Notification.alert_id`, `listMyNotifications` `type` / `is_read` filters, `updateMyLocation`, `updateMyLocationConsent` |
| `packages/api-types/src/openapi.d.ts` | `operations['listMyAreaAlerts']` and `components['schemas']['AreaAlert']` match the YAML exactly (§3.7) |
| `docs/api/REALTIME_EVENTS.md` §3.7, §3.9 | `geographic_alert.received` on `private-user.{id}` with `data: AreaAlert` + `notification_id`; also a `notification.created` row |
| `docs/api/API_REQUIREMENTS_TRACEABILITY.md` | FR-012 → `updateMyLocation`, `listMyNotifications`, `listMyAreaAlerts` |
| `docs/api/API_DESIGN_DECISIONS.md` (D-13, D-15, D-16, D-27, I-11 only) | D-16: FR-012 = "alerts the user received a notification for" (not computed from current location); D-13 radius/freshness; D-27 page size 25/100 |
| `docs/api/CONTRACT_NOTES_TRACK_B.md` | `updateMyLocation` / `updateMyLocationConsent` **implemented** (S1, `LocationTest`); seeds `location_freshness_minutes = 15`, `alert_max_radius_m = 50000`; `/me/notifications*` contract only |
| `apps/mobile-citizen/design/INDEX.md` + PNGs 01, 04, 08 | Home card + badge, Alerts tab, notification "Area alert" row (§4.1) |
| `docs/plans/S3/S5/S6/S8/S9-mobile.md` | Prior decisions that S10 lifts or reuses (§2.3) |
| Prism probe (read-only, `pnpm mock:api`, started and stopped in this session) | §3.8 |

### 2.2 Existing code S10 builds on (verified, reused, not duplicated)

| Existing piece | Path | Use in S10 |
|---|---|---|
| Typed API client and session (`api`, `auth`) | `src/lib/api.ts` | All requests go through `api.request(...)` (no new Axios instance, no `fetch`) |
| Foreground location sender (60 s, consent + app active, never asks for permission, stops on 409) | `src/services/location.ts` (`createForegroundUpdates`), `src/features/profile/hooks/useForegroundLocationUpdates.ts`, mounted by `ForegroundLocationUpdates` | **Unchanged.** It is what makes a citizen eligible (FR-027). S10 only explains its state to the user |
| Permission helpers | `src/services/location.ts` (`getLocationPermission`, `requestLocationPermission`, `LocationPermission` = granted / undetermined / denied / blocked) | Permission callout on the alerts screen (Q6) |
| Consent mutation | `auth.useLocationConsent()` (from `@istigaba/mobile-auth`, used by `LocationConsentRow`) | Inline "Turn on" in the consent callout (Q6) |
| Refetch on foreground (focus manager + AppState) | `src/lib/foregroundRefetch.ts` | Foreground refresh, no timer |
| Infinite list pattern (`useInfiniteQuery`, `nextPage` from `meta`) | `src/features/notifications/hooks/useNotifications.ts` | Same pattern for alerts; not imported (feature boundary), the 4-line `nextPage` rule is re-stated |
| Date display "Today 22:42" / "12 Nov 14:20" | `useReportDates()` exported by `src/features/my-reports/index.ts` | Card and detail times |
| Per-text direction | `textDirection` exported by `src/features/notifications/index.ts` | Dispatcher-typed text may be Arabic or English |
| LTR isolation of Latin runs | `isolateLtr` in `src/lib/format.ts` | Radius numbers in Arabic |
| Error normalisation | `toFormErrors` (`@istigaba/mobile-auth`), `useMessageText` (`src/lib/messages.ts`) | Error state text |
| Notification type icon (triangle, danger tint) | `src/features/notifications/components/NotificationIcon.tsx` | Visual reference for the alert card icon (same tokens) |
| Screen shells | `src/components/Screen.tsx`, `BackHeader.tsx` | List and detail screens |
| UI primitives | `@istigaba/ui` (`Text`, `Button`, `FormMessage`, `TriangleAlert`, `useTokens`, `useLang`) | All UI; no new primitive expected |
| Tabs layout | `app/(tabs)/_layout.tsx` (Home, My reports, My account) | Add the Alerts tab |
| Home | `src/components/HomeScreen.tsx` | Add the card; restore the two-card row |
| ESLint feature boundaries | `eslint.config.js` (`src/features/*` generic pattern) | A new feature folder needs **no** ESLint change |

### 2.3 Prior decisions S10 lifts or keeps

| Decision | Source | Effect in S10 |
|---|---|---|
| S3 D2: later-slice parts hidden, not disabled | `S3-mobile.md` | Area alerts card and Alerts tab become visible now |
| S5 owner decision 6: security card full width "until S10" | `S5-mobile.md` | Lifted: security + area alerts become a two-card row (design 01) |
| S6 Q4 / S9 Q1: no timed polling | `S6-mobile.md`, `S9-mobile.md` | Kept for alerts |
| S6 Q5: notification without `report_id` shows a gentle notice | `S6-mobile.md` | Changed for `geographic_alert` rows with `alert_id` (Q4) |
| S6 Q9: bell in the home header only | `S6-mobile.md` | Kept; no badge on the Alerts tab (design shows none) |

---

## 3. API Contract Analysis — `GET /me/area-alerts`

### 3.1 Operation

| Item | Value | Label |
|---|---|---|
| operationId | `listMyAreaAlerts` | Confirmed |
| Method / path | `GET /me/area-alerts` (base URL from `apiTarget`, e.g. `/api/v1`) | Confirmed |
| Auth | Bearer JWT required | Confirmed |
| Roles | Citizen, Dispatcher, Field Unit Representative, System Administrator; `x-required-permissions: []` | Confirmed |
| Ownership | "Alerts for which the caller received a `geographic_alert` notification" | Confirmed |
| Semantics | Newest first; eligibility was evaluated **when the alert was sent** (consent + last known location). A user who enters the area later does not get older alerts (D-16, still marked open in the description) | Confirmed / S10-G6 |
| Rate limit | Not flagged `x-rate-limited`; no 429 documented | Confirmed |
| Idempotency | Not applicable (GET) | Confirmed |
| Request body | None | Confirmed |

### 3.2 Query parameters

| Name | Type | Rules | Client use |
|---|---|---|---|
| `page` | integer | min 1, default 1, 1-based | Infinite list page param |
| `per_page` | integer | min 1, max 100, default 25 (D-27 proposed) | Fixed `20` (same as notifications, Q12) |

**No filtering, no sorting, no search, no `since`/`after_id` parameter** exist on this operation. The client sends nothing else (acceptance criterion of P0-02).

### 3.3 Response 200

```
{ data: AreaAlert[], meta: PageMeta }
```

`AreaAlert` (all six fields **required**; no nullable field):

| Field | Type | Notes for the UI |
|---|---|---|
| `id` | string, uuid | Key, detail route param, link to `Notification.alert_id` |
| `title` | string | ERD `varchar(150)`; dispatcher-typed; language not defined (S10-G9) |
| `hazard_description` | string | ERD `text`; may be long and multi-line |
| `center` | `GeoPoint` `{latitude −90..90, longitude −180..180}` | Hazard centre, **not** the citizen's location |
| `radius_m` | integer | Metres; no minimum on `AreaAlert` (create requires ≥1; upper bound S10-G10) |
| `created_at` | string, date-time | Display time and sort reference |

Not present (and therefore not shown or assumed): severity, hazard type/category, expiry/active state, read state, `notification_id`, sender (`created_by` is only on the dispatcher `GeographicAlert`), address/area name.

`PageMeta`: `page`, `per_page`, `total` (required); `unread_count` optional and documented "only on notification lists" (ignored here).

Pagination: offset pages; next page exists while `page * per_page < total` (same rule as notifications). Newest-first offset paging can shift when a new alert arrives between page loads, so rows are **de-duplicated by `id`** (P0-04).

### 3.4 Error responses

| Status | Schema / code | Documented | Client behaviour |
|---|---|---|---|
| 401 | `Error`, `unauthenticated` | yes | Handled centrally by `api-client` refresh rotation; failed refresh → signed out (existing AuthGate) |
| 403 | `Error`, `forbidden` | yes | Error state with `errors:forbidden` text + retry (not expected for a Citizen) |
| 500 | `Error`, `internal_error` | yes | Error state + retry |
| Network / timeout | `ApiError` network kind | n/a | Error state + retry; already loaded rows stay visible with an inline notice |
| 400 / 422 | — | **no** (S10-G2) | Never sent by the client (valid `page`/`per_page` only); if received, generic error state |
| 429 | — | **no** (S10-G2) | Generic `errors:rate_limited` text via `toFormErrors`; no special cooldown |

### 3.5 Related operations

| Operation | Relation | Status |
|---|---|---|
| `listMyNotifications` (`GET /me/notifications`, filters `type`, `is_read`, `page`, `per_page`) | Each alert creates one `geographic_alert` notification with `alert_id`; source for the home badge (Q2) and for mark-read (Q3) | Contract only (backend N-G5) |
| `markNotificationRead` (`POST /me/notifications/{id}/read`) | Marks the alert's notification read (Q3) | Contract only |
| `updateMyLocation` (`PUT /me/location`) | Sent every 60 s by the existing foreground sender; makes the citizen eligible | **Implemented** (S1) |
| `updateMyLocationConsent` (`PUT /me/location-consent`) | Consent off → never a recipient; revoke clears location (D-15) | **Implemented** (S1) |
| `getCurrentUser` (`GET /me`) | `location_consent` drives the consent callout | Implemented |
| `createGeographicAlert` / `listGeographicAlerts` / `getGeographicAlert` | Dispatcher side (web-ops). Not callable by a Citizen | Not implemented; not for mobile |
| WebSocket `geographic_alert.received`, `notification.created` | Live delivery | Deferred (RT-G1..G5) |

### 3.6 What the contract does not offer (impacts design)

- **No `GET /me/area-alerts/{alertId}`.** The detail screen can only show an alert that the list returned (S10-G3).
- **No read state on alerts.** "Unread" exists only on the linked notification (S10-G4).
- **No `alert_id` filter on notifications.** Matching an alert to its notification means scanning a page of `geographic_alert` notifications (Q3).

### 3.7 Contract ↔ `packages/api-types` check

| Item | YAML | `openapi.d.ts` | Match |
|---|---|---|---|
| Query | `page?`, `per_page?` | `query?: { page?: PageParam; per_page?: PerPageParam }` | Yes |
| 200 body | `{data: AreaAlert[], meta: PageMeta}` both required | same | Yes |
| `AreaAlert` | 6 required fields | 6 non-optional fields, `center: GeoPoint`, `radius_m: number` | Yes |
| Errors | 401, 403, 500 | 401, 403, 500 | Yes |

Types used by the app: `Schema<'AreaAlert'>`, `Schema<'PageMeta'>`, `NonNullable<operations['listMyAreaAlerts']['parameters']['query']>`. No hand-written duplicates.

### 3.8 Prism behaviour (probe, 2026-12-10)

- `GET /me/area-alerts` with a dummy bearer → 200, **generated values only** (no examples): one row `title: "string"`, `hazard_description: "string"`, `center` = the GeoPoint example, `radius_m: 0`, `created_at: 2019-08-24T14:15:22Z`; `meta: {page: 0, per_page: 0, total: 0, unread_count: 0}` (S10-G7).
- `?page=2&per_page=10` → 200. `?per_page=101` → 422 `application/problem+json` generated by Prism (not a contract error, S10-G2).
- No `Authorization` → 401. `Prefer: code=403` → 403.
- `GET /me/notifications?type=geographic_alert&is_read=false` → Prism ignores the filters (returns a `status_update` row).

Consequence: Prism proves request shape and response schema only; UI behaviour (order, empty, pagination, badge) is proven with Jest fixtures.

---

## 4. Design & User Roles Mapping

### 4.1 Design pages

| Page | Element | Contract support | Plan |
|---|---|---|---|
| `01-home` | "My area alerts" card, triangle icon, subtitle "Hazards near your location", in a two-card row with "Security report" | Navigation only | P1-03 |
| `01-home` | Red badge "1" on the card | **No direct field.** Possible via unread `geographic_alert` notifications (Q2, S10-G4) | P1-03 (Q2) |
| `01-home`, `04-my-reports` | Bottom tab "Alerts" (triangle), 3rd of 4 tabs: Home, My reports, Alerts, Account | Navigation only | P1-02 |
| `08-notifications` | "Area alert: gas leak in Mazzeh" row, triangle on danger tint, body, time | `Notification` (`type`, `title`, `body`, `alert_id`) — already rendered by S6 | P1-06 (tap target, Q4) |
| — | **Area alerts list screen** | `listMyAreaAlerts` | **No Design** (Q1) |
| — | **Alert detail screen** | Row from the list only | **No Design** (Q1) |
| — | Loading, empty, error, consent/permission callouts, "alert not available" | — | **No Design** |

Design export status: the INDEX maps UI UX design PDF pages 1, 2, 4, 5, 8, 9, 10, 12, 13, 15 (ar) and their en pairs. Whether one of the unrecorded pages is an area alerts list/detail is **unknown**: this plan did not open the PDF (root `CLAUDE.md` §9: never read the original PDFs). → **Q1**.

If no page exists, list and detail are built from existing styles (card = `ReportCard`/notification row anatomy: `bg-card`, `border-border`, `rounded-lg`, triangle tile in `callout-danger-bg`/`danger-text`, title `title-sm`, body `body` in `text-secondary`, time `caption`) and marked "no design, needs review".

### 4.2 Proposed screen content (No Design)

**Alert card (list row):** triangle tile (decorative, hidden from screen readers) · `title` (max 2 lines, own text direction) · `hazard_description` (max 3 lines, ellipsis) · time via `useReportDates().dayTime(created_at)` · whole card is one button, accessible label "Area alert: <title>, <time>", hint "Opens the alert details".

**Detail:** `BackHeader` "Area alert" · triangle tile + `title` (full) · time (day + time) · full `hazard_description` (selectable, own direction) · "Affected area: within <radius>" (radius formatted, §5.5; hidden when `radius_m ≤ 0`) · info note "This alert was sent to you because your last known location was inside the area when it was sent." (D-16). Coordinates / "Open in maps" only if Q7 says so.

**List header callouts (above the list, never blocking the list):**

| State (in this order) | Callout | Action |
|---|---|---|
| `me.location_consent === false` | info: "Location sharing is off. You will not receive new alerts for your area." | "Turn on" → `auth.useLocationConsent().mutate(true)` (Q6) |
| consent on, OS permission `undetermined` or `denied` | info: "Allow location access so we can send you alerts for your area. It is used only while the app is open." | "Allow" → `requestLocationPermission()` (explained first, Q6) |
| consent on, OS permission `blocked` | info: same text + "Location access is blocked in your device settings." | "Open settings" → `Linking.openSettings()` (Q6) |
| consent on, permission granted | none | — |

Existing alerts are always shown regardless of consent (they were already delivered).

### 4.3 States

| State | Trigger | UI |
|---|---|---|
| Loading (first page) | query pending, no rows | Loading line (`common:loading`) under the callouts |
| Empty | 200 with `data: []` on page 1 | Triangle in muted circle + "No area alerts" + "Alerts the operations room sends to your area will appear here." |
| Error (no rows) | 401-after-refresh excluded; 403/500/network | `FormMessage` danger "Could not load area alerts" + mapped message + "Try again" |
| Error (rows loaded) | refetch/pull fails | Rows stay; inline notice "Could not refresh. Showing the last loaded alerts." + "Try again" |
| Next page loading / failed | `onEndReached` | Footer loading line / footer error + "Try again" (guarded, no auto-retry loop) |
| Refreshing | pull to refresh | `RefreshControl` spinner, own state (not the first-load state) |
| Detail not found | id not in loaded pages and not on a fresh page 1 | "This alert is no longer available." + "Back to area alerts" |

### 4.4 Roles

| Role | In `mobile-citizen` | Effect |
|---|---|---|
| Citizen | Only allowed role (S1: `allowedRole: 'Citizen'`) | Full S10 scope |
| Dispatcher, Field Unit Representative, System Administrator | Rejected at sign-in by `mobile-auth` role gate | No S10 behaviour; the contract lets them call the endpoint but the app never reaches it |
| Anonymous (signed out) | No tabs; AuthGate | Not applicable |

H1 is not affected: `AreaAlert` contains no reporter or user identity, and the request carries no identity beyond the bearer token.

---

## 5. Architecture & Technical Approach

### 5.1 Feature placement

New feature folder `src/features/area-alerts/` (Proposed, Q11), following the nested `CLAUDE.md` layout:

```
src/features/area-alerts/
├── api/areaAlerts.api.ts            # listMyAreaAlerts + unread-badge read on listMyNotifications
├── hooks/areaAlertsKeys.ts          # ['area-alerts', ...] query keys
├── hooks/useAreaAlerts.ts           # useInfiniteQuery, nextPage, dedupe/valid rows (select)
├── hooks/useAreaAlert.ts            # one alert from the cache, page-1 fallback
├── hooks/useAreaAlertsBadge.ts      # unread geographic_alert count (Q2)
├── hooks/useMarkAlertNotificationRead.ts   # Q3
├── hooks/useLocationReadiness.ts    # consent + OS permission state for the callouts
├── schemas/areaAlert.schema.ts      # Zod row guard (defensive, like chat/message.schema.ts)
├── format.ts                        # radius formatting, row merge/dedupe (pure)
├── components/AreaAlertCard.tsx
├── components/AreaAlertIcon.tsx
├── components/LocationReadinessCallout.tsx
├── components/AreaAlertsEmpty.tsx
├── screens/AreaAlertsScreen.tsx
├── screens/AreaAlertDetailScreen.tsx
└── index.ts                         # AreaAlertsScreen, AreaAlertDetailScreen, AreaAlertsHomeCard? (see P1-03), useAreaAlertsBadge
```

Routes (thin, render a screen only): `app/(tabs)/alerts.tsx` → `AreaAlertsScreen`; `app/alerts/[alertId].tsx` → `AreaAlertDetailScreen`.

### 5.2 State management

- Server state: TanStack Query only (`useInfiniteQuery` for the list, `useQuery` for the badge, `useMutation` for mark-read). No Zustand store (no client state needed), no persister: alert data never reaches AsyncStorage (CLAUDE.md "never report data … in AsyncStorage"; alerts treated the same way).
- Query keys: `areaAlertsKeys.all = ['area-alerts']`, `.list = ['area-alerts', 'list']`, `.badge = ['notifications', 'area-alerts-unread']` (under `['notifications']` so the existing notification mark-read / mark-all-read invalidation also refreshes the badge, P0-05).
- Detail reads the list cache (`queryClient.getQueryData(areaAlertsKeys.list)`), no second copy of the data.

### 5.3 Refresh strategy (no timer)

Triggers: (1) list mount; (2) Alerts tab regains focus (`useFocusEffect`, first focus = mount, no double request); (3) app back to foreground (existing `useRefetchOnForeground`); (4) pull to refresh; (5) the home badge query refetches on home focus/foreground. No `setInterval`, no `refetchInterval` (tested by source scan + runtime spy, as in S9).

### 5.4 Error handling

`toFormErrors(error, 'other').form` → `useMessageText()`; unknown → `errors:unknown_error`. 401 is never shown as an error state (session layer). No retry loops: TanStack default retry for queries stays as configured in `AppProviders` (verify in P0-03, do not change globally).

### 5.5 Data mapping

- Row guard: Zod `AreaAlert` schema mirroring the contract (uuid id, non-empty strings, GeoPoint ranges, integer radius, ISO date). Invalid rows are dropped, never rendered half-filled; a fully invalid body → error state.
- Merge: flatten pages in server order, keep the **first** occurrence of each `id`; no client re-sort (contract guarantees newest first).
- Radius: `< 1000` → "<n> m"; `≥ 1000` → "<x> km" with one decimal, trailing `.0` removed (2500 → 2.5 km, 50000 → 50 km); Latin digits, `isolateLtr` in Arabic; `≤ 0` or non-integer → line hidden.
- Text direction per field via `textDirection`.

### 5.6 Privacy & security

- No coordinates, titles or descriptions in `console.*` (CLAUDE.md Don't; H6).
- Request carries only `page`/`per_page`; nothing about the device location is sent by S10 code (location stays with the existing sender).
- No AsyncStorage / SecureStore writes of alert data.
- Requesting OS permission happens only after a visible explanation and a user tap (Q6), foreground only (D-32).

---

## 6. Implementation Plan

### P0 – Data / API Layer

| ID | Task | Description | Files | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| S10-P0-01 | Sync and baseline | `git pull --rebase origin main`; check `git branch --list "codex/*" "claude/*"` and stash; run `/sync-track-a` if Track A commits arrived; re-run Track B gates if `packages/*`, lockfile or `eslint.config.js` changed (root §12.4) | `docs/progress-mobile.md` (entry) | Plan approved | Baseline recorded; any contract change to `listMyAreaAlerts`/`AreaAlert` re-read before P0-02 |
| S10-P0-02 | Area alerts API module | `areaAlertsApi.list(query)` → `api.request('get', '/me/area-alerts', { query })`; types `AreaAlert = Schema<'AreaAlert'>`, `AreaAlertsPage = { data: AreaAlert[]; meta: Schema<'PageMeta'> }`, `ListMyAreaAlertsQuery` from `operations` | `src/features/area-alerts/api/areaAlerts.api.ts` | P0-01 | Only `page` and `per_page` can be passed (type-level); no `any`; uses `api` from `src/lib/api.ts`; Jest `FR-012` test asserts method, path and query |
| S10-P0-03 | Row schema and pure helpers | Zod guard for `AreaAlert`; `mergeAlertPages(pages)` (flatten, drop invalid, dedupe by id, keep order); `formatRadius(m, lang)` | `schemas/areaAlert.schema.ts`, `format.ts` | P0-02 | Unit tests: invalid uuid/empty title/out-of-range lat/non-integer radius dropped; duplicate id across pages kept once (first); order unchanged; radius 1→"1 m", 999→"999 m", 1000→"1 km", 2500→"2.5 km", 50000→"50 km", 0/−5/1.5 → hidden |
| S10-P0-04 | List hook | `useAreaAlerts()`: `useInfiniteQuery` key `['area-alerts','list']`, `per_page: 20`, `initialPageParam: 1`, `getNextPageParam` = `page*per_page < total ? page+1 : undefined`, `select` → merged rows + `hasNextPage` | `hooks/areaAlertsKeys.ts`, `hooks/useAreaAlerts.ts` | P0-03 | Tests: page 2 requested only when `page*per_page < total`; Prism-style `meta` zeros → no next page; a new alert shifting page 2 produces no duplicate row |
| S10-P0-05 | Badge hook (Q2) | `useAreaAlertsBadge()`: `listMyNotifications({ type: 'geographic_alert', is_read: false, per_page: 1 })` → `meta.total`; returns `undefined` on pending/error; key under `['notifications']` | `api/areaAlerts.api.ts` (adds `unreadNotifications`), `hooks/useAreaAlertsBadge.ts` | P0-02, Q2 | Request has exactly `type=geographic_alert&is_read=false&per_page=1`; `undefined` (no badge) on error; invalidated by existing notification mark-read/mark-all (key prefix test). Calls the notifications **endpoint** through `api`, not the notifications feature internals (boundary) |
| S10-P0-06 | One-alert hook | `useAreaAlert(id)`: read merged rows from the list cache; if missing, fetch page 1 once (`per_page: 100`) into the same cache and search again; return `{ alert, status: 'found' | 'loading' | 'not_found' | 'error' }` | `hooks/useAreaAlert.ts` | P0-04 | Tests: found from cache with **zero** requests; deep link miss → exactly one page-1 request; still missing → `not_found`; network error → `error` with retry |
| S10-P0-07 | Mark the alert's notification read (Q3) | `useMarkAlertNotificationRead()`: on detail open, read up to 100 unread `geographic_alert` notifications (`type`, `is_read=false`, `per_page=100`), find `alert_id === id`, `POST /me/notifications/{id}/read`; fire-and-forget; invalidate `['notifications']` on settle | `hooks/useMarkAlertNotificationRead.ts`, `api/areaAlerts.api.ts` | P0-05, Q3 | Tests: matching unread row → one POST with that notification id; no match → no POST; failure never blocks the detail and shows nothing; badge refetched after success |
| S10-P0-08 | Location readiness hook | `useLocationReadiness()`: `consent` from `auth.useMe().data?.location_consent`; OS permission from `services/location.getLocationPermission()` re-checked on focus and foreground; actions `enableConsent()` (`auth.useLocationConsent().mutate(true)`), `requestPermission()`, `openSettings()` (`Linking.openSettings`) | `hooks/useLocationReadiness.ts` | Q6 | Tests: state machine consent-off → permission-needed → blocked → ready; consent error surfaced as text; permission requested **only** from `requestPermission()`; never requests background permission |
| S10-P0-09 | Feature public surface | `index.ts` exports screens + badge hook (+ home card if P1-03 places it here) | `src/features/area-alerts/index.ts` | P0-02..08 | ESLint boundary rule passes; other features import only `index.ts` |
| S10-P0-10 | i18n keys | Append `mobile.tabs.alerts` and a new `mobile.areaAlerts` object (home card title/body/badge label, list title, card a11y label/hint, detail labels, radius m/km, D-16 note, empty, errors, callouts, buttons, not-found) in **both** `ar.ts` and `en.ts`; no existing key edited, renamed, reordered or reformatted | `packages/i18n/src/locales/ar.ts`, `en.ts` | P0-01 | `@istigaba/i18n` tests green; new key set identical in ar/en (Jest `area-alerts-i18n`); `git diff` shows insertions only |
| S10-P0-11 | Docs touch (Track B files only) | Add `area-alerts` to the Features line of `apps/mobile-citizen/CLAUDE.md` (Q11) | `apps/mobile-citizen/CLAUDE.md` | Q11 | One-line change |

### P1 – UI / Screens / UX

| ID | Task | Description | Files | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| S10-P1-00 | Design pages (Q1) | If the owner confirms an alerts page exists in the UI UX design PDF, owner-provided export as `13-area-alerts.{ar,en}.png` (and `14-area-alert-detail` if any) + INDEX rows; otherwise mark both screens "no design, needs review" in INDEX notes | `apps/mobile-citizen/design/*`, `design/INDEX.md` | Q1 | INDEX row(s) added or the "no design" note recorded; no PDF read by the agent |
| S10-P1-01 | Alert card + icon | `AreaAlertIcon` (triangle on `callout-danger-bg`, `danger-text`, decorative) and `AreaAlertCard` (§4.2) | `components/AreaAlertIcon.tsx`, `components/AreaAlertCard.tsx` | P0-03, P0-10 | Renders title (2 lines), description (3 lines), `dayTime`; one accessible button with label/hint; semantic tokens only; logical props (`text-start`, `ms-*`); text direction per field; no colour-only meaning (icon + "Area alert" in a11y label) |
| S10-P1-02 | Alerts tab | Add `Tabs.Screen name="alerts"` (title `mobile:tabs.alerts`, `TriangleAlert` via `tabIcon`) between `reports` and `profile`; route file `app/(tabs)/alerts.tsx` | `app/(tabs)/_layout.tsx`, `app/(tabs)/alerts.tsx` | P0-09 | Tab order Home, My reports, Alerts, My account (designs 01/04) in ar and en; route types regenerate (`pnpm --filter mobile-citizen typecheck`) |
| S10-P1-03 | Home card + badge | Replace the full-width security card with a two-card row: "Security report" + "My area alerts" (stacked `EntryCard` style, `TriangleAlert`), card → `router.push('/(tabs)/alerts')` (or `/alerts` tab href); badge from `useAreaAlertsBadge()` shown only for a number > 0, "9+" above 9, accessible "<n> unread area alerts"; lift S5 decision 6 | `src/components/HomeScreen.tsx` (+ `AreaAlertsHomeCard` in the feature if the card owns the badge) | P0-05, P0-09, Q2 | Row order matches design 01 in RTL (security at start) and LTR; both cards equal width, wrap text, no truncation of the title at 200% font scale; no badge on error/undefined/0 |
| S10-P1-04 | List screen | `AreaAlertsScreen`: header title, `LocationReadinessCallout`, `FlatList` of cards, `RefreshControl`, `onEndReached` next page (guarded), footer loading/error, empty and error states (§4.3), tap → `/alerts/[alertId]` | `screens/AreaAlertsScreen.tsx`, `components/AreaAlertsEmpty.tsx`, `components/LocationReadinessCallout.tsx` | P0-04, P0-08, P1-01 | Newest first as returned; each §4.3 state reachable in tests; pull spinner independent of first load; a failed next page never loops; callout order as §4.2 table |
| S10-P1-05 | Detail screen + route | `AreaAlertDetailScreen` (§4.2) via `useAreaAlert(alertId)`; invalid id (not uuid) → not-found without a request; triggers P0-07 once per open | `screens/AreaAlertDetailScreen.tsx`, `app/alerts/[alertId].tsx` | P0-06, P0-07 | Shows full title/description/time/radius; D-16 note; not-found + "Back to area alerts"; back arrow mirrors in RTL; no map (unless Q7 changes it) |
| S10-P1-06 | Notification row → alert (Q4) | In `NotificationsScreen.open`: `type === 'geographic_alert' && alert_id` → mark read (existing) + `router.push('/alerts/[alertId]')`; other rows unchanged; `geographic_alert` without `alert_id` keeps the gentle notice | `src/features/notifications/screens/NotificationsScreen.tsx` | P1-05, Q4 | Updated `notifications.test.tsx` case (line ~238) + new case; `report_id` rows unaffected |
| S10-P1-07 | Refresh wiring | `useFocusEffect` refetch on tab re-focus (skip first focus); pull; foreground via existing focus manager; badge refetch on home focus | `screens/AreaAlertsScreen.tsx`, `HomeScreen.tsx` | P1-04 | Exactly one list request on open; one per later focus/foreground/pull; none in background; no interval (scan + spy) |
| S10-P1-08 | Accessibility, RTL, theme pass | Screen-reader labels, 44 dp targets, font scaling, ar RTL / en LTR, light/dark tokens | all P1 files | P1-01..07 | Checklist in §9 P1 met; strings only from `packages/i18n` |

### P2 – Testing / Quality Gates

All Jest tests live in `apps/mobile-citizen/test/` and carry FR/NFR IDs in their names (root §3.1).

| ID | Task | Description | Files | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| S10-P2-01 | Fixtures | Valid alerts (Arabic, English, mixed text; radius 500/2500/50000; today/yesterday/older), invalid rows, pages with overlap, notification rows with `alert_id` | `test/area-alerts-fixtures.ts` | P0 | Shared by all suites; dates built from the device clock (as in S9) |
| S10-P2-02 | API + schema unit tests | Request shape, query keys, Zod guard, merge/dedupe, radius format | `test/area-alerts-api.test.ts`, `test/area-alerts-format.test.ts` | P0-02..05 | Names include `FR-012`; cover every row of P0-02/03/05 acceptance |
| S10-P2-03 | Hook tests | `useAreaAlerts`, `useAreaAlert`, `useAreaAlertsBadge`, `useMarkAlertNotificationRead`, `useLocationReadiness` | `test/area-alerts-data.test.tsx` | P0-04..08 | Pagination, dedupe, cache hit with zero requests, deep-link fallback, badge undefined on error, mark-read match/no-match/failure, readiness state machine (`FR-012`, `FR-027`, `D-15`) |
| S10-P2-04 | Screen tests | List: order, card content ar/en, loading, empty, error + retry, rows-kept error, next page + footer error, pull, callouts (consent off → turn on; permission undetermined/denied → allow; blocked → open settings; granted → none). Detail: found, not found, invalid id, mark read once | `test/area-alerts-screen.test.tsx`, `test/area-alert-detail.test.tsx` | P1-04, P1-05 | `FR-012`, `FR-027`, `NFR-022` in names; no `act(...)` warnings in these suites |
| S10-P2-05 | Entry tests | Home two-card row and badge (0/1/12→"9+"/error), Alerts tab order ar/en, notification `geographic_alert` → detail | `test/area-alerts-entry.test.tsx`; update `test/home.test.tsx`, `test/sos-home.test.tsx` (their "area alerts hidden until S10" assertions), `test/notifications.test.tsx` (gentle-notice case) | P1-02, P1-03, P1-06 | Old "hidden" assertions replaced by "shown" assertions with `FR-005`/`FR-012`; S6 notice still covered for rows without `alert_id` |
| S10-P2-06 | Refresh tests | Open, tab focus, foreground, background (nothing), pull, no interval | `test/area-alerts-refresh.test.tsx` | P1-07 | Request counts exact; source scan finds no `setInterval`/`refetchInterval` in the feature |
| S10-P2-07 | Privacy tests | No coordinates/text in `console.*`; no AsyncStorage/SecureStore writes of alert data; list request carries only `page`/`per_page`; detail shows no sender/identity even if an unexpected `created_by` arrives | `test/area-alerts-privacy.test.tsx` | P1 | `NFR-012` in names; spies over full flows |
| S10-P2-08 | i18n test | Every `mobile.areaAlerts.*` key and `mobile.tabs.alerts` exists in ar and en with the same shape | `test/area-alerts-i18n.test.ts` | P0-10 | `NFR-022` |
| S10-P2-09 | Prism contract test (opt-in) | `PRISM_URL`-gated, node env, same mock-client pattern as `notifications.prism.test.ts` / `chat.prism.test.ts` (`Prefer` header per test): 200 schema (Zod guard accepts Prism row), `page`/`per_page` accepted, 401 without token, 403 via `Prefer: code=403`, 500 via `Prefer: code=500`, badge request shape on `/me/notifications` | `test/area-alerts.prism.test.ts` | P0 | Skipped without `PRISM_URL`; green with `pnpm mock:api` running |
| S10-P2-10 | Real-API test (opt-in, run deferred) | `REAL_API_URL`-gated, like `real-api.sos.test.ts`: citizen with consent + location inside a circle receives the alert in `listMyAreaAlerts`; consent off → not listed; newest first; pagination; `geographic_alert` notification with matching `alert_id`; mark read lowers the filtered `total` | `test/real-api.area-alerts.test.ts` | S10-G1 (+ a way to create alerts: dispatcher token + `createGeographicAlert`) | Written in P2, **run only when Track A ships S10** (Blocked by Track A) |
| S10-P2-11 | Quality gates | Run the gates below; record results in `docs/progress-mobile.md` | — | P0–P2 | All green (or the known pre-existing warnings listed explicitly) |
| S10-P2-12 | Emulator visual pass | EAS dev build on Android against Prism (and real API when available): list/detail/home/tab/callouts in ar RTL + en LTR, light + dark; compare with design 01/04/08 and Q1 pages | — | P1, an EAS dev build | Differences listed in progress; Prism generated text ("string", radius 0) noted as a data limitation (S10-G7) |

**Quality gates (existing commands only):**

| Gate | Command |
|---|---|
| Typecheck (incl. Expo Router route types) | `pnpm --filter mobile-citizen typecheck` |
| Jest (citizen) | `pnpm --filter mobile-citizen test` |
| Jest (field, unaffected but shares `packages/i18n`) | `pnpm --filter mobile-field test` |
| i18n package | `pnpm --filter @istigaba/i18n test` |
| ESLint + Prettier (Track B paths) | `pnpm exec eslint apps/mobile-citizen packages/i18n` and `pnpm exec prettier --check apps/mobile-citizen packages/i18n docs/plans/S10-mobile.md docs/progress-mobile.md` (repo-wide `pnpm lint` also acceptable) |
| Prism contract | `pnpm mock:api` then `PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest test/area-alerts.prism.test.ts` |
| Traceability | `pnpm traceability` |
| Build validation (Android bundle) | `pnpm --filter mobile-citizen export` |
| Real API (deferred) | `REAL_API_URL=http://127.0.0.1:8000/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.area-alerts.test.ts` |

---

## 7. Track A Dependencies & Gaps

### 7.1 Status evidence

- `apps/api/app/Modules/Notifications/` holds only `.gitkeep` folders and an empty `routes.php`; no module route matches `area-alerts` or `/alerts` (searched 2026-12-10). The tables `geographic_alerts` and `notifications` exist (migration `2026_11_26_000010`), nothing writes or reads them.
- `docs/progress.md`: Track A closed S5; S6 (notifications + realtime) is next; S10 not planned yet.
- `docs/traceability/implemented.json` has no S10/FR-012 entry.
- `updateMyLocation` / `updateMyLocationConsent`: implemented and tested (S1, `LocationTest`).

### 7.2 Gaps

| ID | Gap | Evidence | Request to Track A | Class |
|---|---|---|---|---|
| S10-G1 | `listMyAreaAlerts` not implemented; nothing creates alerts (`createGeographicAlert`, fan-out job) and no notification backend (N-G5) | §7.1 | Ship S10 backend (and S6 notifications for the badge/mark-read), with Contract Notes | **Blocking** for real-API verification (P2-10) and the real emulator pass only. **Non-blocking** for P0–P2 on Jest + Prism |
| S10-G2 | No 400/422 documented for invalid `page`/`per_page`; no 429 | YAML responses = 401/403/500; Prism invents 422 | Document the 400/422 used by other paginated lists (and 429 if a limiter applies) | Non-blocking |
| S10-G3 | No citizen single-alert read | §3.6 | Consider `GET /me/area-alerts/{alertId}` (ownership as the list, 404 otherwise) | Non-blocking (P0-06 fallback) |
| S10-G4 | Alerts have no read state; badge depends on `listMyNotifications` with `type` + `is_read` filters; confirm `meta.total` reflects both filters; no `alert_id` filter | §3.3, §3.6 | Confirm `total` semantics with filters; optionally add `alert_id` filter or `notification_id`/`is_read` on `AreaAlert` | Non-blocking (Q2/Q3 defaults degrade to "no badge") |
| S10-G5 | Retention: read notifications are deleted after 90 days (root §4), while list ownership is "alerts for which the caller received a notification" | root `CLAUDE.md` retention; YAML ownership | Confirm an alert stays listed after its notification is purged (ownership by delivery record, not by the live row) | Non-blocking (display only; a vanished old alert is acceptable until answered) |
| S10-G6 | D-16 still "open" in the description | YAML description | Confirm D-16 as final for FR-012 | Non-blocking (UI copy follows D-16) |
| S10-G7 | No `AreaAlert` / paged examples; Prism returns `radius_m: 0`, year-2019 date, `meta` zeros | §3.8 | Add examples (Arabic title/description, 2 rows, real `meta`) and a `geographic_alert` notification example with `alert_id` | Non-blocking |
| S10-G8 | Realtime `geographic_alert.received` / `notification.created` | S6 RT-G1..G5 open; no `laravel-echo`/`pusher-js` in `apps/mobile-citizen/package.json` | RT-G1..G5 as already requested in S6 | **Deferred Work** |
| S10-G9 | Language of `title`/`hazard_description` undefined (like N-G1) | ERD columns, no language field | Confirm text is stored as typed by the dispatcher | Non-blocking (shown as returned, own direction) |
| S10-G10 | Radius upper bound: contract says "undefined (D-13)" while root `CLAUDE.md` and seeds say `radius_m ≤ 50000` | YAML `CreateGeographicAlertRequest`, seeds | Align the contract with `alert_max_radius_m` | Non-blocking (formatter handles any integer) |
| N-G6 | Area alerts in `mobile-field` | S6 plan | Unchanged; decide in a later field slice | Deferred Work (out of this plan) |

### 7.3 What can run independently now

P0-01..P0-11, P1-00..P1-08, P2-01..P2-09, P2-11 (all on Jest + Prism), and P2-12 against Prism.

### 7.4 What waits for Track A

P2-10 run, real-API part of P2-12, badge/mark-read verified on real data (S10-G1, G4), realtime (S10-G8).

---

## 8. Risks & Technical Decisions

### 8.1 Risks

| Risk | Impact | Mitigation |
|---|---|---|
| No design for list/detail | Visual rework after review | Reuse existing card/notification anatomy; Q1; P2-12 comparison |
| Badge semantics differ from Track A's filter behaviour (S10-G4) | Wrong count | Hide the badge on any doubt (`undefined`); confirm with Track A before real-API sign-off |
| Mark-read scan limited to 100 unread alert notifications | A very old unread alert is not marked from detail | Acceptable; notification centre still marks it; S10-G4 alternative |
| Offset paging shifts when alerts arrive | Duplicates / skipped rows | Dedupe by id; refresh resets to page 1 |
| Citizen with consent on but OS permission never granted receives nothing silently | FR-012 appears broken | Readiness callout (Q6) |
| Prism generated data hides UI issues | False confidence | Jest fixtures for behaviour; Prism only for shape |
| Turning a 3-tab bar into 4 tabs | Label truncation at large font scale | Short labels; check at 200% scale in P1-08 |
| Lifting S5 decision 6 breaks existing home tests | Red tests | Update in P2-05 in the same change |
| Windows Jest transform-cache `EPERM` / long-lived TanStack timers | Flaky local runs | Known; same workarounds as S9 (`--forceExit` for single files) |

### 8.2 Decisions requiring owner approval

| Q | Question | Options | Recommended |
|---|---|---|---|
| Q1 | Is there an area alerts list/detail page in the UI UX design PDF? | (a) yes → owner exports `13-…`/`14-…`; (b) no → build "no design, needs review" | Owner checks; (b) until then |
| Q2 | Source of the home card badge | (a) unread `geographic_alert` notifications via `listMyNotifications(type, is_read=false, per_page=1).meta.total`; (b) no badge | (a) |
| Q3 | Does opening an alert mark its notification read? | (a) yes, detail open marks the matching unread notification (scan ≤100); list open marks nothing; (b) never from alerts screens | (a) |
| Q4 | Tapping a `geographic_alert` notification | (a) open the alert detail when `alert_id` is set; (b) keep the S6 gentle notice | (a) |
| Q5 | Detail of an alert not in the loaded pages | (a) one page-1 fetch (`per_page=100`) then "no longer available"; (b) page through until found | (a) |
| Q6 | Location callouts on the alerts screen | (a) inline "Turn on" consent + explained OS permission request + "Open settings" when blocked; (b) a link to My account only | (a) |
| Q7 | Map / coordinates in detail | (a) radius text only, no map, no coordinates; (b) also centre coordinates (LTR isolated); (c) also "Open in maps" external link | (a) (map waits for MapLibre + EAS build) |
| Q8 | Distance from the citizen to the centre | (a) not shown; (b) computed on device | (a) |
| Q9 | Refresh strategy | (a) focus/foreground/pull, no timer (S6 Q4, S9 Q1); (b) add polling | (a) |
| Q10 | Tab label, icon, position | (a) "Alerts"/"التنبيهات", triangle, 3rd of 4 (designs 01/04), no tab badge; (b) other | (a) |
| Q11 | Feature folder name | (a) `src/features/area-alerts/` + add it to the Features line of `apps/mobile-citizen/CLAUDE.md`; (b) inside `notifications` | (a) |
| Q12 | Page size | (a) 20 (as notifications); (b) contract default 25 | (a) |

### 8.3 Track A requests to send (on approval)

S10-G1..G7, G9, G10 (§7.2), recorded in `docs/progress-mobile.md` "Open with Track A". No Track A file is edited by Track B.

### 8.4 Owner decisions (2026-12-10)

Owner reply: "Approve as recommended". Every question takes the recommended answer:

| Q | Decision |
|---|---|
| Q1 | The owner checks the UI UX design PDF for an alerts page; until a page is exported, list and detail are built as "no design, needs review" (the agent never reads the PDF) |
| Q2 | Home badge = `meta.total` of `listMyNotifications(type=geographic_alert, is_read=false, per_page=1)`; no badge when pending, failed or 0 |
| Q3 | Opening an alert detail marks its matching unread `geographic_alert` notification read (scan ≤ 100); opening the list marks nothing |
| Q4 | A `geographic_alert` notification with `alert_id` opens the alert detail; without `alert_id` the S6 gentle notice stays |
| Q5 | A detail not in the loaded pages: one page-1 fetch (`per_page=100`), then "no longer available" |
| Q6 | Inline callouts: "Turn on" consent, explained foreground permission request, "Open settings" when blocked |
| Q7 | Radius text only: no map, no coordinates, no external maps link |
| Q8 | No distance from the citizen to the centre |
| Q9 | Refresh on focus, foreground and pull only; no timer |
| Q10 | Tab "Alerts" / «التنبيهات», triangle icon, 3rd of 4 tabs, no tab badge |
| Q11 | Feature folder `src/features/area-alerts/`; added to the Features line of `apps/mobile-citizen/CLAUDE.md` in P0-11 |
| Q12 | Page size 20 |

---

## 9. Acceptance Criteria

### P0 — Data / API

- `GET /me/area-alerts` is called only through `api.request` with `page` (≥1) and `per_page` (20); no other query key, header or body is added by S10 code.
- Types come only from `@istigaba/api-types`; `tsc --noEmit` passes; no `any`, `@ts-ignore` or hand-written `AreaAlert` interface.
- Malformed rows are dropped; duplicates by `id` across pages appear once; server order is kept.
- Next page requested iff `page * per_page < total`.
- Badge hook returns `meta.total` of the filtered unread query, or `undefined` on pending/error (never a guessed number).
- Detail hook resolves from cache with zero requests; a cache miss makes exactly one page-1 request.
- Mark-read posts only for a notification whose `alert_id` equals the opened alert; failures are silent and never block.
- i18n: ar and en key sets identical; diff of `packages/i18n` shows insertions only.

### P1 — UI / UX

- Home matches design 01: two-card row (security + "My area alerts"), RTL and LTR; badge only for a positive count, "9+" above 9, announced to screen readers.
- Bottom bar: Home, My reports, Alerts, My account (designs 01/04), ar and en.
- Alerts list shows title, description excerpt and time per card, newest first; each of loading, empty, error-with-retry, rows-kept error, next-page loading/error, and pull-refresh is reachable and localized.
- Callouts appear in the §4.2 order and their buttons perform exactly: consent mutation `true`; foreground permission request after the explanation; `Linking.openSettings()`.
- Detail shows full title, description, day + time, radius ("500 m", "2.5 km"), D-16 note; invalid or unavailable id → "no longer available" with a way back.
- A `geographic_alert` notification with `alert_id` opens its detail (Q4); other notification behaviour unchanged.
- One list request on open; one more per tab re-focus, foreground and pull; none in background; no timer in the feature.
- Semantic tokens only; logical properties; status/meaning never by colour alone; light and dark readable; 44 dp touch targets.

### P2 — Tests / Gates

- New suites (§6 P2) green, each test name carries `FR-012` and, where relevant, `FR-005`, `FR-027`, `D-15`, `NFR-012`, `NFR-022`.
- Updated `home`, `sos-home`, `notifications` suites green.
- Full `mobile-citizen` and `mobile-field` Jest, `@istigaba/i18n`, typecheck, ESLint, Prettier, traceability and Android export green.
- Prism suite green with `pnpm mock:api` running; skipped without `PRISM_URL`.
- Real-API suite present and skipped without `REAL_API_URL`; its run is listed as pending on S10-G1.
- `docs/progress-mobile.md` entry appended with gates, open gaps and visual-review status.

---

## 10. Execution Order & Completion Checklist

### 10.1 Order and dependencies

```
Approval + Q1–Q12
  └─ P0-01 sync
       ├─ P0-10 i18n ─────────────────────────────┐
       ├─ P0-02 api ─ P0-03 schema/format ─ P0-04 list ─ P0-06 one alert
       │              └─ P0-05 badge ─ P0-07 mark read
       ├─ P0-08 readiness
       └─ P0-09 index, P0-11 CLAUDE.md line
            └─ P1-00 design (parallel, owner)
            └─ P1-01 card ─ P1-04 list ─ P1-07 refresh
               P1-02 tab        └─ P1-05 detail ─ P1-06 notification tap
               P1-03 home card + badge
                    └─ P1-08 a11y/RTL/theme pass
                         └─ P2-01..09 tests (written test-first per task: red → green)
                              └─ P2-11 gates ─ P2-12 emulator (Prism)
                                   └─ [Track A S10-G1] P2-10 real API run, real emulator pass
```

TDD rule (root §6.3): each P0/P1 task starts with its failing P2 test(s); the P2 rows list where those tests live.

### 10.2 Expected outcome per phase

| Phase | Outcome |
|---|---|
| P0 | Typed, tested data layer for alerts, badge, single alert, mark-read and location readiness; i18n keys; no visible UI change |
| P1 | Alerts tab, list, detail, home card with badge, notification tap to alert; app usable end-to-end on Prism and Jest |
| P2 | All suites and gates green; Prism contract proven; real-API suite ready and waiting for Track A |

### 10.3 Files expected to be created or changed

| Create | Change |
|---|---|
| `apps/mobile-citizen/src/features/area-alerts/**` (§5.1) | `apps/mobile-citizen/app/(tabs)/_layout.tsx` |
| `apps/mobile-citizen/app/(tabs)/alerts.tsx` | `apps/mobile-citizen/src/components/HomeScreen.tsx` |
| `apps/mobile-citizen/app/alerts/[alertId].tsx` | `apps/mobile-citizen/src/features/notifications/screens/NotificationsScreen.tsx` |
| `apps/mobile-citizen/test/area-alerts-*.test.ts(x)`, `area-alert-detail.test.tsx`, `area-alerts.prism.test.ts`, `real-api.area-alerts.test.ts`, `area-alerts-fixtures.ts` | `apps/mobile-citizen/test/home.test.tsx`, `sos-home.test.tsx`, `notifications.test.tsx` |
| `apps/mobile-citizen/design/13-…png` (only if Q1 = yes) | `packages/i18n/src/locales/ar.ts`, `en.ts` (append-only, `mobile.*`) |
| | `apps/mobile-citizen/CLAUDE.md` (Features line), `apps/mobile-citizen/design/INDEX.md`, `docs/progress-mobile.md` (append) |

Not touched: `apps/api`, `apps/ai-service`, `apps/web-*`, `packages/api-types`, `packages/api-client`, `packages/config`, `packages/web-ui`, `docs/api/*`, `eslint.config.js`, CI, `pnpm-lock.yaml` (no new dependency), `apps/mobile-field`.

### 10.4 Completion checklist (DoD, root §7 for Track B)

- [x] Plan approved; Q1–Q12 answered and recorded here (§8.4).
- [x] P0 tasks done; tests carry FR/NFR IDs (2026-12-10). Deviations: the detail lookup uses its own query key `['area-alerts','lookup']` instead of the list cache, so it never changes list paging; mark-read is a plain callback, not a `useMutation` (progress entry, "Deviations").
- [x] P1 tasks done; list and detail marked "no design, needs review" in `apps/mobile-citizen/design/INDEX.md` (2026-12-10).
- [x] P2 suites green; gates in §6 P2 green (Jest citizen and field, `@istigaba/i18n`, typecheck, ESLint, Prettier, traceability, Android export); Prism suite green against `pnpm mock:api` (2026-12-10). Real-API suite written and skipped (P2-10, open).
- [x] No identity field shown; no coordinates or alert text logged; nothing stored in AsyncStorage/SecureStore (`area-alerts-privacy.test.tsx`, NFR-012).
- [x] Arabic + English strings present and RTL/LTR covered in Jest; Arabic/English and light/dark seen on the emulator with the real API (P2-12, 2026-12-27).
- [x] No dependency added; no Track A file touched; i18n diff insertions only (`ar.ts` +41/−0, `en.ts` +43/−0).
- [x] Track A requests S10-G1..G10 recorded as open (`docs/progress-mobile.md`).
- [x] `docs/progress-mobile.md` appended (done, next, blockers, open decisions) (2026-12-10).
- [ ] Commits: Track B paths only, explicit `git add <paths>`, subjects with IDs (e.g. `feat(mobile-citizen): area alerts list and detail [FR-012,FR-005,NFR-022]`; i18n in its own commit `feat(i18n): mobile area alerts strings [FR-012,NFR-022]`), no AI attribution trailer (root §8).
- [x] S10-G1..G10 answered by Track A in `docs/api/CONTRACT_NOTES_TRACK_B.md` §S10 (2026-12-26). Realtime (S10-G8) done: `geographic_alert.received` refreshes the alerts list, `notification.created` the badge.
- [x] P2-10 run on the real API: 4 of 4 (2026-12-27).
- [ ] Still open: joint check on a physical phone; N-G6 presentation in the field app.
