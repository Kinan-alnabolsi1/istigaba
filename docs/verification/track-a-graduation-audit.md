# Graduation engineering audit · Track A · S0–S11

28 December 2026 · Integration baseline `2f2e7b8` · **Track A and B published, joint acceptance open**

Track A published the five corrections in the release ending at `e5e8fc6`. Track B published six commits through `efbc394`. [All four CI jobs passed](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/52013377368). Track A fast-forwarded with no overlap and verified identical hashes for all seven local files, including the untracked START-HERE update. The local PHP launcher and these notes are outside that CI run. The four S10 failures from 26 December are closed. The [S9 review](#s9-mobile-review) records the original findings and their follow-up.

## 31 December local addendum

The [registration follow-up](joint-acceptance.md#31-december--follow-up-to-the-registration-pause) records the resumed 48 real-API checks, Pixel 8 signup and verification badge. [S1](../plans/S1.md) records the change in scope and mail setup. The owner configured Gmail locally. The owner confirmed Gmail delivery to a second mailbox and completed registration on the Pixel 8 emulator. After the authorized admin API approval, the citizen account and dispatcher profile API both showed the updated status. These results are local and do not extend published CI, device evidence or production acceptance.

The later [isolated registration test](joint-acceptance.md#isolated-registration-and-identity-review) covered the redesigned screens, document rejection and replacement, approval and anonymous history isolation on Pixel 8 and local web clients. Physical signup with this revision was excluded by the owner. Use the December 31 device notes for the current chat, map and voice evidence.

## S9 mobile review

**28 December update.** Track B published the denial and retry fixes in `478a050` and notes in `2f2e7b8`. [CI passed 4/4](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/52168044796). Track A fast-forwarded and verified identical contents of all 14 local files. The same five external checks passed. The three changed chat suites passed 85/85 on recheck. In the first combined run with real J6, the initial-denial test in `chat-realtime.test.tsx` observed six list calls against a maximum of two. It passed in isolation and in the three-suite recheck. Preserve the assertion and investigate the timing sensitivity if reproduced. No unauthorized read was observed. Joint reconnect remains open.

**Historical baseline at `efbc394`, before the fix.**

Track A used the published Citizen hooks, test providers and fictional fixtures from [chat-data](../../apps/mobile-citizen/test/chat-data.test.tsx) in temporary Jest cases outside the repository. Only API responses were simulated. Five additional assertions failed across two behaviors. These checks do not demonstrate unauthorized server access or disclosure to a different account.

1. **S9-G6, FR-025, NFR-007.** The main list fetch clears messages on denial. [Loading an older page](../../apps/mobile-citizen/src/features/chat/hooks/useChatMessages.ts#L136) and [sending](../../apps/mobile-citizen/src/features/chat/hooks/useSendChatMessage.ts#L58) leave the thread intact. Seed 101 messages, open the last page, then reject the older page with 403 or 404. One cached message remained in both cases. Open a four-message thread and reject one send with either status. Four remained in both cases. All four checks returned `accessLost=false`, so [the screen](../../apps/mobile-citizen/src/features/chat/screens/ChatScreen.tsx#L149) still supplies the report ID to the subscription. B should handle definitive denial consistently, clear that thread, prevent late responses from restoring it, leave the channel and disable sending. Keep 409 closed history and temporary failures distinct.
2. **S9-G5, FR-025, NFR-011.** After the initial successful list, reject every further GET with 429 and a one-second Retry-After. Trigger [catchUp](../../apps/mobile-citizen/src/features/chat/hooks/useChatMessages.ts#L190) once. At 2.55 seconds the mock counted four reads including the initial one. The approved maximum here is three. B should allow only one delayed retry per signal group, release the pending state on exit and cancel stale work on navigation or session loss. Never retry a POST. Cover repeated 429 as well as the existing single-429 success case.

The published follow-up covers these cases without changes to the server policies.

## Correction results

1. **Dependency gate passed.** [Carbon](../../apps/api/composer.lock) moved from 3.15.2 to 3.17.0. The two prior advisories GHSA-5cvh-686p-h46c and GHSA-3hfg-7jjg-93f8 no longer appear. Composer reported no advisories. The other 95 runtime and 72 development lock entries were unchanged.
2. **NFR-017 · refresh tokens.** [Pruning](../../apps/api/app/Modules/Identity/Actions/PurgeRefreshTokensAction.php) runs daily at 03:05 in server time. Batches lock at most 500 rows and skip contested ones. Keep 30 full days from revocation, otherwise from expiry. Tests cover the exact boundary, active and recently revoked tokens, rotation reuse detection, multiple batches and a second pass.
3. **NFR-017 · interrupted uploads.** [Probe staging](../../apps/api/app/Modules/Reporting/Services/Media/ReportMediaProbe.php) is private and separate from report and Field attachments. Normal cleanup remains immediate. [Recovery](../../apps/api/app/Modules/Reporting/Actions/PurgeUploadStagingAction.php) checks every 15 minutes for regular, non-symlink, application-named inputs over one hour old and requires an exclusive lock. A shared lock protects an active reader. The one-hour grace and schedule are local implementation choices. No generic temp directory, historic legacy temp path, permanent media or report tree is swept. PHP-managed files and a hard-killed production process remain host concerns. Both [commands](../../apps/api/routes/console.php) require a running Laravel scheduler.
4. **FR-023 · report details.** [ConfirmedExtraction](../../apps/web-ops/src/features/reports/components/ConfirmedExtraction.tsx) reads the existing [Q9 projection](../../apps/api/app/Modules/Operations/Http/Resources/OperationsReportResource.php#L47) for AI reports only. The read-only snapshot distinguishes the reviewed type, severity, location and input mode from current report fields. The reviewed description appears only if different. Tests cover absent fields, anonymous data, edited and unchanged text, voice and text modes and suppression of extra payload fields.
5. **Traceability.** [The manifest](../traceability/implemented.json) now declares 56 tested engineering IDs and gives explicit reasons for the five outstanding evidence entries. FR-005 uses B's published home tests, FR-008 the existing catalogue and authority tests, FR-025 chat and NFR-015 immediate deletion. NFR-001/003/005/009/018 remain pending. Of 61 IDs, 59 have tagged test files. NFR-001 and NFR-009 still need external evidence. [Validation](../../scripts/traceability/lib.mjs) rejects missing, duplicate, conflicting, unknown and unexplained entries. Existing code-level declarations for NFR-002/008/022 leave their acceptance limits in the matrix.

**Publication and owner boundary.** On 26 December the owner explicitly authorized publication on `main` while keeping the repository public for now. This is a temporary exception to [the default visibility rule](../../CLAUDE.md#L121). [CI 51844393632](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/51844393632) covers the baseline only. Check the Actions run for the new revision separately. Production remains disabled.

## Slice ledger

| Slice | Verified Track A surface | Disposition |
| --- | --- | --- |
| [S0](../plans/S0.md) | Laravel, PostGIS, health, module boundaries, workspace generation and CI | Composer clean. S0-B7 spatial indexes deferred by owner. |
| [S1](../plans/S1.md) | Identity, token lifecycle, RBAC, consent and throttles | Retention regression checks passed. B added expiry cache cleanup in both apps. |
| [S2](../plans/S2.md) | Users, units, role permissions, settings, types and audit | Local admin changes tested. Owner visual review pending. |
| [S3](../plans/S3.md) | Manual reporting, media, tracking, queue, maps and details | Probe recovery and confirmed detail checks passed. Approved simplification replaces the historical native launcher path. Measure NFR-001. |
| [S4](../plans/S4.md) | Reasoned admin reveal, audit and privacy checks | Engineering covered. Preserve transient display and no-store. |
| [S5](../plans/S5.md) | Critical identified SOS and safe replay | Verify the real countdown, cancellation and location-denied path on device. |
| [S6](../plans/S6.md) | Review, edit, early closure, private events and notifications | Three local map updates under two seconds. Verify the physical workflow separately. |
| [S7](../plans/S7.md) | Dispatch, missions, unit updates, action records and simulation | Exercise both mobile clients with Web Ops. No government connection required. |
| [S8](../plans/S8.md) | Real AI stack, confirmation, cleanup, emulator regression and fallback | Graduation AI engineering closed under owner decision. Joint device J1–J9 open. |
| [S9](../plans/S9.md) | Published REST, private chat and Web Ops | B published. B fixes published. Phone chat and live closure verified. Reconnect pending. |
| [S10](../plans/S10.md) | Local alerts, eligibility, events, OpenAPI, generated types and maps | P2-10 passed. Verify phone with Web Ops as sender. |
| [S11](../plans/S11.md) | Local statistics, grid, responsive consoles, protected PDF and XLSX | Owner-approved D1/D2 scope. No dedicated B screen. |

## Reading the evidence

The [SRS](../srs.md) defines the requirements. Later approved decisions and execution logs settle earlier planning rows. A indicates a covered Track A engineering surface, B a client responsibility and Joint a cross-client or device check. Partial flags missing implementation or evidence. Infra means target-environment evidence is unavailable. Decision identifies an explicit scope qualification. The final column counts distinct test files naming the ID and links one example. Files can overlap or contain skipped cases. Neither count nor tag certifies acceptance.

## Functional requirements

| Requirement | Slice | Status | Evidence and remaining boundary | Tagged files / example |
|---|---|---|---|---|
| FR-001 | S1 | A | Citizen registration validates input and rejects duplicates. | 14 · [Register](../../apps/api/tests/Feature/Identity/RegisterTest.php) |
| FR-002 | S1 | A | Role login, bad credentials, throttling and lockout. | 24 · [Login](../../apps/api/tests/Feature/Identity/LoginTest.php) |
| FR-003 | S1 | A + B | Logout revokes credentials. Forced-expiry regression tests passed in both apps. | 14 · [Logout](../../apps/api/tests/Feature/Identity/LogoutTest.php) |
| FR-004 | S1–2 | A | Server permissions, seeded roles and audited role editor. All 79 routes matched by method and path. | 22 · [AuditCoverage](../../apps/api/tests/Feature/Admin/AuditCoverageTest.php) |
| FR-005 | S3/5/10 | B | Citizen home shortcuts are mobile UI. Check all three entries against the published service. | 9 · [home](../../apps/mobile-citizen/test/home.test.tsx) |
| FR-006 | S5 | A + Joint | SOS idempotency, critical priority, no anonymous SOS. Check 5 s cancel, GPS denial and single delivery on device. | 29 · [CreateSosReport](../../apps/api/tests/Feature/Reporting/CreateSosReportTest.php) |
| FR-007 | S3 | A + Joint | Manual received report, signed media and user list. Rehearse short audio, image and video on the demo device. | 24 · [ManualReportAttachments](../../apps/api/tests/Feature/Reporting/ManualReportAttachmentsTest.php) |
| FR-008 | S2–3 | A | Manual categories and responsible authorities, excluding SOS. Operator suggestion is advisory. | 12 · [ReportTypes](../../apps/api/tests/Feature/Admin/ReportTypesTest.php) |
| FR-009 | S3–11 | A + Joint | Anonymous projection across reports, field, chat, notifications and export. Check phone-to-web visibility with fictional data. | 41 · [OperationsReports](../../apps/api/tests/Feature/Operations/OperationsReportsTest.php) |
| FR-010 | S3/6/7 | A + Joint | Own report and timeline, including reassignment and close. Observe all transitions in the client. | 21 · [MyReports](../../apps/api/tests/Feature/Reporting/MyReportsTest.php) |
| FR-011 | S6–7 | A + Joint | Persistent report-linked inbox and live notification. D-32 excludes OS push. | 24 · [MyNotifications](../../apps/api/tests/Feature/Notifications/MyNotificationsTest.php) |
| FR-012 | S10 | A + B | Personal alert history and linked notification. P2-10 and B’s emulator pass recorded. Joint phone and Web Ops pending. | 19 · [AreaAlerts](../../apps/api/tests/Feature/Notifications/AreaAlertsTest.php) |
| FR-013 | S8 | A + Joint | Arabic text drafts, validation and real J6 rejection. Keep the original text on error. | 21 · [AiDraftEndpoints](../../apps/api/tests/Feature/AiDrafts/AiDraftEndpointsTest.php) |
| FR-014 | S8 | A + Joint | Short audio to Whisper and manual fallback. Android emulator passed. Physical capture remains open. | 25 · [CreateAiDraftFromAudio](../../apps/api/tests/Feature/AiDrafts/CreateAiDraftFromAudioTest.php) |
| FR-015 | S8 | A + Joint | Frozen type, severity and location span. Laravel proposes the description. Low confidence can abstain. | 14 · [test_incident_onnx.py](../../apps/ai-service/tests/test_incident_onnx.py) |
| FR-016 | S8 | A + Joint | Review, edit, discard, pre-confirm sharing notice and return navigation. Device pass pending. | 21 · [test_draft_location.py](../../apps/ai-service/tests/test_draft_location.py) |
| FR-017 | S8 | A + Joint | Explicit confirmation, ownership, retries and one report only. Real emulator voice and text confirmed. | 14 · [ConfirmAiDraft](../../apps/api/tests/Feature/AiDrafts/ConfirmAiDraftTest.php) |
| FR-018 | S8 | A + Joint | No account fields sent to inference. Check device cleanup on success, interruption and fallback. | 15 · [AiServiceGateway](../../apps/api/tests/Feature/AiDrafts/AiServiceGatewayTest.php) |
| FR-019 | S3/6 | A | Interactive markers, severity and type, national viewport and live invalidation. Timing assessed separately. | 5 · [map-markers](../../apps/web-ops/test/map-markers.test.ts) |
| FR-020 | S3/6 | A + Decision | Filters use type, status, time and administrative area. Empty area stays unknown. Automatic matching deferred under A15. | 2 · [OperationsReports](../../apps/api/tests/Feature/Operations/OperationsReportsTest.php) |
| FR-021 | S3/7 | A + Joint | Unit markers, availability and last position. Verify actual Field movement and status updates. | 16 · [FieldUnitSelf](../../apps/api/tests/Feature/Assignments/FieldUnitSelfTest.php) |
| FR-022 | S3/5/6 | A | Severity/type score then oldest waiting for equal active priority. Unclassified rows are separate. Operator retains choice. | 8 · [OperationsReports](../../apps/api/tests/Feature/Operations/OperationsReportsTest.php) |
| FR-023 | S3/6/8/9 | A | Description, location, attachments, timeline, history and review work. The reviewed AI snapshot remains visible after edits. | 9 · [reports](../../apps/web-ops/test/reports.test.tsx) |
| FR-024 | S6 | A | Validated changes, immutable closed reports and audit of effective edits. | 3 · [UpdateOperationsReport](../../apps/api/tests/Feature/Operations/UpdateOperationsReportTest.php) |
| FR-025 | S9 | A + B | Authorized persistent anonymous chat, reconnect, closed read-only. Phone delivery and closure verified. See S9 follow-up for reconnect and initial denial. | 30 · [ChatHistory](../../apps/api/tests/Feature/Chat/ChatHistoryTest.php) |
| FR-026 | S7 | A + Joint | Availability, assignment, reassignment, notifications and one-active constraint. Confirm across screens. | 9 · [AssignReport](../../apps/api/tests/Feature/Assignments/AssignReportTest.php) |
| FR-027 | S10 | A + B | Circle, radius, fresh personal consented fix, delivery recheck and audit. P2-10 passed. Physical recipient check pending. | 14 · [AreaAlerts](../../apps/api/tests/Feature/Notifications/AreaAlertsTest.php) |
| FR-028 | S6–7 | A + Joint | Reason required, reporter notified, early close cancels mission and frees unit. | 7 · [EarlyClose](../../apps/api/tests/Feature/Operations/EarlyCloseTest.php) |
| FR-029 | S11 | Decision | Counts, response time and heat cells work. S11-D1 leaves confirmation rate unavailable. Literal KPI remains unmeasured. | 3 · [Statistics](../../apps/api/tests/Feature/Operations/StatisticsTest.php) |
| FR-030 | S11 | A | Audited PDF and XLSX, aggregate and report exports. No reporter identity. PDF language limitation below. | 3 · [StatisticsPrivacy](../../apps/api/tests/Privacy/StatisticsPrivacyTest.php) |
| FR-031 | S7 | A + Joint | Unit-scoped list, mission detail and protected attachments. Check notification target on device. | 13 · [FieldAssignments](../../apps/api/tests/Feature/Assignments/FieldAssignmentsTest.php) |
| FR-032 | S7 | A + Joint | En route, on site and completed states propagate to report, events and reporter. | 7 · [MissionTransitions](../../apps/api/tests/Feature/Assignments/MissionTransitionsTest.php) |
| FR-033 | S7 | A + Joint | Action report and attachment reach Operations. S7-D9 allows on site or completed before closure. | 4 · [FieldActions](../../apps/api/tests/Feature/Assignments/FieldActionsTest.php) |
| FR-034 | S2 | A | Create, edit, disable and restore users with audit and role checks. | 8 · [DeactivateUser](../../apps/api/tests/Feature/Admin/Users/DeactivateUserTest.php) |
| FR-035 | S2 | A | Read-only actor, action and date filters. Admin displays four entries per page. | 4 · [AuditLogs](../../apps/api/tests/Feature/Admin/AuditLogsTest.php) |
| FR-036 | S2/5 | A | Audited settings and report types, authorities and SOS delay. | 11 · [Settings](../../apps/api/tests/Feature/Admin/SettingsTest.php) |
| FR-037 | S4 | A | Only an authorized admin with a reason may reveal identity. No-store response and audit including denials. | 4 · [RevealAndReportPrivacy](../../apps/api/tests/Privacy/RevealAndReportPrivacyTest.php) |
| FR-038 | S6–7 | A + Joint | Automatic notifications for assignment, mission changes and closure including anonymous owners. | 14 · [MissionTransitions](../../apps/api/tests/Feature/Assignments/MissionTransitionsTest.php) |
| FR-039 | S7 | A | Queued replaceable simulation, test response and logs without external agency contact. Run the default queue. | 2 · [SimulatedIntegration](../../apps/api/tests/Feature/Integration/SimulatedIntegrationTest.php) |

## Non-functional requirements

| Requirement | Slice | Status | Evidence and remaining boundary | Tagged files / example |
|---|---|---|---|---|
| NFR-001 | S3 | Joint | The Samsung drill reached receipt by 50.895 s for a manual report without attachments. One local observation under 60 s. No general device acceptance claimed. | 0 |
| NFR-002 | S6–7 | A + Joint | [Local Chrome map](joint-acceptance.md#local-map-timing) passed 3/3. Worst POST start to visible matching marker was 1.499 s. Phone and deployment conditions remain separate. | 16 · [ReportEvents](../../apps/api/tests/Feature/Realtime/ReportEventsTest.php) |
| NFR-003 | S8 | Decision | Huawei guided J9 missed 120 s. Median ~196 s and worst ~410 s including review and waiting. Formal production-class timing deferred to deployment. | 8 · [test_speech_eval.py](../../apps/ai-service/tests/test_speech_eval.py) |
| NFR-004 | S6–10 | A + Joint | Live lists verified with local Web Ops. Samsung recovered both missed messages after a foreground Reverb interruption, once each and in order. | 11 · [ReportEvents](../../apps/api/tests/Feature/Realtime/ReportEventsTest.php) |
| NFR-005 | S8 | Decision | Synthetic type target passed. Broad local-dialect emergency generalization remains open under G-METRICS. | 5 · [test_gp7.py](../../apps/ai-service/tests/test_gp7.py) |
| NFR-006 | S1 | A | Expiring access and refresh tokens, rotation, reuse detection and revocation. Row retention is separate. | 34 · [Login](../../apps/api/tests/Feature/Identity/LoginTest.php) |
| NFR-007 | S1–11 | A | Route permissions, policies, role denials and private channels. See route parity evidence. | 49 · [RevealReporterIdentity](../../apps/api/tests/Feature/Admin/RevealReporterIdentityTest.php) |
| NFR-008 | S0/3 | Infra | Security headers and production guards exist. Local HTTP and WS do not establish HTTPS, WSS or proxy TLS acceptance. | 1 · [SecurityHeaders](../../apps/api/tests/Feature/Support/SecurityHeadersTest.php) |
| NFR-009 | S0/3 | Infra | Database encryption at rest has no verified target-host evidence or tagged test. Obtain storage configuration evidence under D-30. | 0 |
| NFR-010 | S2–11 | A | Append-only audit including critical edits, assignment, closure, reveal, alert and export. | 27 · [AuditCoverage](../../apps/api/tests/Feature/Admin/AuditCoverageTest.php) |
| NFR-011 | S1–11 | A | Server throttles, quotas and replay guards. Failed validation and idempotent retry cases covered. | 48 · [AiDraftQuota](../../apps/api/tests/Feature/AiDrafts/AiDraftQuotaTest.php) |
| NFR-012 | S0–11 | A | Data minimization, consent, redaction and limited event fields. Free text can still contain self-disclosure. | 15 · [AiErrorRendering](../../apps/api/tests/Feature/AiDrafts/AiErrorRenderingTest.php) |
| NFR-013 | S3–11 | A | Anonymous projections and sole audited reveal path. User-entered media or prose can identify someone. | 39 · [RevealAndReportPrivacy](../../apps/api/tests/Privacy/RevealAndReportPrivacyTest.php) |
| NFR-014 | S8 | A | Internal gateway sends audio or text with request correlation, no account identity. Logs exclude content. | 17 · [test_logging.py](../../apps/ai-service/tests/test_logging.py) |
| NFR-015 | S8 | A + Joint | Temporary audio deletion on success and failure. Verify phone storage behavior during the joint pass. | 6 · [CreateAiDraftFromAudio](../../apps/api/tests/Feature/AiDrafts/CreateAiDraftFromAudioTest.php) |
| NFR-016 | S1–11 | A + B | Role-specific responses and protected media. Verify expired-session clearing on mobile. Existing open socket risk below. | 8 · [RevealAndReportPrivacy](../../apps/api/tests/Privacy/RevealAndReportPrivacyTest.php) |
| NFR-017 | S1/6/8 | A | AI purge and health, read notification cleanup and permanent records documented. Refresh pruning and interrupted probe recovery tested. | 7 · [RefreshRetention](../../apps/api/tests/Feature/Identity/RefreshRetentionTest.php) |
| NFR-018 | S0–11 | Joint | Bilingual account and review screens checked on the emulator and web. Owner and device usability review remains qualitative. | 3 · [statistics](../../apps/web-ops/test/statistics.test.tsx) |
| NFR-019 | S3/8 | A + Joint | Voice input and recovery exist. Physical microphone and accessibility walkthrough pending. No participant study claimed. | 3 · [ai-voice](../../apps/mobile-citizen/test/ai-voice.test.tsx) |
| NFR-020 | S8 | A + Joint | Real 503 text and voice fallback passed on emulator. Retain physical J7. | 14 · [AiErrorRendering](../../apps/api/tests/Feature/AiDrafts/AiErrorRenderingTest.php) |
| NFR-021 | S0–11 | A + Decision | Module boundaries, queues, pagination and aggregation support expansion. No throughput claim. Spatial indexes deferred. | 1 · [Modules](../../apps/api/tests/Architecture/ModulesTest.php) |
| NFR-022 | S0–11 | Joint | Chrome, RTL/LTR, themes, emulator and builds documented. Complete available Edge, Firefox and physical-device checks or explicitly record unavailable platforms. | 75 · [MyNotifications](../../apps/api/tests/Feature/Notifications/MyNotificationsTest.php) |

## Integrated verification on 27 December

The repository suites passed 3,264 checks. The five failing diagnostic cases in the S9 review are additional to this count.

| Local run | Result |
| --- | --- |
| Laravel | 1,253 Pest tests, 10,945 assertions. Pint, PHPStan, Composer audit and schema comparison against 19 tables and 8 enums passed. |
| AI | 155 dev pytest checks plus two synthetic signal tests in the existing inference interpreter. Ruff, formatting, mypy and in-memory OpenAPI snapshot comparison passed. The annotated GP-7 tag and target matched origin. No speech benchmark, training or restricted evaluation. |
| JavaScript with Prism | 1,806 passed. Citizen 997, Field 339, mobile-auth 97, root 64, config 22, client 44, i18n 8, web-ui 90, Admin 55 and Ops 90. All 48 skipped backend cases ran separately below. |
| Live API | 48/48 on isolated loopback Laravel and PostgreSQL/PostGIS with fictional test records, separate cache prefixes and a database worker. Shared auth 12, Field UI 4, Citizen UI 8, manual reports 11, SOS 8, S10 alerts 4, frozen tokenizer J6 1. WebSocket broadcasting was off for these REST tests. No physical device was exercised. |
| Other gates | ESLint, Prettier, types, OpenAPI lint, traceability and both web builds passed. Remote CI covered the secret scan, generated types, tokens and Android bundles. The configured pnpm audit gate passed with five moderate, one low and one previously ignored high advisory. Large web chunks, React act warnings and a TestClient deprecation remain. |

The previous test setup issue is closed by [B's independent dispatcher client](../../apps/mobile-citizen/test/real-api.area-alerts.test.ts). [B's emulator record](../progress-mobile.md) covers real Laravel alerts, opt-out and return to foreground with a REST sender. Joint Web Ops delivery, the physical phone and production-class measurements are separate.

## Historical local verification on 26 December

| Gate | Result |
| --- | --- |
| API | 1,253 Pest passed and 10,945 assertions on isolated loopback `istigaba_test` with a process-only 1 GiB limit. This includes privacy, authorization, transitions and contracts. Pint, Larastan and schema drift passed. FFprobe read a generated one-second PCM WAV under the staging lock. |
| Schema and contracts | DBML matched 19 tables and 8 enums. 79 OpenAPI method/path pairs matched 79 Laravel v1 routes in both directions. Redocly passed. Temporary regeneration was byte-identical to the local api-types file. Both token outputs matched after normalizing line endings. AI OpenAPI matched in memory. No rewrite of generated files. |
| Web and shared | Root 64, config 22, i18n 8, client 44, mobile-auth 84, web-ui 90, Admin 55 and Ops 90 passed. Both web builds passed with size warnings. Typecheck, ESLint and Prettier passed. |
| Mobile and Prism | Citizen 966 and Field 336 passed including respectively 66 and 41 Prism cases. Four additional mobile-auth Prism cases passed. The total for JS before real-backend suites was 1,763. Used bounded workers after the initial audit's parallel timeouts. |
| Real API | All 48 opt-in cases run. Shared authentication 12, Field 4, Citizen UI 8, manual reports and SOS 19 and frozen-tokenizer J6 1 passed. Two UI errors caused by cross-suite HTTP 429 disappeared with an isolated cache namespace and unchanged limits. Four S10 P2-10 tests failed in the unchanged mobile suite. |
| S10 diagnosis | The test passes a manual bearer token while its dispatcher session is empty. The [client](../../packages/api-client/src/client.ts#L104) removes that header. Three sends hit authentication errors and the dependent notification check saw zero. A separate local HTTP check verified no-token 401, authorized delivery, newest-first pagination, unread count decrement and exclusion without consent using real sessions. This corroborates the service path only. |
| AI service | Ruff check and format, mypy and snapshot passed. Dev pytest collected 157, 155 passed and 2 NumPy signal tests skipped. Both passed separately under the existing inference interpreter using generated arrays only. TestClient emitted a deprecation warning. The separate J6 test used the real frozen tokenizer, with speech disabled. |
| Dependencies | Composer passed after correction 1. pnpm passed its configured high threshold with 5 moderate, 1 low and the pre-existing high exception GHSA-qxc2-j82w-r537. pip-audit reported no known issues in the pinned runtime list with dependency resolution disabled. No waivers added. |
| Source checks | Traceability and whitespace passed. No Track B source, environment file, production setting or model changed. No staging. |

**Reproduction.** Use PHP 8.4 with the test database guards, `php -d memory_limit=1G vendor/bin/pest --compact`, Pint in test mode and `composer analyse` under apps/api. Use `pnpm schema:drift`, `pnpm openapi:lint`, `pnpm traceability`, `pnpm typecheck`, `pnpm lint` and the workspace test scripts. For limited Windows resources run each web Vitest suite with `--maxWorkers=2` and each mobile Jest suite with `--maxWorkers=2` or `--runInBand`. Run the Prism suites with `PRISM_URL` pointing to a loopback mock. Reproduce dependency results with `composer audit` and `pnpm audit --audit-level high`. Compare generated output outside the dirty tree until publication.

**Visual evidence.** Isolated Chrome with a fictional anonymous report and a mocked API rendered both directions and themes, including 360 and 390 px frames. The section stayed within the viewport. Compared with Web Ops references 04/05, it extends the existing incident card beneath the location area. The production layout was not tested. [S11](../plans/S11.md#evidence) records earlier downloads and visual review. [S9](../plans/S9.md) records live web chat. No new physical device or remote CI pass is claimed.

**Git custody.** The audit preceded permission to publish. Older S2 pre-rebase commits are patch-equivalent on main. The historical S3 candidate `304d735`, detached launcher worktree and the two stashes (S3 A04 and audit icon) remain untouched. The [S3 review](../plans/S3.md#0-status-review-2026-12-09) documents the selected implementation. Other local branch tips are reachable from main. No new branch, worktree or stash.

## Acceptance and limits

- **S8.** The [frozen evaluation summary](../ai-service/s8-track-a-audit.md) records 584/600 (97.33%) synthetic type accuracy, 9/113 critical underestimates (7.96%) and two abstentions, for 11/113 missed (9.73%). Severity κ was 0.9462 and location token F1 was 0.9475. This cannot establish general Syrian emergency performance. The [12 development speech pairs](../ai-service/s8-local-results.md) yielded 30.52% WER and local processing P50/P95 of 2.40/4.44 s. They lack independent incident labels. The 12/30/59 s emulator examples took 56.70/84.96/108.20 s. J9 measures recording start through creation, including review. The formal S8 §3.6 client measure sums draft and confirm round trips without recording or review. It requires 400 or more eligible speech cases, P95 ≤40 s, P99 ≤60 s and all successful cases under 120 s on the specified target. Three emulator runs cannot establish this distribution. Production-class B9–B12 and multi-speaker emergency speech remain owner-deferred to deployment. No external participants.
- **Freeze.** The annotated tag `s8b-gp7-syr-synth-v1-mix-a2` matches origin at tag object `8c805b6` pointing to `6f37e6b`. Quality evidence uses recorded aggregates only. CAMeLBERT-Mix Attempt 2, Whisper large-v3 CUDA FP16 Arabic beam 5 with VAD, thresholds and training data were untouched. No restricted input, retraining, benchmark, real recording or production activation. Background speech, dialect spelling and proper nouns can still require manual correction. Never promise speaker isolation.
- **Device evidence.** [Pixel 8 results](../plans/S8.md#2026-12-26-pixel-8-regression-checks--s8-mobile-214) supersede the older J7 crash and S8-04 stale draft observations. Real 503 text and voice fallback, anonymous text and voice confirmation and clean return passed locally. J6 reached 422 with 4,600 exclamation marks. The Samsung draft and the emulator checks do not close [physical J1–J9](../plans/S8-mobile.md#212-joint-test-on-a-physical-android-phone-with-track-a-real-backend). GPS was simulated on the emulator. [Huawei follow-up](joint-acceptance.md#record-the-joint-pass) verified delivery and fallback, with a severity underestimate on the warehouse exercise and an unmet guided J9 time target.
- **Privacy and reliability.** Approved S6-D8 leaves an already-connected socket open after deactivation until disconnect. Reauthorization must deny the next join. Personal details typed or spoken by a reporter remain a review risk even with structured identity removed. S10 eligibility uses the user's own consent and recent fix, never unit GPS. Delivery count is an eligibility snapshot. Admin audit and reports remain permanent under the current policy.
- **Reporting.** S11-D1 uses first actual departure minus submission and leaves confirmation rate null because close reasons are free text. No inference from prose or fake zero. S11-D2 uses counts in approximate cells. Sparse cells can reveal local density. The PDF uses English and romanized custom labels. Native Arabic PDF layout is deferred. XLSX retains Arabic. Prior browser downloads and independent PDF/XML inspection do not constitute spreadsheet-app or load acceptance.
- **Out of scope.** SRS FUT-001–005, OS push, production activation, the old S3 sandbox/launcher route and automatic area matching do not block the approved development scope. Keep production ingress, media hardening, TLS, storage encryption, monitoring, capacity and rollback evidence in the deployment record.

## 31 December release update

The [device and Ops evidence](joint-acceptance.md) supersedes the historical handoff below. The Huawei picker, chat denial regression, background recovery, Field recovery and attachment, Samsung GPS, SOS, geographic alerts, report review, analytics and audit have local evidence. The dispatcher received a new field action before completion after the FR-033 fix. The owner authorized a Citizen review correction to remove an attached fix. The original audio, training and deployment restrictions remain in force.

The earlier guided J9 median and worst exceeded 120 seconds. The [standalone Samsung recheck](joint-acceptance.md#31-december-standalone-citizen-and-j9) verified private file removal. Its median was ~61 s and the worst was ~201 s. The original timing set missed its target. A [single long follow-up](joint-acceptance.md#31-december-long-voice-review-follow-up) took ~104 s after the review changes. It does not replace the three-duration result. The subsequent [phone chat interruption](joint-acceptance.md#31-december-foreground-chat-outage) passed. The map timing measures the selectable cluster, not the standalone marker. Production-class tests and a multi-speaker evaluation are deferred to deployment. No production activation.

## Historical handoff from 28 December

1. **A** has local PHP and joint launcher changes, map timing evidence and handoff notes awaiting publication. Keep the scheduler separate for retention checks in the demonstration environment.
2. **B** published the [S9 fixes](#s9-mobile-review). Follow up on the Huawei media picker and initial-denial test variability. The dispatcher session and four alert cases are fixed. N-G4 already resolves assignments by report ID. N-G6 Field personal consent, foreground position and alert presentation remain outside B's current S10 plan. S5 Q4 keeps SOS location presence on detail and sent screens only.
3. **Joint** uses fictional local records. Follow the [joint walkthrough](joint-acceptance.md). The local launcher supports all four queues with `--joint` and the broadcasts queue alone with `--serve`. Keep the scheduler separate for retention checks.
4. **One device walkthrough** times manual submission and the first live map marker, checks anonymous media and identity boundaries, SOS cancel and dispatch, the seven status steps, reassignment, early close and notifications. Run J1–J9, then two-way anonymous chat while typing, disconnect and recovery, closure, eligible and ineligible area alerts and the Field action report. Record client versions, timing boundaries and outcomes without identity, coordinates or recordings. Verify the same anonymous record remains protected in export. Reuse existing engineering evidence for everything else.
5. **Owner** has authorized this Track A publication while retaining public visibility. Joint acceptance and production activation remain separate. The approved AI deferrals, free-text closure decision and mobile boundaries still apply.
