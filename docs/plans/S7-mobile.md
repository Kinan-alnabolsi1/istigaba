# S7 Assignments + field — mobile plan (Track B: mobile-field, mobile-citizen)

**Current state (2026-12-15):** P7 (field realtime, TB-S7-1) is done and checked on a device (2026-12-14). What is left is TB-S7-2 (P5b, unit read) and TB-S7-3 (History tab), planned in §12; S7 closes (P8b) after both are checked on a device. The phase list below is the original plan and is kept as written.

Status: **Approved by the owner on 2026-12-07, with the recommended answers to Q1–Q13** (§10.3, "Owner decisions"). The two packages in §9 are approved for `mobile-field`; they are installed only at the start of the phase that needs them (`expo-image-picker` in P4, `expo-location` in P5a), not before. The new Track A requests S7-G1..G9 (§6.2) are approved to be sent to Track A and are still open. No code, package, contract or Track A file is changed by this plan. S6 mobile stays **suspended at P3** (see §3.3). Progress is logged in `docs/progress-mobile.md` (append-only) once execution starts.

Labels used: **Confirmed** (stated in the roadmap, SRS, contract or an approved decision), **Proposed** (this plan's suggestion), **Needs Confirmation**, **Blocked by Track A**, **No Design**.
Prism/realtime classes (§4): **Prism-Ready**, **Prism-Ready with Limitations**, **Track A Dependent**, **Realtime Dependent**, **Needs Confirmation**.

## 1. Purpose and scope

### 1.1 Why S7

- `docs/plans/SLICES.md` (approved) defines **S7 Assignments + field, FR-021, FR-026, FR-031..FR-033, FR-039**:
  - backend: assign, reassign (D-01), early close (D-03), mission status, unit availability/location;
  - frontend: "web-ops dispatch; **mobile-field missions**";
  - exit criterion: "One-active-assignment index tested; transition table fully tested" (backend, Track A).
- **Confirmed:** the slice's mobile work is the **field app** (missions, mission status, field action report, own unit availability and location). Assign/reassign/close (FR-026, D-01, D-03) and the simulation layer (FR-039) are Dispatcher actions or backend internals: the field app only *receives their effects* (new mission, cancelled mission).
- **Confirmed:** the citizen app has **no new S7 feature**. SLICES names only "mobile-field missions"; `CitizenReport` says "assignment and staff data are not exposed"; the statuses the field sets (`en_route`, `on_site`, `mission_completed`) are already rendered by S3 (`StatusBadge`, timeline, `reports.status.*` strings) and the `assignment`/`status_update` notifications by S6.

### 1.2 Requirement → mobile meaning

| FR | SRS text (summary) | Mobile meaning | App | Status |
|---|---|---|---|---|
| FR-031 | Show details of reports assigned to the unit only | Missions list (Active / History) and mission detail via `listFieldAssignments`, `getFieldAssignment` | field | Confirmed |
| FR-032 | Update to en route, on site, mission completed; reflected on the report (SRS §7) and the reporter is notified (FR-038) | Three explicit transition buttons (`markEnRoute`, `markOnSite`, `markMissionCompleted`); 409 handling; the server notifies the reporter | field | Confirmed |
| FR-033 | Attach a report of the action taken for the dispatcher | Field action form (text + one optional attachment) and the list of submitted actions (`submitFieldAction`, `listFieldActions`) | field | Confirmed |
| FR-021 | Show unit locations and availability on the map (ops); traceability: `updateMyFieldUnit` for the field rep | Unit screen: set availability; send the unit location (foreground, on duty, on each status update) via `PATCH /field/unit` | field | Confirmed (write); **Track A Dependent** for the read of the current state (S7-G1) |
| FR-026 | Dispatcher assigns; the unit is notified | No field action. New missions appear in the list (refetch now, realtime later); `assignment` notification exists since S6 | field (read only) | Confirmed |
| D-01 / D-03 | Reassignment / early close cancel the active assignment | The mission shows as cancelled; any transition on it returns 409 `assignment_not_active` → refresh + localized message | field (read only) | Confirmed |
| FR-039 | Simulation layer (backend) | Nothing on mobile | — | Confirmed (out of scope) |
| FR-038 | Reporter notified automatically | Server side. Field shows the design's footnote only; citizen already shows the notifications (S6) | both (read only) | Confirmed |
| FR-010 | Citizen tracks status | Regression only: en route / on site / mission completed render in tracking, My reports and the home card | citizen | Confirmed (no new work) |

### 1.3 In scope (proposed for approval)

- `mobile-field`: tab bar Missions, Unit, Notifications, Account (design 02/09/10); missions list Active/History; mission detail per status; the three transitions; field action form and list; unit availability; foreground unit location; opening a mission from an `assignment` notification (after N-G4); realtime on `private-field-unit.{id}` (blocked, §6).
- `mobile-citizen`: regression checks only (§8.6). No new screen, string or API call.
- `packages/i18n`: new keys under `mobile.missions.*`, `mobile.unit.*` (and `mobile.tabs.missions`, `mobile.tabs.unit`), append only.

### 1.4 Out of scope

See §11.

## 2. Sources of truth (read-only in this slice)

| Source | Used for |
|---|---|
| `docs/plans/SLICES.md` S7 row | Scope, FR list, "mobile-field missions" |
| `docs/srs.md` FR-021, FR-026, FR-031..033, FR-038, FR-039, §7 (states and transition rules) | Requirements; "the unit only moves 3 → 6" |
| `docs/api/openapi.yaml` | `listFieldAssignments`, `getFieldAssignment`, `markEnRoute`, `markOnSite`, `markMissionCompleted`, `submitFieldAction`, `listFieldActions`, `updateMyFieldUnit`, `getCurrentUser`; schemas `FieldAssignmentSummary`, `FieldAssignment`, `FieldReporter`, `ReporterAnonymous`, `AttachmentOut`, `FieldAction`, `SubmitFieldActionRequest`, `MissionUpdateResult`, `MissionStatus`, `UpdateFieldUnitRequest`, `FieldUnit`, `UnitAvailability`, `UnitRef`, `CurrentUser`, `GeoPoint`, `StaffRef`; responses `Conflict`, `ValidationFailed`, `TooManyRequests` |
| `docs/api/STATE_TRANSITIONS.md` §1 rows 3–5, 7, 8; §1.3; §2, §2.1, §2.2 | Mission chain, 409 codes `invalid_state_transition` / `assignment_not_active`, cancellation by reassignment and early close |
| `docs/api/REALTIME_EVENTS.md` §1, §2, §3.2–3.6, §4 | `private-field-unit.{id}`: `assignment.created`, `assignment.reassigned`, `assignment.status_changed`, `report.status_changed`; privacy rules |
| `docs/api/API_REQUIREMENTS_TRACEABILITY.md` FR-021, 026, 031–033, 039 | FR → operation mapping |
| `docs/api/API_DESIGN_DECISIONS.md` D-01, D-03, D-04, D-19, D-21, D-22b, D-23, D-24, D-32, D-34 | Reassign/close effects, action timing, reporter display name only, no auto availability, cancellation is an `assignment` notification, EXIF, limits, no push, permission codes |
| `docs/api/CONTRACT_NOTES_TRACK_B.md` | `/field/*` is **contract only** (no backend); error-code table (S7 codes); `listFieldUnits` not reachable from mobile |
| `docs/engineering/API_ENVIRONMENTS.md` | Prism: first example, `Prefer: code=…`, no state, `--errors` request validation |
| `docs/engineering/VERSIONS.md` | `expo-location` ~57.0.24, `expo-image-picker` ~57.0.22 (citizen, approved); MapLibre recorded; Echo/pusher-js for S6 |
| `apps/mobile-field/CLAUDE.md` | Scope, rules (409, location cadence, channel, no chat), structure (`missions`, `unit`, `services/location`) |
| `apps/api/CLAUDE.md` §Rate limits | Location updates 10/min; `submitFieldAction` is `x-rate-limited` but has no row (S7-G7) |
| `apps/mobile-field/design/` 02–10, `INDEX.md` | Layout (§7) |
| `docs/plans/S6-mobile.md` §10 | Open gaps RT-G1..G5, N-G1..G7 and owner answers Q1–Q10 |

**Differences between sources and how they are handled**

- STATE_TRANSITIONS rows 3–5 still say "pending `mission.update`"; D-34 and `openapi.yaml` list it as an approved code. The contract wins (no impact on mobile).
- Traceability lists FR-021 for the Field Unit Representative, but `listFieldUnits` is Dispatcher/Admin only and no field read of the own unit exists → S7-G1.
- Design 08's cancellation note names reassignment only; the contract also cancels on early close (D-03) → S7-G5, neutral wording proposed (Q7).
- Design 02 says "ordered by severity"; `listFieldAssignments` has no sort parameter → S7-G3, client order proposed (Q8).

## 3. Current state (checked 2026-12-07 at `cf5ea00`)

### 3.1 Repository and Track A

- `main` = `origin/main` (0 ahead / 0 behind after `git fetch`). Working tree clean before this session.
- The last Track A commit is `fd3c083` (docs/tooling), already synced and analysed by `/sync-track-a` in S6 P3. The later `ed90455` that touches `packages/i18n` is Track B's own commit (`mobile.*` keys). No `/sync-track-a` run was needed.
- Backend: `apps/api/app/Modules/Assignments` holds only field-unit admin/list code (S2 B-2). No `/field/*` route, no assignments, no field actions. S3 and S6 backends are not started either. **All S7 field operations are Prism only** (CONTRACT_NOTES "contract only").

### 3.2 mobile-field before S7

| Area | State | Reuse in S7 |
|---|---|---|
| Auth, AuthGate, role check, profile/password, theme, language | Done (S1) | As is |
| Tabs `(tabs)/_layout.tsx` | Home (placeholder), Notifications, Account | Replace Home by Missions + Unit (S6 Q1 already says "S7 replaces Home") |
| `features/missions`, `features/unit` | Empty `index.ts` stubs | Filled in S7 |
| `features/notifications` | Done (S6 P3): list, mark read, `notOpenable` notice on tap | P6 opens a mission from an `assignment` row |
| `components/AppBar` (navy, `action` slot), `Screen`, `lib/api.ts`, `lib/messages.ts` (error → message), `lib/dates.ts`, `lib/foregroundRefetch.ts` | Done | Mission/unit headers, error mapping, "Today 22:45" dates, refetch on foreground |
| `services/` | `secure-store` only | New `services/location.ts` (foreground) |
| Packages | No `expo-location`, `expo-image-picker`, `expo-audio`, MapLibre, Echo | See §9 |
| i18n | `errors.*` already has `invalid_state_transition`, `assignment_not_active`, `rate_limited`, `validation_failed`, `not_found`; `reports.status.*`; `mobile.reports.severity*` | Reused; new `mobile.missions.*`, `mobile.unit.*` |
| Emulator | S6 P3 not verified on the emulator; the field app needs an EAS dev build (CLAUDE.md) | P8 |

### 3.3 S6 is suspended at P3 (unchanged by this plan)

- **Done and committed:** P1 citizen notification centre (`2f17135`, `eb04f8d`, `d5243f8`), P2 citizen bell + foreground refetch (`71ab31a`, `e937432`), P3 field notification centre (`ed90455`, `cf5ea00`). All Prism-verified; P3 **not** verified on the emulator.
- **Not done:** P4 realtime foundation (shared factory in `packages/mobile-auth`, citizen `private-user.{id}`), P5 field realtime (`notification.created` on its own `private-user.{id}`), P6 closure. Realtime packages are approved in principle only (S6 Q2), not installed.
- **Why suspended:** waiting for Track A on **RT-G1** (channel auth endpoint and how to call it through `api-client`), **RT-G2** (Reverb connection settings for emulator/builds), **RT-G3** (wire event names and envelope) and **N-G7** (field reps may subscribe to their own `private-user.{id}`). No answer is recorded in the repo; all four are treated as **open**. RT-G4 (typed payloads, test trigger), RT-G5 (token expiry on an open socket), N-G1..N-G3, N-G5, N-G6 also stay open.
- **What S7 can use from S6:** the field notifications feature, `foregroundRefetch`, the `AppBar` action slot, date helpers, the bidi text rule, and (later) the realtime factory of S6 P4.
- **Shared dependencies S6 ↔ S7:** (a) S7's realtime phase (P7) needs S6 P4's factory and the same RT-G1..G3 answers; (b) N-G4 (field notification target, cancellation icon) was parked for S7 and is handled in P6; (c) N-G7 is **not** needed for S7's own channel `private-field-unit.{id}`, only for S6 P5.

## 4. Feature and contract matrix

| # | Feature | App | Screen (design) | Contract | Prism | Realtime | Class | Gap / decision |
|---|---|---|---|---|---|---|---|---|
| F1 | Tab bar Missions, Unit, Notifications, Account | field | 02, 09, 10 | — | n/a | no | Prism-Ready | Q1 |
| F2 | Missions list, Active tab (count, cards, severity order) | field | 02 | `listFieldAssignments` (`active=true`, `page`, `per_page`), `FieldAssignmentSummary`, `PageMeta.total` | yes (generated body, no example) | live list needs `assignment.created/reassigned` | Prism-Ready with Limitations | S7-G3 (order), Q8 |
| F3 | Missions list, History tab | field | 08 | `listFieldAssignments` (`active=false`?) | yes | — | Needs Confirmation | S7-G3, S7-G4, S7-G5, Q6, Q7 |
| F4 | Header: unit type + name | field | 02 | `getCurrentUser` → `field_unit: UnitRef` | yes | — | Prism-Ready | — |
| F5 | Header / Unit card availability chip, current location | field | 02, 09 | none for the field audience | — | — | **Track A Dependent** | S7-G1, Q9 |
| F6 | Mission detail (summary, reporter, stepper, location, attachments) | field | 03, 04, 05, 07 | `getFieldAssignment`, `FieldAssignment`, `FieldReporter`, `AttachmentOut` | partial: the 200 example is incomplete | `report.status_changed`, `assignment.status_changed` | Prism-Ready with Limitations | S7-G2, S7-G8, Q3, Q4 |
| F7 | Mission transitions en route / on site / completed | field | 03, 04, 05 | `markEnRoute`, `markOnSite`, `markMissionCompleted` → `MissionUpdateResult`; 404, 409 | yes (200 example; 409 via `Prefer: code=409`) | other reps' changes: `assignment.status_changed` | Prism-Ready with Limitations (Prism keeps no state) | Q5 |
| F8 | Cancelled mission handling (D-01, D-03) | field | 08 (+ no design for the 409 state) | 409 `assignment_not_active`, `cancelled_at`, `mission_status=cancelled` | 409 via `Prefer` only | `assignment.reassigned` (old unit) | Prism-Ready with Limitations; early close **Needs Confirmation** | S7-G5, S7-G6 |
| F9 | Field action form (text + one optional attachment) | field | 06 | `submitFieldAction` (multipart, `action_taken` minLength 1, `attachment` binary), 201 `FieldAction`; 409, 422, 429 | yes (request validated by `--errors`) | — | Prism-Ready with Limitations | S7-G7, Q11, package `expo-image-picker` |
| F10 | Field action list on a mission | field | 07 | `listFieldActions` → `FieldAction[]` (`submitted_by: StaffRef`, `attachment_download_url`) | yes | — | Prism-Ready | — |
| F11 | Set unit availability | field | 09 | `updateMyFieldUnit` `{availability}` → `FieldUnit` | yes | ops receive `field_unit.updated` (not the field app) | Prism-Ready (write); initial state Track A Dependent | S7-G1, D-21 |
| F12 | Unit location: "Update location now", every 30–60 s on duty, after each transition | field | 09 | `updateMyFieldUnit` `{location}`; 10/min server limit (no 429 in the contract) | yes | — | Prism-Ready with Limitations (device GPS only on emulator/device) | Q10, package `expo-location`; "on duty" needs S7-G1 |
| F13 | Open a mission from an `assignment` notification; cancellation icon | field | 10 | `Notification.report_id` only, no `assignment_id` | yes | — | **Needs Confirmation** (N-G4) | N-G4, Q12 |
| F14 | Live missions (new/cancelled/status by other reps) | field | 02–08 | `private-field-unit.{id}`: §3.2–3.5 | **no** (Prism cannot emit events) | **yes** | **Realtime Dependent**, Blocked by Track A | RT-G1, RT-G2, RT-G3, RT-G4, RT-G5; S6 P4 |
| F15 | Status regression (en route / on site / completed) | citizen | 01, 04, 05, 08 | `getMyReport`, `listMyReports` | yes | S6 P4 | Prism-Ready (regression only) | — |

## 5. Implementation phases

Order: **P0 → P1 → P2 → P3 → P4 → P5a → P8a** can run now on Prism. **P5b** waits for S7-G1, **P6** for N-G4 (or Q12), **P7** for RT-G1..G3 and S6 P4. **P8b** closes the slice after P5b–P7.

Every phase: tests first (red → green) tagged with FR/NFR IDs; field Jest + Prism smoke; citizen Jest (regression); `tsc`; ESLint + Prettier; `pnpm traceability`; a `docs/progress-mobile.md` entry. "Gates" below means exactly this list.

### A. Can be built and tested now (contract + Prism)

#### P0 — Design pages and plan (this session)

- Goal: export S7 design pages, update `INDEX.md`, write this plan. Done when the owner approves the plan and answers §10.3.
- Files: `apps/mobile-field/design/02..09.{ar,en}.png`, `apps/mobile-field/design/INDEX.md`, `apps/mobile-citizen/design/INDEX.md` (one note), `docs/plans/S7-mobile.md`.
- Exit: approval of the plan, the Q answers and the package list (§9). Proposed commit: `docs(mobile): S7 design pages and plan [FR-031,FR-032,FR-033,FR-021]`.

#### P1 — Tabs and missions list (FR-031)

- App: `mobile-field`. Designs: 02, 08 (layout only), 10 (tab bar).
- Work:
  - Tab bar (Q1): Missions (Lucide `FileText`/document), Unit (`Crosshair`), Notifications, Account. Remove the Home placeholder (`HomePlaceholder.tsx`, `app/(tabs)/index.tsx` becomes Missions or is replaced by `missions.tsx`; decided in P1 with the route test).
  - `features/missions/api/missions.api.ts`: `listFieldAssignments({active, page, per_page})` through `@istigaba/api-client` only.
  - `hooks/useMissions.ts`: infinite query `['missions','list',{active:true}]`, 20 per page; refetch on tab focus, app foreground (`foregroundRefetch`) and pull-to-refresh. No polling.
  - Header: unit type (small) + unit name from `/me` (`field_unit`); the availability chip is **not** shown until S7-G1 (Q9).
  - Active/History segmented control; Active count from `meta.total` of the active query.
  - `MissionCard`: type name, `category · #SHORTID` (first 8 characters of `report_id`, upper case, as the citizen app), severity chip with label ("Severity: High"; `null` → "Severity: not set", no colour-only), location text (bidi rule from S6), mission status chip (icon/dot + label), "Assigned today 22:45" from `assigned_at`.
  - Client order (Q8, S7-G3): severity critical → high → medium → low → null, then `assigned_at` oldest first, within the loaded pages; the info note says "ordered by severity" only if Q8 is accepted.
  - History tab (Q6): wired only after S7-G3 is answered; until then the tab is shown disabled with a short notice (Recommended in Q6). It never reuses the Active list or its empty state.
  - States (No Design): first load, empty (Active/History), load error with retry, next page.
- Prism: generated list (no example), `meta.total` present; 401/403 via `Prefer`.
- Not verifiable without realtime: a new mission appears only after focus/foreground/pull.
- Tests: `test/missions.list.test.tsx` (FR-031, NFR-022): tab order, list render ar/en, severity order, labels next to colours, empty/error/retry, focus/foreground refetch, H1 (cards never render reporter fields even when the payload carries identity-like extras, NFR-013); `test/missions.prism.test.ts` (FR-031).
- i18n: `mobile.tabs.missions`, `mobile.tabs.unit`, `mobile.missions.{active,activeCount,history,assignedAt,orderNote,empty*,status.*,severity*}` (append only, ar + en).
- Acceptance: the four tabs match design 02's tab bar in ar/en; Active list matches 02 except the chip (S7-G1); no hard-coded strings/colours; gates green.
- DoD: gates; RTL/LTR + Light/Dark checked in Jest; progress entry. Next phase when P1 is committed.

#### P2 — Mission detail, read only (FR-031, H1)

- App: `mobile-field`. Designs: 03, 04, 05, 07.
- Work:
  - Route `app/missions/[assignmentId].tsx` (stack above tabs, inside `AuthGate`).
  - `getFieldAssignment`, query `['missions','detail',id]`; 404 → back to the list with `errors.not_found`.
  - Header title by status ("New mission" for `assigned`, "Active mission" for `en_route`/`on_site`, "Completed mission" for `mission_completed`, "Cancelled mission" for `cancelled` – No Design) + status chip.
  - Summary card: type, severity chip, `category · #SHORTID`, description (bidi rule), "Reporter": anonymous → the eye-off chip with the localized "Anonymous Reporter" label (Q13: the contract's `display_name` is a fixed English const, so the app shows its own localized label and no other reporter field); identified → person icon + `display_name` only (D-19).
  - Stepper Assigned / En route / On site / Completed with `assigned_at`, `en_route_at`, `on_site_at`, `completed_at` ("—" when null); a cancelled mission shows the reached steps and a cancelled notice (No Design).
  - Location card: location text, coordinates (Latin digits), "Directions" (Q4: system maps via `expo-linking`, `geo:` URI on Android, `maps:` on iOS) when `location` is present. **No map** until an EAS dev build with MapLibre (same rule as the citizen app); a static placeholder card is **No Design**.
  - Attachments (Q3): image tiles open an in-app viewer (React Native `Image` with the signed `download_url`); video/audio open through the system (`Linking.openURL`). No duration label (S7-G8). "No attachments with this report" when empty.
  - Field actions block for `on_site`/`mission_completed` (read side of P4, `listFieldActions`) can land here or in P4.
- Prism: **limitation S7-G2** – the `getFieldAssignment` 200 example lacks required fields (`report_id`, `assigned_at`, `report`, `attachments`), so Prism returns an invalid body. Jest uses full fixtures built from the schema; the Prism smoke checks only status code and auth until Track A fixes the example.
- Tests: `test/missions.detail.test.tsx` (FR-031, NFR-013, NFR-022): each status view, stepper times, anonymous vs identified reporter, **privacy**: a payload with `reporter_id`, `phone`, `email`, `name` extras renders and announces none of them, and nothing of the payload is written outside the TanStack cache (H1); attachments open paths (Linking mocked); 404 path.
- Acceptance: matches 03/04/05/07 in ar/en except the map, the voice duration and items listed in §7.3.
- DoD: gates. Next phase when committed.

#### P3 — Mission status transitions (FR-032, D-01, D-03)

- App: `mobile-field`. Designs: 03 ("Start moving · En route"), 04 ("We are on site"), 05 ("Mission completed").
- Work:
  - `api/missions.api.ts`: `markEnRoute`, `markOnSite`, `markMissionCompleted` (POST, no body).
  - `hooks/useMissionTransition.ts`: one mutation per call; button disabled while pending (no double send); on 200 write `MissionUpdateResult.assignment` into the detail cache and invalidate `['missions']`; after success trigger one location send (P5a, when available).
  - Confirmation (Q5): **Proposed** none for en route / on site (as the design); a confirm sheet for "Mission completed" because it is terminal (No Design).
  - Errors: 409 `invalid_state_transition` or `assignment_not_active` → refetch the detail and list, show the localized message (`errors.assignment_not_active` for a cancelled mission, D-01/D-03); 404 → back to the list; 403 → message; network failure → message, **never retried or queued silently**; 401 handled by `api-client`.
  - Footnote "The reporter and the operations room are notified automatically on every update" (FR-038, server side).
- Prism: 200 example per call; 409/404 via `Prefer: code=…`. **Limitation:** Prism keeps no state, so a chain assigned → en route → on site cannot be observed end to end; the chain is tested in Jest with a stateful fake of the three calls.
- Not verifiable without realtime: another representative of the same unit changing the status (seen only on refetch).
- Tests: `test/missions.transitions.test.tsx` (FR-032, FR-038 as the footnote only, NFR-022): correct button per status, no button for `mission_completed`/`cancelled`, pending lock, success updates the stepper, 409 both codes → refetch + message, 404, network error not retried; `test/missions.prism.test.ts` extended (FR-032).
- Acceptance: no generic status call exists in the app; only the three operations; each 409 path shows a localized message and the refreshed state.
- DoD: gates. Next phase when committed.

#### P4 — Field action report (FR-033, D-04, D-23)

- App: `mobile-field`. Designs: 06, 05 ("Add field action report"), 07 ("Add another action report", report card).
- **Needs package approval:** `expo-image-picker` (§9) before the attachment part. The text-only form can be built first if the owner wants to split.
- Work:
  - Route `app/missions/[assignmentId]/action.tsx`; entry only when `mission_status` is `on_site` or `mission_completed` (D-04); the server still decides (409).
  - Form (RHF + Zod `fieldAction.schema.ts`): `action_taken` required, trimmed, min 1 (max length per S7-G7; Proposed 2000 client cap only if Track A agrees, otherwise none); one optional attachment.
  - Attachment (Q11, until S7-G7): image only from the library (`jpeg/png/webp`, ≤ 10 MB as D-24's image rule), `exif: false`, no camera permission, file name + size + delete as design 06; validation errors localized.
  - Submit: multipart via `@istigaba/api-client` (upload progress), button locked while sending; 201 → invalidate `['missions','actions',id]` and go back; 409 (cancelled) → message + refetch; 422 → field errors; 429 → `rate_limited` with `Retry-After`; network → message, no auto retry.
  - List: `listFieldActions` on the detail (design 07 card: text, `submitted_by.full_name` (staff, StaffRef – allowed), "1 attachment" opening `attachment_download_url`, time); "The unit's part is done…" callout for `mission_completed`; "Back to missions".
- Prism: request validated by `--errors` (multipart shape); 201 example; 409/422/429 via `Prefer`.
- Tests: `test/missions.actions.test.tsx` (FR-033, NFR-022): form validation, picker limits (picker mocked), submit success and each error, list render; `test/missions.actions.prism.test.ts` (FR-033).
- Acceptance: matches 06/07; the attachment never carries EXIF from the client side; no report data is persisted outside memory.
- DoD: gates; `VERSIONS.md` row for the field picker (Track B row, as in S3). Next phase when committed.

#### P5a — Unit screen and location sending (FR-021, D-21, D-32) — buildable now, partial

- App: `mobile-field`. Design: 09.
- **Needs package approval:** `expo-location` (§9).
- Work:
  - Route `app/(tabs)/unit.tsx`; `features/unit`.
  - Unit card: icon by `unit_type` (Proposed: one generic icon until a type → icon list exists), name and type from `/me`.
  - Availability radio cards Available / Busy / Offline (labels + descriptions + dot; never colour only). `PATCH /field/unit {availability}`; the 200 `FieldUnit` is kept in the TanStack cache `['unit','self']` as the last known state. **Before S7-G1 the first render has no selected value** (Q9) and the chip is hidden; no guess from missions (D-21: no automatic availability).
  - Location (Q10): `services/location.ts` (foreground permission only, `expo-location`); "Update location now" → one fix → `PATCH /field/unit {location}`; then show "Unit location · updated HH:MM" + coordinates from the response. Periodic send every 60 s **only while the app is in the foreground and the last known availability ≠ offline**; plus one send after each successful transition (P3). Stop on background, on sign-out, on `offline`. Permission denied → in-app message with a retry button; no blocking of missions. 429 (server limit 10/min, not in the contract) is treated as a silent skip of that tick.
  - Info note "The unit's availability and location appear on the operations room map…".
- Prism: PATCH returns the `FieldUnit` example; the request is validated (`minProperties: 1`, `additionalProperties: false`).
- **Not verifiable now:** real GPS fixes (emulator/device only), the operations map (web-ops), and the initial state (S7-G1).
- Tests: `test/unit.test.tsx` (FR-021, NFR-022): availability change and rollback on error, no preselection before a known state, location permission granted/denied (mocked), interval starts/stops with foreground and availability, send after transition, no coordinates in logs; `test/unit.prism.test.ts` (FR-021).
- Acceptance: no background location, no OS push, no `console.log` of coordinates; tokens/coordinates never in AsyncStorage.
- DoD: gates; `VERSIONS.md` row. Next: P8a, or P5b when S7-G1 is answered.

### B. Waiting for Track A or realtime

#### P5b — Unit current state (FR-021) — **Blocked by Track A (S7-G1)**

- Work after Track A answers: read the unit's current availability, location and `location_updated_at` from the agreed source (new field read, or `CurrentUser.field_unit` extended); preselect the radio, show the header chip on 02/09; "on duty" uses the read value.
- Before the answer: nothing (no guessed state).
- Tests: `test/unit.test.tsx` extended (FR-021); Prism smoke on the new operation after `packages/api-types` is regenerated by Track A.
- Exit: header chip and Unit screen match 02/09.

#### P6 — Notification → mission, cancellation icon (FR-011, FR-031) — **Needs Confirmation (N-G4)**

- Work: tapping an `assignment` notification opens the matching mission. Track A option (N-G4): `assignment_id` in `Notification`. Fallback (Q12): look up `report_id` in the active list, then history; open the newest matching assignment, else keep the S6 `notOpenable` notice. Cancellation icon stays the document icon unless Track A adds a distinguishing field.
- Prism: list example has one `status_update` row; tests use fixtures.
- Tests: `test/notifications.test.tsx` extended (FR-011, FR-031).
- Exit: no tap ever opens a mission of another unit (server 404 handled).

#### P7 — Field realtime on `private-field-unit.{id}` (FR-031, FR-032, NFR-002) — **Realtime Dependent, Blocked by Track A**

- Depends on: S6 P4 (shared factory in `packages/mobile-auth`, packages installed after RT-G1..G3), RT-G1, RT-G2, RT-G3, RT-G4 (test path), RT-G5 (token expiry). Not on N-G7.
- Work: subscribe to `private-field-unit.{me.field_unit.id}` only (CLAUDE.md); events `assignment.created`, `assignment.reassigned` (old unit cancellation), `assignment.status_changed`, `report.status_changed` → **only invalidate queries** (`['missions']`, the open detail), de-duplicate by `event_id`, never store payloads; an open detail that becomes cancelled shows the cancelled notice; unsubscribe on sign-out/role change; no chat channel.
- **Preparation allowed before Track A answers:** none in code. (The S6 approval forbids installing the packages before P4; this plan does not add a fake realtime layer. Refetch on focus/foreground/pull from P1–P4 is the documented non-realtime behaviour, not a substitute.)
- Tests (after Track A): `test/missions.realtime.test.tsx` (FR-031, FR-032, NFR-002, NFR-013) with a mocked Echo; device run against a local Reverb with a Track A trigger.
- Exit: new/cancelled missions appear without user action on a device.

### C. Closure

#### P8a — Prism closure pass (can run after P5a)

- Field Jest + Prism, citizen Jest (regression §8.6), gates, `pnpm lint`, traceability.
- EAS dev build of `mobile-field` (needed: CLAUDE.md says no Expo Go for the field app) → emulator pass ar/en × Light/Dark × reduced motion against 02–09, including S6 P3's page 10 that is still unverified. If the build is not available, record "not verified" (no claim).
- Progress entry: S7 status "**open at P5b/P6/P7**" (like S6), never "complete".

#### P8b — Final closure (after P5b, P6, P7)

- Real-API run once Track A marks `/field/*` **Backend + Tested** in CONTRACT_NOTES (S7-G9); realtime device run; visual re-check; progress entry "S7 mobile complete".

### Transition rules

| From | To | Condition |
|---|---|---|
| P0 | P1 | Plan approved; Q1, Q8 answered |
| P1 | P2 | P1 committed, gates green |
| P2 | P3 | P2 committed; Q3, Q4 answered |
| P3 | P4 | P3 committed; Q5 answered; `expo-image-picker` approved (or text-only split agreed) |
| P4 | P5a | P4 committed; `expo-location` approved; Q10 answered |
| P5a | P8a | P5a committed |
| any | P5b | S7-G1 answered and `packages/api-types` regenerated by Track A |
| any after P2 | P6 | N-G4 answered, or Q12 fallback approved |
| S6 P4 done | P7 | RT-G1..G3 answered, packages installed in S6 P4 |
| P5b + P6 + P7 | P8b | all done; S7-G9 backend available |

## 6. Track A dependencies and open questions

### 6.1 Existing S6 gaps (open; not repeated as new requests)

| ID | Affects in S7 | App | Impact | Phase | Possible before the answer |
|---|---|---|---|---|---|
| RT-G1 | F14 live missions | field | No channel auth → no realtime | P7 | P1–P5a with refetch on focus/foreground/pull |
| RT-G2 | F14 | field | No Reverb connection settings | P7 | same |
| RT-G3 | F14 | field | Event names/envelope unknown | P7 | same |
| RT-G4 | F14 tests | field | No typed payloads or test trigger | P7 | — |
| RT-G5 | F14 | field | Re-authorise timing unknown | P7 | — |
| N-G4 | F13 notification target, cancellation icon | field | Tap cannot open a mission by id | P6 | Q12 fallback |
| N-G5 | All real-API runs (notifications) | both | No backend | P8b | Prism only |
| N-G7 | **Not S7.** Field `notification.created` on `private-user.{id}` (S6 P5) | field | none for `private-field-unit.{id}` | — (S6 P5) | — |
| N-G1, N-G2, N-G3, N-G6 | Not S7 (notification text, badge, mark-read semantics, area alerts S10) | — | — | — | — |

### 6.2 New S7 gaps (to send to Track A after the owner approves)

| ID | Feature | App | Contract / behaviour needed | Impact if missing | Phase | Before the answer |
|---|---|---|---|---|---|---|
| S7-G1 | Own unit state (F5, F11, F12) | field | A field-audience read of the caller's unit: `availability`, `location`, `location_updated_at` (e.g. `GET /field/unit` → `FieldUnit`, or `CurrentUser.field_unit` as `FieldUnit`). Today only the PATCH response carries it; `listFieldUnits` is Dispatcher/Admin | No header chip (02), no preselected availability (09), "on duty" unknown after a restart | P5b | P5a with no preselection |
| S7-G2 | Mission detail on Prism (F6) | field | Fix the `getFieldAssignment` 200 example: it misses required `report_id`, `assigned_at`, `report`, `attachments` | Prism returns a body that breaks the schema; smoke limited to status/auth | P2 | Jest fixtures |
| S7-G3 | History and order (F2, F3) | field | Define `active=false` (cancelled + mission_completed?), the default order of `listFieldAssignments`, and whether "ordered by severity" (design 02) is server-side | History filter unclear; severity order only within loaded pages | P1 | Active tab; client order (Q8) |
| S7-G4 | History row time (F3) | field | `completed_at` / `cancelled_at` in `FieldAssignmentSummary` (design 08 shows them); only `FieldAssignment` has them | History rows show `assigned_at` only, or one detail call per row (rejected) | P1 | `assigned_at` with its own label |
| S7-G5 | Cancellation cause (F8) | field | Can the field projection tell reassignment (D-01) from early close (D-03)? Design 08 text names reassignment only | Text may be wrong for D-03 | P1/P2 | Neutral text (Q7) |
| S7-G6 | Unit informed on early close (F8) | field | STATE_TRANSITIONS row 7 notifies the reporter only; REALTIME §3.4 covers the old unit only on reassignment. Does the unit get an `assignment` notification and/or an event when D-03 cancels its assignment? | The unit may keep driving until a 409 or a refetch | P3, P7 | 409 + refetch handling |
| S7-G7 | Field action limits (F9) | field | Allowed MIME types and size of `SubmitFieldActionRequest.attachment` (D-24 lists report attachments only); `action_taken` max length; the `submitFieldAction` rate-limit value (`x-rate-limited: true`, no row in the table) | Client validation cannot match the server | P4 | Images only ≤ 10 MB (Q11) |
| S7-G8 | Voice attachment duration (F6) | field | `AttachmentOut` has no duration; design 04 shows "0:18" | Duration not shown | P2 | No duration (difference from design) |
| S7-G9 | Backend | field | `/field/*` routes, transitions, actions, unit PATCH; Contract Notes entry with demo assignment data | Real-API runs wait | P8b | Prism only |

## 7. Design inventory

### 7.1 Exported in P0 (`apps/mobile-field/design/`, from the field PDF, ar p2–9 / en p13–20)

| File | Screen | Feature | Languages | Direction | States shown | Theme | Status |
|---|---|---|---|---|---|---|---|
| `02-missions` | Missions, Active | F1, F2, F4, F5 | ar, en | RTL / LTR | 2 active cards (en route, assigned) | Light | Approved (owner mockup) |
| `03-mission-assigned` | New mission | F6, F7 | ar, en | RTL / LTR | assigned, anonymous reporter, no attachments | Light | Approved |
| `04-mission-en-route` | Active mission | F6, F7 | ar, en | RTL / LTR | en route, identified reporter, photo + voice | Light | Approved |
| `05-mission-on-site` | Active mission | F6, F7, F9 entry | ar, en | RTL / LTR | on site | Light | Approved |
| `06-field-action-report` | Field action report | F9 | ar, en | RTL / LTR | filled form with one image | Light | Approved |
| `07-mission-completed` | Completed mission | F6, F10 | ar, en | RTL / LTR | completed, one action report | Light | Approved |
| `08-mission-history` | Missions, History | F3, F8 | ar, en | RTL / LTR | completed ×3, cancelled ×1 | Light | Approved; data **Needs Confirmation** (S7-G3..G5) |
| `09-unit` | Unit | F5, F11, F12 | ar, en | RTL / LTR | busy, location updated | Light | Approved; initial state **Track A Dependent** (S7-G1) |

Dark mode: tokens only (`DESIGN_TOKENS.md`), no pages.

### 7.2 Reused

- Field `10-notifications` (S6): tab bar layout for S7; P6 tap target.
- Citizen 01, 04, 05, 08: statuses set by the field (regression only, no change).

### 7.3 No design, needs review

- Missions: first load, empty Active, empty History, load error, next page; History while S7-G3 is open.
- Mission detail: "Cancelled mission" view and the 409 "no longer active" state; map placeholder without MapLibre; image viewer; 404.
- Transitions: pending state, error callout, the completion confirm sheet (if Q5 accepted).
- Field action: upload progress, validation errors, picker-limit errors, 429.
- Unit: no preselected availability (before S7-G1), location permission denied, location fix failure, PATCH error rollback.

### 7.4 Differences already known

- Header availability chip hidden until S7-G1 (02).
- No map tile/preview until an EAS dev build with MapLibre (03–05, 09).
- No voice duration (04, S7-G8).
- Cancelled note text neutral (08, Q7).
- History times (08, S7-G4).

## 8. Testing strategy

1. **Jest + RNTL** (field): one suite per phase (§5), named with FR/NFR IDs; fixtures built from the schemas in `packages/api-types`; mocks for `expo-location`, `expo-image-picker`, `expo-linking`, `AppState`.
2. **TypeScript:** `pnpm --filter mobile-field typecheck` (and citizen, `@istigaba/i18n`, `@istigaba/ui` when touched). Types only from `@istigaba/api-types`.
3. **ESLint + Prettier:** `pnpm exec eslint` / `prettier --check` on touched paths, then `pnpm lint`. Boundaries: features through `index.ts` only.
4. **Traceability:** `pnpm traceability` must list FR-021, FR-031, FR-032, FR-033 (and NFR-013, NFR-022) for the new field tests. FR-026/FR-039 have no mobile test (backend/web-ops).
5. **Prism:** `pnpm mock:api` (4010) + `PRISM_URL=http://127.0.0.1:4010 npx jest` smoke files per operation (status codes, request validation with `--errors`, `Prefer: code=409|404|422|429`). Limits: no state, `getFieldAssignment` example incomplete (S7-G2), no events.
6. **Privacy (H1, NFR-013):** cards, detail, actions, notifications render only allowed fields; extra identity-like fields in payloads are never rendered or announced; nothing of report data in AsyncStorage/Zustand; no coordinates in logs.
7. **Realtime (not possible before Track A):** subscription, de-duplication, invalidation, cancellation of an open mission, sign-out unsubscribe; device run with local Reverb (RT-G4).
8. **Regression:** field auth/profile/notifications suites; citizen full Jest (+ Prism), including the status renderings of `en_route`, `on_site`, `mission_completed` in tracking, My reports and the home card; `@istigaba/i18n` parity test after new keys; `@istigaba/mobile-auth` tests.
9. **Emulator (P8a):** EAS dev build; ar/en × Light/Dark × reduced motion; compare with 02–09 and list differences.

## 9. Package recommendations (none installed; approval needed)

| Package | Why | What it does | Existing alternative | Expected compatibility | Type |
|---|---|---|---|---|---|
| `expo-location` ~57.0.24 | F12: foreground unit location (CLAUDE.md "services/location") | One-shot and periodic foreground fixes, permission prompt | None in the field app; the citizen app has it (approved S3 decision 2) | SDK 57 `bundledNativeModules.json` version, same as citizen in `VERSIONS.md`; foreground only, no background/foreground-service plugin options (D-32) | dependency (`mobile-field`) |
| `expo-image-picker` ~57.0.22 | F9: one optional image on the field action report | Library pick, `exif: false`, no camera permission | None in the field app; the citizen app has it (approved) | Same version as citizen in `VERSIONS.md` | dependency (`mobile-field`) |

Not recommended now:
- `expo-audio`: audio attachments open through the system (Q3); add only if the owner wants in-app playback.
- `@maplibre/maplibre-react-native` 11.5.1: recorded in `VERSIONS.md`; deferred as in the citizen app until the EAS dev-build/map decision; "Directions" uses `expo-linking` (installed).
- `laravel-echo` / `pusher-js`: approved in principle in S6 (Q2), installed only at S6 P4 after RT-G1..G3.
- No new devDependency is needed.

## 10. Risks and open questions

### 10.1 Risks

- **Contract-only backend:** all field operations are Prism only (S7-G9); behaviour such as the strict chain, ownership 404 and D-03 cancellation is checked against fakes until Track A ships.
- **Prism realism:** no state, incomplete detail example (S7-G2), generated list values (ids/strings) make screenshots unlike the mockups.
- **Location:** emulator GPS is simulated; battery and permission UX only on a device; the 10/min limit is server-side only.
- **EAS dev build** needed for the field app emulator pass (and MapLibre later): build quota/time.
- **Stale missions without realtime:** a cancelled or new mission is seen only on focus/foreground/pull until P7; transitions on a cancelled mission rely on 409.
- **Cross-app:** citizen status rendering depends on the same `reports.status.*` keys; any rename by Track A affects both apps.

### 10.2 What can block S7 closure

S7-G1 (P5b), N-G4 (P6, unless Q12), RT-G1..G3 + S6 P4 (P7), S7-G9 (real-API run), EAS dev build (emulator verification).

### 10.3 Owner decisions (approved 2026-12-07: every recommended answer below is accepted)

| # | Question | Decision (recommended answer, approved) |
|---|---|---|
| Q1 | Tab bar | Missions, Unit, Notifications, Account (design 02/09/10); remove the Home placeholder |
| Q2 | Packages | Approve `expo-location` ~57.0.24 and `expo-image-picker` ~57.0.22 for `mobile-field` (installed at the start of P4/P5a, not now) |
| Q3 | Report attachments in the detail | Images in an in-app viewer; video/audio through the system; no duration label |
| Q4 | "Directions" | Open the system maps app with the incident coordinates (`geo:` / `maps:` via `expo-linking`); no map preview until MapLibre |
| Q5 | Confirmation before transitions | None for en route / on site (as designed); a confirm sheet for "Mission completed" only (No Design) |
| Q6 | History tab before S7-G3 | Show the tab disabled with a short notice until Track A defines `active=false`; no merged double query |
| Q7 | Cancelled mission text | Neutral: "The operations room cancelled this mission for your unit. No action needed." (covers D-01 and D-03) |
| Q8 | Active list order | Client order by severity then `assigned_at`, within loaded pages; keep the design's note |
| Q9 | Unit state before S7-G1 | No preselected availability and no header chip; never guess from missions (D-21) |
| Q10 | Location cadence | 60 s while foreground and last known availability ≠ offline, plus after each successful transition and on "Update location now"; denied permission → in-app message, missions still usable |
| Q11 | Field action attachment before S7-G7 | Images only (jpeg/png/webp, ≤ 10 MB), library only, `exif: false` |
| Q12 | Notification tap before N-G4 | Look up `report_id` in the unit's assignments (active, then history) and open the newest match; otherwise the S6 notice |
| Q13 | Anonymous reporter label | Show the localized "Anonymous Reporter" label (the contract const is English text), never any other reporter field |

## 11. Out of scope

- web-ops dispatch, assign/reassign/close UI, field-unit map (Track A).
- Backend, contract, `api-types`, `api-client`, `config`, CI (Track A). Contract fixes in §6.2 are requests only.
- Citizen app features (none in S7); chat (S9, never in the field app); AI drafts (S8); area/geographic alerts (S10, N-G6); statistics/export (S11).
- S6 P4–P6 (realtime foundation, field `private-user.{id}` notifications, S6 closure): stay in S6, suspended at P3; this plan does not change their state or close any RT/N gap.
- Background location, OS push (D-32), offline queueing of transitions or reports.
- MapLibre maps and the EAS map build decision (deferred, as in the citizen app).

## 12. S7 close-out: TB-S7-2 and TB-S7-3 (approved by the owner on 2026-12-15, with C3)

Source: `docs/api/CONTRACT_NOTES_TRACK_B.md`, "S7 close-out — Requests to Track B (2026-12-11)". TB-S7-1 is done (commits `6fd9cf3..9c4f2ea`, device check 2026-12-14). Track A has nothing pending: `getMyFieldUnit`, `listFieldAssignments?active=false`, `completed_at`/`cancelled_at` are in `openapi.yaml`, `packages/api-types` and the API. No Track A file, package or dependency changes. Baseline at `0b1cd10`: `tsc` clean, Jest 258 passed / 42 skipped.

Order: C1 (TB-S7-2), then C2 (TB-S7-3), each tests first (red → green), each its own commit when the owner says. C3 is optional.

### 12.1 C1 — Unit read with `GET /field/unit` (TB-S7-2, P5b; FR-021, D-21)

- `features/unit/api/unit.api.ts`: add `get()` → `GET /field/unit` (`getMyFieldUnit`, 200 `FieldUnit`, 403 `forbidden` for a rep without a unit). Replace the stale "no field read" header comment.
- `features/unit/hooks/useUnit.ts`:
  - `useUnit()`: `useQuery` on the existing key `unitKeys.self` = `['unit','self']` with `queryFn: unitApi.get`. No retry on 403 (final); other failures retry once (app default). Default `staleTime`, so the app's focus manager refetches it on foreground. It stays in memory only and is still removed on sign-out (`useUnitLocationUpdates` cleanup).
  - The PATCH 200 keeps writing into the same key (ticket order unchanged). New: before writing, `cancelQueries(['unit','self'])`, so a read that was in flight when the PATCH answered can never overwrite the newer answer.
  - `useUnitState()` becomes the data of `useUnit()` (the `skipToken` cache-only query goes away).
  - Refetch when the Unit tab or the Missions tab gets focus again (same `useFocusEffect` pattern as the missions list), plus foreground and pull-to-refresh on the Unit screen. No realtime event carries unit state, so the read is the only source.
- Unit screen (design 09):
  - The availability radio is preselected from the read. The "not shown yet" notice (`mobile:unit.availabilityUnknown`) is no longer rendered.
  - While the first read is pending: the radio cards are shown locked with nothing checked and a loading line (no design). Read failure (network/5xx): error message + Retry, nothing checked (never guessed).
  - 403 `forbidden`: a "not linked to a unit" notice replaces the picker and the location card; no chip, no location sending (no design).
  - Unit card gets the availability chip (design 09).
  - Location card from the read on first render: "Unit location · updated HH:mm" + coordinates; with no fix (`location` / `location_updated_at` null) it says "never" (new key).
- Availability chip: new `UnitAvailabilityChip` in `features/unit` (dot + localized label on the `avail-{level}-bg/-fg` tokens, accessible label "Unit availability: Busy"; never colour alone), exported from `features/unit/index.ts`. Missions header (design 02): the AppBar action becomes chip + `LiveIndicator`. Hidden while the read is pending, failed or 403.
- On duty (`useUnitLocationUpdates`): `availability !== 'offline'` from the read (or the PATCH answer written to the same key). Unknown (pending, error, 403) = not on duty, so no sending; D-21 stays (availability never changes automatically).
- Optional map preview (design 09): **not in this step.** MapLibre is not installed in `mobile-field` (new dependency + native build); stays a known difference (§7.4).
- Tests, `test/unit.test.tsx` (names carry FR-021): the read preselects the radio and fills the chip on the Unit card and the Missions header; the location card shows the server value on first render and "never" without a fix; a PATCH 200 updates the same cache entry (chip and radio follow); a refetch on tab focus/foreground shows a change made elsewhere; 403 shows the notice, no selection, no chip, no sender; a read error shows Retry and no selection; the sender starts on a read of `busy`/`available` and stays off on `offline`/unknown; a slow read never overwrites a newer PATCH answer. Existing "no preselection before a known state" tests are rewritten for the read. `test/unit.prism.test.ts`: `getMyFieldUnit` smoke.

### 12.2 C2 — History tab with `active=false` (TB-S7-3; FR-031)

- `hooks/useMissions.ts`: `missionsKeys.history = ['missions','list',{active:false}]`; `useHistoryMissions()` = infinite query, `active: false`, `PAGE_SIZE` 20, same `nextPage`. Enabled only once History has been opened (no request on first load of Missions). Never shares a key or a cache with Active.
- `MissionTabs.tsx`: both segments are real radios (`value` / `onChange`), selection announced through `accessibilityState`; the disabled History, its hint and its notice go away. Active keeps its count.
- `MissionsScreen.tsx`: tab state is local screen state (not Zustand, not persisted). The list shows the selected query; each tab has its own loading, empty (History: new keys), error + Retry and "loading more" states; pull-to-refresh and the tab-focus refetch act on the visible list. The "ordered by severity" note stays on Active only. The header comment is updated (no more Q6/Q9 text).
- Drop the client sort (S7-G3: the server orders Active by severity, then oldest; History newest first): remove `sortMissions` from `format.ts`, from `features/missions/index.ts` and its test; the list renders pages in server order. A new test proves the order is kept as received.
- Card (design 08): `MissionCard` takes the time line by status. Active: "Assigned today 22:45" (unchanged). History: `completed_at` or `cancelled_at` as "Today 23:28" / "Yesterday 09:40" / "14 Nov 16:22" in the device time zone (falls back to `assigned_at` if the server sent neither). Status badge "Mission completed" / "Assignment cancelled" (existing labels, dot + text). A cancelled card adds the neutral Q7 note (existing `mobile:missions.detail.cancelledNotice`; the design's "reassigned" wording is not used because the cause can be D-01 or D-03). Severity chip, type, category · short id and location stay as on Active. Accessible label includes the end time and status.
- Detail from History: the existing screen already renders completed (design 07) and cancelled (Q7 notice, no step buttons). One fix: "Add another action report" is hidden when `report.status === 'closed'` (TB-S7-3 item 3: only while the report is not closed); "Back to missions" stays.
- `findMission.ts` (notification → mission): the second lookup uses `active: false` instead of the unfiltered list; comment updated. Behaviour (newest match wins, bounded pages) unchanged.
- Realtime: no code change expected. `['missions']` invalidation is a prefix match and covers `['missions','list',{active:false}]`; a test in `test/missions.realtime.test.tsx` proves it.
- Tests (names carry FR-031): `test/missions.list.test.tsx` — History selectable, calls `active=false` with its own key, never mixes rows with Active, second page on scroll, empty and error states, completed/cancelled times and badges, the cancelled note, server order kept on both tabs; `test/missions.detail.test.tsx` — cancelled mission from History has no step buttons and shows the notice, completed mission with a closed report has no "Add another"; `test/notifications.test.tsx` — lookup uses `active=false`; `test/missions.realtime.test.tsx` — an event refetches the History list; `test/missions.prism.test.ts` — `active=false` smoke.

### 12.3 New i18n keys (append only, `mobile.*`, ar + en; wording open to review)

| Key | en | ar |
|---|---|---|
| `mobile.missions.historyEmptyTitle` | No finished missions | لا توجد مهام منتهية |
| `mobile.missions.historyEmptyBody` | Completed and cancelled missions of your unit will appear here. | ستظهر هنا المهام المكتملة والملغاة لوحدتك. |
| `mobile.missions.endedToday` | Today {{time}} | اليوم {{time}} |
| `mobile.missions.endedYesterday` | Yesterday {{time}} | أمس {{time}} |
| `mobile.unit.chipLabel` | Unit availability: {{level}} | جاهزية الوحدة: {{level}} |
| `mobile.unit.loading` | Loading the unit… | جارٍ تحميل الوحدة… |
| `mobile.unit.loadError` | The unit could not be loaded | تعذّر تحميل بيانات الوحدة |
| `mobile.unit.noUnit` | Your account is not linked to a field unit. Contact the administrator. | حسابك غير مرتبط بوحدة ميدانية. تواصل مع المسؤول. |
| `mobile.unit.locationNever` | Last updated: never | آخر تحديث: لم يُحدَّث بعد |

`mobile.missions.historyUnavailable` and `mobile.unit.availabilityUnknown` become unused. They are left in place (existing keys are never edited or removed by Track B); removing them is a Track A call.

### 12.4 No design, needs review

Unit: loading, read error, 403 notice, "never" line. History: loading, empty, error. Missions header with chip and live indicator side by side (design 02 has only the chip).

### 12.5 Optional C3 — smaller S7 findings (field app only; only if the owner says so)

- Field action submit: a 422 shows the field message (e.g. `attachment`) instead of the generic error.
- Attachment size: "KB" below 1 MB instead of "0.0 MB" (new key `mobile.missions.action.sizeKb`).
- Not here: address line / map preview on detail and completed (MapLibre), and the same 422 fix in `mobile-citizen` (separate session).

### 12.6 Gates and device checks

- Gates per step in `apps/mobile-field`: `npx tsc --noEmit`, ESLint, Prettier, `npx jest`; `packages/i18n` typecheck/tests for the new keys.
- Device (Pixel_8, real API on 8000, Reverb, queue; signed in as a representative of unit 2 «شرطة المزة 2»):
  - C1: set Busy, restart → Busy is selected and the Missions chip says Busy; change availability from another session (second rep of unit 2) → shows after focus or pull; the location card shows the server value on first render. ar/en, light/dark.
  - C2: History lists the unit's finished missions newest first (more than the 3 rows in the contract notes: the owner added more on 2026-12-14); a completed one opens design 07, a cancelled one the neutral notice without step buttons; a realtime event updates History. ar/en, light/dark.
- Then: progress entry in `docs/progress-mobile.md` (append only) and P8b "S7 mobile complete" once both device checks pass.
