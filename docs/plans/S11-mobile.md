# S11 Statistics and export — mobile plan (Track B)

Status: **Approved by the owner on 2026-12-10, with the recommended answers (Q1–Q3 = a, §8). S11 mobile is closed: no implementation.** Q1 (a): no mobile implementation scope. Q2 (a): no audience guard test, so P0-03 is dropped. Q3 (a): closed now; P1-01 becomes the normal `/sync-track-a` step whenever Track A pushes its S11 commits. P0-01, P0-02 and P2-01 are done. No application code, tests, i18n keys or contract files were changed.
Date: 2026-12-10. Apps reviewed: `apps/mobile-citizen`, `apps/mobile-field` (plus `packages/ui`, `packages/mobile-auth`).
Requirements of the slice: **FR-029** (statistics dashboard and heat map), **FR-030** (export to PDF and Excel), with D-14, D-14b, D-19b, D-34, NFR-007, NFR-011.

Labels used: **Confirmed** (stated in the SRS, ERD, contract, an approved decision, a CLAUDE.md rule or the code), **Inferred** (follows from several confirmed sources; the basis is given), **Proposed** (this plan's suggestion), **Open** (needs an owner decision).

Language note: written in English per root `CLAUDE.md` ("technical docs are in English"), like the S3–S10 mobile plans.

---

## 1. Conclusion first

**S11 has no mobile implementation scope. Track B builds no screen, hook, API call, i18n key or test for FR-029 or FR-030.** This is the same outcome as S2 and S4 (`docs/progress-mobile.md` lines 52 and 721), but recorded in a plan file because the owner asked for one.

The work Track B keeps for S11 is limited to:
1. recording the scope decision (this file and a `docs/progress-mobile.md` entry);
2. a sync check after Track A ships its S11 commits, because those commits may touch shared packages (`packages/api-types`, `packages/i18n`, `packages/api-client`) that both mobile apps compile against.

### 1.1 Evidence

| # | Fact | Source | Label |
|---|---|---|---|
| E1 | The slice map gives S11 a backend (statistics, heat-map data, audited privacy-safe export) and a frontend of "charts, heat map, export UI". It names no mobile app, unlike S9 and S10, which name their apps. | `docs/plans/SLICES.md` row S11 | Confirmed |
| E2 | FR-029 "View Statistics" and FR-030 "Export Reports" (an `extend` of View Statistics) belong to the **Dispatcher** actor only. | `docs/srs.md` §3.4 lines 209–213, use-case table lines 287–288 | Confirmed |
| E3 | The SRS interface list puts the "statistics board" in the operations-room **web app**. The citizen app is listed as home, login/register, manual report / SOS / bot, tracking, alerts, chat; the field app as task list, details, status update, report. | `docs/srs.md` §5.1 lines 311–314 | Confirmed |
| E4 | All three S11 operations are `x-required-roles: [Dispatcher]` with `statistics.view` or `report.export`, under the `/operations` audience. | `docs/api/openapi.yaml` lines 3324–3400, 4299–4390; `API_REQUIREMENTS_TRACEABILITY.md` lines 39–40, 192–194 | Confirmed |
| E5 | The seeded role map grants `statistics.view` and `report.export` to Dispatcher only. Citizen has no codes; Field Unit Representative has `assignment.view_own`, `mission.update`, `field_unit.update_own`. | `apps/api/database/seeders/IdentitySeeder.php` lines 53–64 | Confirmed |
| E6 | Each mobile app accepts one role only: citizen app `allowedRole: 'Citizen'`, field app `allowedRole: 'Field Unit Representative'`; any other role is refused at login (`RoleNotAllowedError`). Existing tests: `apps/mobile-citizen/test/auth.test.tsx:118` ("FR-004 citizen app rejects a Dispatcher account"), `apps/mobile-field/test/auth.test.tsx:74`, `apps/mobile-field/test/real-api.ui.test.tsx:57`, `packages/mobile-auth/test/api.integration.test.ts:150`. | `apps/mobile-citizen/src/lib/api.ts:32`, `apps/mobile-field/src/lib/api.ts:26`, `packages/mobile-auth/src/session.ts:82` | Confirmed |
| E7 | The app scopes exclude statistics and export: citizen = `/me` audience, field = `/field/*` operations only. | `apps/mobile-citizen/CLAUDE.md` "Scope", `apps/mobile-field/CLAUDE.md` "Scope" and "Rules" | Confirmed |
| E8 | The only S11 design page is in web-ops: `11-statistics-export` → `features/statistics`, `features/exports`. The citizen and field `design/INDEX.md` files list no statistics or export page. | `docs/design/web-ops/INDEX.md` line 19; `apps/mobile-citizen/design/INDEX.md`; `apps/mobile-field/design/INDEX.md` | Confirmed |
| E9 | No mobile source file calls an `/operations/...` path today. | `grep` over `apps/mobile-citizen/src`, `apps/mobile-field/src`, `packages/mobile-auth/src` (no match) | Confirmed |
| E10 | Combining E2–E7: a Citizen or Field Unit Representative token would get 403 from all three operations, and neither app can hold a Dispatcher session. Any mobile S11 screen would therefore be unreachable by design. | E2–E7 | Inferred |

Design caveat: the citizen PDF has pages not recorded in its INDEX (3, 6, 7, 11, 14, 16 and their English pairs, per `docs/plans/S10-mobile.md` line 214). They were not opened (root `CLAUDE.md` §9). Even if one showed statistics, E2–E7 would still exclude it from the citizen app; a design cannot add a role permission. **Inferred**.

---

## 2. Scope

### 2.1 Track B in scope

| # | Item | App | Label |
|---|---|---|---|
| 1 | Record "no mobile implementation scope" for S11 (this plan, owner approval, progress entry) | none (docs) | Proposed |
| 2 | After Track A's S11 commits land: run `pnpm sync:status` / `/sync-track-a`, confirm no mobile impact, re-run Track B gates if shared packages changed (root `CLAUDE.md` §12 rule 4) | both | Confirmed (§12 rule 4) |

### 2.2 Out of scope (and why)

| Item | Reason |
|---|---|
| Statistics dashboard, indicators, charts | Dispatcher only (E2, E4, E5); web app (E3); Recharts is web-ops only (root `CLAUDE.md` §9 "Charts") |
| Heat map | Dispatcher only (E4); web-ops design page 11 (E8) |
| Export to PDF / Excel, file download or share on the device | Dispatcher only, `report.export` (E4, E5) |
| Per-unit or per-citizen statistics (e.g. "my missions this month", "my reports count") | Not in the SRS, contract or designs; inventing them is forbidden (root `CLAUDE.md` §1). A count of the citizen's own reports already exists through `GET /me/reports` `meta.total` (S3) and is not part of FR-029 |
| Statistics or export i18n keys under `mobile.*` | No mobile string is needed (§4) |
| Contract, `packages/api-types`, `packages/api-client`, `packages/config` changes | Track A files; no gap affects mobile |
| Realtime | S11 defines no WebSocket event (`docs/api/REALTIME_EVENTS.md` has none for statistics; the contract tags the three operations `x-mechanism: endpoint`) |

### 2.3 Per app

| Question | `mobile-citizen` | `mobile-field` |
|---|---|---|
| Part of S11 | None | None |
| Screens / components | None | None |
| Endpoints used | None | None |
| Role / permission | Citizen has no S11 permission (E5) | Field Unit Representative has no S11 permission (E5) |
| Shared, reusable piece | None needed. If the owner wants the optional guard (Q2), its helper could be shared by both apps' tests | same |
| Relation to earlier slices | Builds on nothing; changes nothing from S1–S10 | same |
| Relation to later slices | S11 is the last slice in `SLICES.md`. Mobile work after it is the open items of S6–S10 (realtime, real-API runs, emulator passes), not S11 | same |

---

## 3. API analysis (for the record; no mobile consumer)

`packages/api-types/src/openapi.d.ts` was compared with the YAML for the operations and schemas below: paths (lines 1394, 1764, 1791), operations (4720, 5297, 5332) and schemas (2552–2584) **match** the contract. No difference found.

### 3.1 Operations

| Field | `getStatisticsOverview` | `getStatisticsHeatmap` | `exportReports` |
|---|---|---|---|
| Method and path | `GET /api/v1/operations/statistics/overview` | `GET /api/v1/operations/statistics/heatmap` | `GET /api/v1/operations/exports` |
| Purpose | Dashboard indicators (FR-029) | Aggregated heat-map grid (FR-029) | Synchronous PDF / XLSX download of `statistics` or the filtered `reports` list (FR-030, D-14b) |
| Auth | Bearer JWT; role Dispatcher; `statistics.view` | Bearer JWT; role Dispatcher; `statistics.view` | Bearer JWT; role Dispatcher; `report.export`; audited (`report.export`, marked "proposed" in the description) |
| Path params | none | none | none |
| Query | `from`, `to` (date-time, UTC, inclusive), `administrative_area`, `category` (strings), all optional | same four + `cell_size_m` (integer ≥ 100, optional, server default) | `format` (`pdf`\|`xlsx`, required), `dataset` (`statistics`\|`reports`, required), `from`, `to`, `administrative_area`, `category` |
| Body | none | none | none |
| 200 | `StatisticsOverview` (JSON) | `Heatmap` (JSON) | binary, `application/pdf` or `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| Errors in the contract | 400, 401, 403, 500 | 400, 401, 403, 500 | 400, 401, 403, 422, 429 (`Retry-After`), 500 |
| Paging / sort | none | none | none |
| Rate limit | not flagged | not flagged | `x-rate-limited: true`; 5/hour per user (`apps/api/CLAUDE.md` rate-limit table) |
| Privacy | aggregates only | aggregated cells, no points, no identity | no reporter id, name, phone or email in any row (D-19b) |
| Mobile app that needs it | **none** | **none** | **none** |
| Backend status | not implemented (no route in `apps/api/app/Modules/*/routes.php`) | not implemented | not implemented |

### 3.2 Models

| Model | Fields (required in bold) | Notes |
|---|---|---|
| `StatisticsOverview` | `period {from?, to?}` (date-time), `total_reports?` int, `by_status?`, `by_category?`, `by_severity?`, `by_source?` (string → int maps), `avg_response_time_seconds?` number\|null, `confirmation_rate?` number\|null (0–1) | All optional. Metric definitions pending (D-14): response time = `created_at` → first `en_route_at`; confirmation rate needs a structured close reason |
| `Heatmap` | `cell_size_m?` int, **`cells`** `HeatmapCell[]` | |
| `HeatmapCell` | **`center`** `GeoPoint`, **`count`** int | |
| `GeoPoint` | **`latitude`**, **`longitude`** (WGS-84, `additionalProperties: false`) | Already used by mobile (S3, S5, S10) |

### 3.3 Error handling

Not applicable to mobile: no mobile code calls these operations. Were a mobile build ever to call them, the existing normalized error path (`{status, code, message, request_id}` → `errors.<code>` in `packages/i18n`, e.g. `errors.forbidden`, `errors.rate_limited`) would already render a localized 403 or 429. No new handling is planned.

### 3.4 Contract observations (Track A's, not mobile blockers)

Recorded so Track A can see them; Track B takes no action and does not ask for a change in this slice.

| # | Observation | Label |
|---|---|---|
| S11-O1 | `StatisticsOverview` metric definitions are still "proposed" (D-14); `confirmation_rate` depends on a structured close reason that the ERD does not have yet | Confirmed (contract text) |
| S11-O2 | The export audit action `report.export` is marked "proposed" in the `exportReports` description | Confirmed (contract text) |
| S11-O3 | Overview and heat map list no 422, so invalid `from`/`to` or `cell_size_m < 100` can only be 400; export lists 422. Whether this is intended is Track A's call | Inferred |
| S11-O4 | Backend for all three operations not started; Track A's last finished slice is S5, next is S6 (`docs/progress.md` lines 757–800) | Confirmed |

---

## 4. i18n

| Kind | Result | Label |
|---|---|---|
| Existing keys related to S11 | Web/admin keys only: role and permission labels such as `statistics`, `report_export`, `statistics_view` (around `packages/i18n/src/locales/en.ts` lines 1005–1037). Track A owns them; Track B does not touch them | Confirmed |
| Generic error keys mobile already uses | `errors.forbidden`, `errors.rate_limited` | Confirmed |
| New `mobile.*` keys for S11 | **None proposed.** No mobile screen, state or message exists for S11 | Proposed |
| Loading / empty / error / success texts | Not applicable | — |

---

## 5. Track A dependencies

| Dependency | Current status | App affected | Effect on S11 mobile | Action |
|---|---|---|---|---|
| Statistics overview + heat map backend (FR-029) | Not implemented; no Track A S11 plan yet | none | None | None for Track B |
| Export backend, audit, privacy test (FR-030) | Not implemented | none | None | None for Track B |
| D-14 metric definitions, S11-O1..O3 | Open on Track A's side | none | None | None for Track B (§3.4 is for information) |
| Track A S11 commits touching `packages/api-types`, `packages/i18n`, `packages/api-client` or `pnpm-lock.yaml` | Future | both (compile and tests) | Possible type, catalog or lockfile change; no behaviour change expected | P1-01 below: sync and re-run gates |
| New error codes added to `API_ERROR_CODES` by S11 | Future | both | The i18n drift test requires ar/en text for each code; Track A adds those in its own commit (`docs/plans/track-sync.md` D3) | Covered by P1-01 |

What Track B can do in parallel: everything in this plan (it waits on nothing).
What waits for Track A: only P1-01, which starts when Track A's S11 commits are on `main`.

---

## 6. Phases

There is no implementation phase. P1 (implementation) from the usual template is **intentionally empty**: there is nothing in S11 for a citizen or a field unit to use (§1.1). The phases below are only the recording and the post-Track-A sync.

### P0 — Scope record (docs only)

| ID | Work | App | Files | Depends on | Acceptance | Proof |
|---|---|---|---|---|---|---|
| P0-01 | Owner approves this plan, including the answers to §8 | none | `docs/plans/S11-mobile.md` (status line) | — | Status line says "Approved" with the date and the chosen answers | The file |
| P0-02 | Progress entry: S11 has no mobile scope; evidence E1–E10; no code changed | none | `docs/progress-mobile.md` (append only) | P0-01 for the final wording (a planning entry is written now) | Entry names FR-029, FR-030, the plan path and "no application change" | The file |
| P0-03 (only if Q2 = yes) | Add an audience guard test in each app: a source scan that fails if any file under `src/` contains `/operations/` or `/admin/` | citizen, field | `apps/mobile-citizen/test/audience-guard.test.ts`, `apps/mobile-field/test/audience-guard.test.ts` (new) | P0-01 | Test passes on the current tree and fails on a planted fixture string; names NFR-007 only, **not** FR-029/FR-030 (so traceability does not count S11 as implemented on mobile) | `pnpm --filter mobile-citizen test`, `pnpm --filter mobile-field test` |

### P1 — Sync after Track A's S11 (conditional)

| ID | Work | App | Files | Depends on | Acceptance | Proof |
|---|---|---|---|---|---|---|
| P1-01 | When Track A's S11 commits are on `main`: `git pull --rebase origin main`, `pnpm sync:status`, then `/sync-track-a` if it lists relevant commits. If `packages/*`, `pnpm-lock.yaml` or `eslint.config.js` changed, re-run the Track B gates (§7) | both | Track B files only if the sync finds an unambiguous contract change (none expected) | Track A S11 merged | Gates green; sync report in `docs/progress-mobile.md`; `pnpm sync:mark` run | Gate output in the progress entry |

### P2 — Close-out

| ID | Work | App | Files | Depends on | Acceptance | Proof |
|---|---|---|---|---|---|---|
| P2-01 | Mark S11 closed for Track B | none | `docs/plans/S11-mobile.md` status line, `docs/progress-mobile.md` | P0-01, P1-01 (or the owner closes it without waiting, Q3) | Both files say "S11 mobile: closed, no implementation" | The files |

---

## 7. Quality gates (only when P0-03 or P1-01 runs)

Real scripts from the root and app `package.json` files:

| Gate | Command |
|---|---|
| Jest, citizen | `pnpm --filter mobile-citizen test` |
| Jest, field | `pnpm --filter mobile-field test` |
| Vitest, mobile-auth | `pnpm --filter @istigaba/mobile-auth test` |
| Vitest, i18n | `pnpm --filter @istigaba/i18n test` |
| Typecheck | `pnpm --filter mobile-citizen typecheck`, `pnpm --filter mobile-field typecheck`, `pnpm --filter @istigaba/ui typecheck`, `pnpm --filter @istigaba/mobile-auth typecheck` |
| Lint | `pnpm exec eslint apps/mobile-citizen apps/mobile-field packages/ui packages/mobile-auth` and `pnpm exec prettier --check` on the same paths plus the touched docs |
| Traceability | `pnpm traceability` |
| Sync | `pnpm sync:status`, `pnpm sync:mark` |

A docs-only P0 (P0-01, P0-02) needs only `pnpm exec prettier --check docs/plans/S11-mobile.md docs/progress-mobile.md`.

Not applicable: Prism tests (no mobile S11 call), real-API tests, privacy tests for S11 data (no mobile surface; the export privacy test is Track A's, `SLICES.md` exit criteria), RTL / dark-mode / emulator checks (no UI).

---

## 8. Decisions for the owner

| # | Question | Options | Recommended |
|---|---|---|---|
| Q1 | Do you agree that S11 has no mobile implementation scope? | (a) Yes, close it as with S2/S4. (b) No: name the mobile feature you expect, so it can be checked against the SRS and contract first | **(a)** |
| Q2 | Add the optional audience guard test (P0-03)? It is not S11 work; it protects the role split that makes S11 web-only | (a) No, the role gate tests (E6) and backend RBAC already cover it. (b) Yes, as P0-03 | **(a)** |
| Q3 | Close S11 mobile now, or keep it open until Track A's S11 sync (P1-01)? | (a) Close now; P1-01 becomes the normal `/sync-track-a` step whenever Track A pushes. (b) Keep open until the sync | **(a)** |

---

## 9. Dependency matrix

| Task | Needs | Blocks |
|---|---|---|
| P0-01 | — | P0-02 (final wording), P0-03, P2-01 |
| P0-02 | — (planning entry), P0-01 (approval note) | — |
| P0-03 | P0-01, Q2 = (b) | — |
| P1-01 | Track A S11 on `main` | P2-01 if Q3 = (b) |
| P2-01 | P0-01; P1-01 only if Q3 = (b) | — |

## 10. Acceptance criteria for S11 (Track B)

1. No file under `apps/mobile-citizen`, `apps/mobile-field`, `packages/ui`, `packages/mobile-auth` changes for FR-029/FR-030 (check: `git diff --stat` for those paths in the S11 commits is empty, unless Q2 = (b)).
2. No `mobile.*` key for statistics or export exists in `packages/i18n`.
3. No mobile source file references `/operations/` (check: `grep -rn "/operations/" apps/mobile-citizen/src apps/mobile-field/src packages/mobile-auth/src` returns nothing).
4. The existing role-gate tests listed in E6 stay green.
5. `docs/progress-mobile.md` has the S11 entry; this plan has an approved status line.
6. After Track A's S11 lands, the sync (P1-01) is recorded with green gates.

## 11. Risks and assumptions

| # | Item | Kind | Mitigation |
|---|---|---|---|
| R1 | The owner may expect a mobile statistics view (e.g. for field units) | Risk | Q1; anything new needs SRS + contract + permission changes owned by Track A first |
| R2 | Track A's S11 may change shared packages and break a mobile build | Risk | P1-01 with the §7 gates (root `CLAUDE.md` §12 rule 4) |
| A1 | Unrecorded citizen PDF pages do not hold a mobile S11 screen | Assumption | Not opened (§9 rule); E2–E7 exclude it anyway |
| A2 | The role split in `IdentitySeeder` and the contract stays as it is | Assumption | A change would be a D-34 / contract change, announced by Track A |

## 12. Deferred because of Track A

Only P1-01 (sync after Track A's S11). No mobile feature is deferred.

## 13. Definition of done (Track B, S11)

- [x] Plan approved (Q1–Q3 = a, 2026-12-10).
- [x] `docs/progress-mobile.md` entry written (append only).
- [x] No Track A file touched; no application code changed (Q2 = (a), so no P0-03).
- [x] Prettier passes on the two docs.
- [x] Closed early under Q3 = (a); the sync after Track A's S11 runs as the normal `/sync-track-a` step.
