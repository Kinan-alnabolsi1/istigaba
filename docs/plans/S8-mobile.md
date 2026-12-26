# S8 AI assistant — mobile plan (Track B: mobile-citizen)

Status: **Approved by the owner on 2026-12-08, with the recommended answers to Q1–Q17** (§19.3, "Owner decisions"). **Implementation not started**: P0 begins only on a separate instruction. The Track A requests S8-G1..G9 (§19.1) are approved to be sent to Track A and are still open. The owner approved starting S8 on mobile in parallel with Track A, using Prism for the API and Jest for unit, component and flow tests. Real-API validation and NFR-003 are deferred until Track A's AI service is ready (§16). No code, test, package, contract or Track A file is changed by this plan. S6 mobile stays **suspended at P3** and S7 mobile stays at **P8a partial** (§3.4): starting S8 closes none of their open items.

Labels used: **Confirmed** (stated in SLICES, SRS, ERD, the contract, an approved decision or a CLAUDE.md rule), **Proposed** (this plan's suggestion), **Needs Confirmation**, **Track A Contract Gap**, **No Design** (built from existing tokens and marked "no design, needs review").
Dependency classes (§14): **Prism-Ready**, **Prism-Ready with Limitations**, **Track A Contract Gap**, **Real API Deferred**, **Needs Confirmation**.

## 1. Overview and Scope

### 1.1 Why S8

- `docs/plans/SLICES.md` (approved) defines **S8 AI, FR-013..FR-018**:
  - backend: ai-service (`/transcribe`, `/extract`), Laravel client, drafts, confirmation, cleanup jobs (Track A);
  - frontend: "**citizen AI draft flow**";
  - exit criterion: "Zero-audio tests in both apps; model_version stored". For mobile this means a test that proves no local recording remains after every path of the voice flow.
- **Confirmed:** the mobile work is in `apps/mobile-citizen` only, feature folder `src/features/ai-draft` (today an empty `index.ts`). `mobile-field` gets nothing.

### 1.2 Requirement → mobile meaning

| ID | SRS (summary) | Mobile meaning | Status |
|---|---|---|---|
| FR-013 | Free-text description (MSA or dialect) | Assistant screen composer → `createAiDraftFromText` | Confirmed |
| FR-014 | Voice message, transcribed; manual reporting available if transcription fails | Voice screen → `createAiDraftFromAudio`; 503 `ai_component_unavailable` → manual form | Confirmed |
| FR-015 | Extract type, estimated severity, location description, incident description; shown as a structured report | Extracted-data card on the assistant screen (type, severity, location) and the review form (all four fields) | Confirmed |
| FR-016 | Citizen reviews, edits or cancels before sending | Review screen: `getAiDraft`, `updateAiDraft`, `cancelAiDraft` | Confirmed |
| FR-017 | No report without explicit confirmation | Only the "Confirm and send report" button calls `confirmAiDraft`; nothing else creates a report (H5) | Confirmed |
| FR-018 | Recording deleted after transcription; no identity to the AI component | Server: deletion inside the audio operation (Track A). Client: local file deleted after the upload settles and on every other path (H2); the app sends only audio/text (+ optional `is_anonymous`, a draft field) | Confirmed |
| FR-009 | Hide identity option | "Hide my identity" switch on review → `updateAiDraft.is_anonymous` (copied to the report on confirm) | Confirmed |
| NFR-003 | Complete voice report in under 2 minutes | Client timeouts and progress UI are planned now; the measurement is **Real API Deferred** (§16) | Confirmed |
| NFR-014 / NFR-015 | No identity to AI; delete audio after transcription | Client side covered by H2/H3 tests; server side is Track A | Confirmed |
| NFR-020 | Manual fallback when the AI component is down | P5 fallback with the typed text kept | Confirmed |
| NFR-019 | Voice input to help elderly users | Voice message screen reachable from the assistant composer (P3) | Confirmed |
| NFR-018 | Simple, clear interfaces | One action per screen as designed; no extra steps beyond the designs | Confirmed |
| NFR-011 | Rate limits | 10 drafts/hour/user (`apps/api/CLAUDE.md`); 429 + `Retry-After` handled | Confirmed |
| NFR-022 | Compatible with modern browsers and mobile devices | Android emulator pass per phase; iOS and physical phones listed as not verified until available. ar/en and RTL/LTR are the project i18n rule (root CLAUDE.md §3.8), tested with every screen | Confirmed |

### 1.3 In scope (proposed for approval)

- Home: "Report with the AI assistant" entry card and navigation.
- Assistant screen: intro bubble, text composer, user message bubble, extraction result bubble with the extracted-data card, identity note, mic button.
- Voice message screen: recording, 59 s auto-stop, delete, stop-and-send, processing state.
- Review screen: edit type, severity, location description, description, hide identity; device location on confirm; confirm; discard.
- Manual fallback on 503 `ai_component_unavailable`, with the typed text carried to the manual form.
- `packages/i18n`: new keys under `mobile.aiDraft.*` only (append only; existing keys untouched).
- `packages/ui/src/icons.ts` (Track B): re-export the missing Lucide icons the designs need (`Sparkles`, `Lock`, `ChevronDown`, `Square`).
- Design pages exported into `apps/mobile-citizen/design/` with `INDEX.md` (P0).

### 1.4 Out of scope

See §2.2.

## 2. Goals and Non-Goals

### 2.1 Goals

1. Build and test every S8 citizen screen against the published contract on Prism, without waiting for Track A's backend.
2. Match designs ar 08/09/10 and en 24/25/26 (PDF pages) and the AI card on `01-home`, in ar RTL and en LTR, light and dark.
3. Keep the voice recording's local lifetime as short as possible and prove deletion on every path with tests.
4. Keep the user's text when the assistant is unavailable and hand it to the manual form.
5. Record every contract gap as a question for Track A instead of inventing behaviour.

### 2.2 Non-Goals

- No backend, ai-service, contract, api-types or api-client change (Track A). A needed change is listed in §19 as a request.
- No confidence score, threshold or colour scale in the UI: the contract exposes none (§4.4).
- No transcription on the device, no audio playback before sending (no design), no audio kept for a retry.
- No realtime (S6 gaps stay open), no chat (S9), no area alerts card (S10).
- No real-API claim from a Prism run. No NFR-003 measurement until Track A is ready.
- No change to the state or documentation of S6 or S7.

## 3. Existing App Architecture

Checked on 2026-12-08 at `632f8ba` (`main` = `origin/main`).

### 3.1 Repository, sync and CI

- `git fetch` brought nothing new: local `632f8bac0673952438293fe48ff7c8e6075b331f` = `origin/main`, 0 ahead / 0 behind, clean tree.
- The 4 Track A commits named by the SessionStart notice (`4f9c096`, `06a7b04`, `235ec08`, `14bb589`) were already analysed by `/sync-track-a` in the "S3 A02 sync" session (progress-mobile, 2026-12-08). No new Track A commit arrived, so `/sync-track-a` was not rerun. Baseline stays `6993f90` (not re-marked: S3 real-API evidence is still pending).
- CI on `632f8ba`: workflow **CI** (the only workflow, `.github/workflows/ci.yml`), run `48100862101`, event push, `completed / success`. Jobs: API (Pint, Larastan, Pest, schema drift) success; Secret scan success; JS (lint, typecheck, test, contract, builds) success; AI service (ruff, mypy, pytest, OpenAPI snapshot) success.

### 3.2 mobile-citizen structure and patterns reused

| Area | Today | Reuse in S8 |
|---|---|---|
| Routing | Expo Router; `app/` route files only render a screen; `(tabs)` = Home, My reports, Account; stack routes `reports/new`, `reports/[id]`, `sos/*`, `notifications` | New stack routes `app/ai-draft/index.tsx`, `app/ai-draft/voice.tsx`, `app/ai-draft/[id].tsx` (Proposed) |
| Feature layout | `src/features/<feature>/{api,components,hooks,screens,schemas}` + `index.ts` public surface (ESLint boundaries) | `src/features/ai-draft/*`; imports from `reports` only through `reports/index.ts` |
| Server state | TanStack Query; `reports.api.ts` uses `api.request` (typed) and `api.http.post` for multipart with upload progress | Same: `aiDrafts.api.ts` with typed `api.request` for 5 JSON operations and `api.http.post` for the audio multipart |
| Client/UI state | Zustand for theme/language only | No server data in Zustand. Draft data lives in the TanStack cache; typed text in component/route state |
| Errors | `ApiError {status, code, message, request_id, errors, retryAfterSeconds}`; `lib/messages.ts`; i18n `errors.*` already has `ai_component_unavailable` and `report_type_required` | Same mapping; new screen copy under `mobile.aiDraft.*` |
| Home | `src/components/HomeScreen.tsx`: `EntryCard` (stacked and `row` variants), SOS banner, security card, manual card, active report card. Header comment already reserves the AI card for S8 | Add one `row` `EntryCard` between the security card and the manual card |
| Manual form | `reports/screens/NewReportScreen.tsx` (RHF + Zod), reads `focus` param, `useReportTypes` (`purpose=manual_report`, SOS excluded, D-25), `LocationField`, `AnonymousField` | Fallback target; review screen reuses the type list and the location/anonymous patterns |
| Audio | `src/services/audio.ts` (`useVoiceRecorder`, `deleteRecording`, `readAudioFileDurationMs`, permissions); `reports/attachment-limits.ts` (`ATTACHMENT_LIMITS.audio`, `VOICE_NOTE_AUTO_STOP_MS = 59_000`); `useMicrophoneAccess` (explanation before the system prompt) | Reused unchanged where possible (§5); one small additive change proposed (checked delete, §6.4) |
| Location | `src/services/location.ts` (`getCurrentPosition`, `getLastKnownPosition`, permissions) | Device point for `confirmAiDraft.location` |
| Tests | Jest + RNTL, `test/setup.ts` mocks `expo-audio`, `expo-file-system`, `expo-location`, `expo-image-picker`; opt-in Prism smoke tests (`*.prism.test.ts`, `PRISM_URL`, node environment); live tests opt-in (`real-api.ui.test.tsx`) | Same patterns (§15) |
| Format | `lib/format.ts` `formatDuration` → `m:ss` (floor, never rounds up) | Design shows `00:14`: add a display-only `mm:ss` helper (Proposed) |

### 3.3 API client facts that shape S8

- Default client timeout is **30 s** (`packages/api-client/src/client.ts`). Per-request `config.timeout` and `config.signal` are supported by `api.request` and `api.http`. The audio pipeline is "expected to complete within 2 minutes" (contract) and the backend uses `/transcribe` 90 s and `/extract` 30 s with 1 retry (`apps/api/CLAUDE.md`). The text pipeline can therefore exceed 30 s too. S8 sets per-request timeouts (values in §17, pending S8-G5).
- `ApiError` does **not** carry the contract's `fallback` field. S8 detects the fallback case by `status === 503 && code === 'ai_component_unavailable'` (§13). Exposing `fallback` is an optional Track A request (S8-G6).
- The shared client replays a request once after a 401 refresh. For the audio upload this re-reads the file, so the file must exist until the whole call settles (§6.3).

### 3.4 S6 and S7 (unchanged by this plan)

- **S6 mobile: suspended at P3.** Open: RT-G1, RT-G2, RT-G3, RT-G4, RT-G5, N-G1..N-G3, N-G5..N-G7. P4–P6 not started.
- **S7 mobile: P8a partial.** P5b (S7-G1), P6 (N-G4 open), P7 (realtime), P8b not done; device rechecks listed in progress-mobile still open; S7-G1..G9 open.
- S8 does not depend on any of them: it uses REST only, and no S8 screen needs realtime. Nothing in S6/S7 is closed or re-labelled here.

## 4. OpenAPI Operations Analysis

Source: `docs/api/openapi.yaml` v1.0 (paths lines 2032–2330, schemas 5585–5695). All six: tag "AI-Assisted Reporting", Bearer JWT, `x-required-roles: [Citizen]`, `x-required-permissions: []`. CONTRACT_NOTES_TRACK_B: everything under `/me/ai-drafts` is **contract only** (no backend); `ai_component_unavailable` and `report_type_required` are "no (S8)" in the backend-emits column.

### 4.1 Operation table

| Operation | Method / path | Request | Success | Errors | Track A dependency |
|---|---|---|---|---|---|
| `createAiDraftFromText` | POST `/me/ai-drafts/text` | JSON `CreateAiTextDraftRequest`: `input_text` string **required**, `minLength 1` (no max); `is_anonymous` boolean, default false; `additionalProperties: false` | 201 `AiDraft` (`input_mode = text`, status `pending_review`) | 400, 401, 403, 422, 429, 500, **503** `ai_component_unavailable` + `fallback: manual_report` (no draft stored, D-17) | Backend + AI extraction; Prism returns generated data (S8-G1) |
| `createAiDraftFromAudio` | POST `/me/ai-drafts/audio` | multipart `CreateAiAudioDraftRequest`: `audio` binary **required**; `is_anonymous` boolean default false. **No MIME, size or duration constraint and no 413 in the contract** | 201 `AiDraft` (`input_mode = voice`, `input_text` = transcript) | 400, 401, 403, 422, 429, 500, **503** (transcription failure) | Backend + STT + extraction; audio limits undocumented (S8-G2); multipart Boolean encoding unspecified (S8-G7) |
| `getAiDraft` | GET `/me/ai-drafts/{draftId}` | path `draftId` uuid | 200 `AiDraft` | 401, 403, **404** (not the caller's or not found) | Backend; 404 after the 7-day purge (S8-G8) |
| `updateAiDraft` | PATCH `/me/ai-drafts/{draftId}` | JSON `UpdateAiDraftRequest` (`minProperties 1`, `additionalProperties: false`): `extracted_type_id` int, `extracted_severity` `SeverityLevel`, `extracted_location_text` string ≤ 255, `extracted_description` string, `is_anonymous` boolean | 200 `AiDraft`, status → `edited` | 400, 401, 403, 404, **409** (confirmed or cancelled draft), **422** (incl. SOS type, D-25) | Backend; 409 `code` not documented (S8-G3) |
| `cancelAiDraft` | POST `/me/ai-drafts/{draftId}/cancel` | no body | 200 `AiDraft` (`cancelled`); cancelling a cancelled draft → 200 | 401, 403, 404, **409** (confirmed draft) | Backend |
| `confirmAiDraft` | POST `/me/ai-drafts/{draftId}/confirm` | JSON `ConfirmAiDraftRequest`, **requestBody required**: optional `location` `GeoPoint` (lat −90..90, lng −180..180). `additionalProperties: false` | **201** `ConfirmAiDraftResponse {draft, report: CitizenReport}`; **200** same body when already confirmed (idempotent, nothing created) | 400, 401, 403, 404, **409** (cancelled draft), **422** `report_type_required`, 429 | Backend; Prism needs a body (`{}`), see §4.5 |

### 4.2 `AiDraft` (response of five operations)

Required: `id` (uuid), `input_mode` (`text` \| `voice`), `status` (`ExtractionStatus`), `is_anonymous` (boolean), `created_at` (date-time).
Optional / nullable: `input_text` (typed text or transcript), `extracted_type` (`ReportTypeRef {id, category, name}` \| null), `extracted_severity` (`low|medium|high|critical` \| null), `extracted_location_text` (string \| null), `extracted_description` (string \| null), `report_id` (uuid \| null, "populated only after explicit confirmation"), `confirmed_at` (\| null).
Not present: no audio reference, no user identifier, **no confidence**, no device point, no expiry time.

### 4.3 Draft lifecycle (`STATE_TRANSITIONS.md` §3)

`[*] → pending_review` (create text/audio) · `pending_review → edited`, `edited → edited` (update) · `pending_review|edited → confirmed` (confirm) · `pending_review|edited → cancelled` (cancel). Edits and cancellation of a confirmed draft → 409; confirming a cancelled draft → 409; confirm and cancel are idempotent. A draft is never a report; `reports` is written only by `confirmAiDraft` (`source = ai_bot`, status `received`, `is_anonymous` copied).

Client consequences (Proposed): the review screen is editable only for `pending_review` and `edited`. A `confirmed` draft opens the report (`report_id`); a `cancelled` draft shows a neutral "This draft was discarded" state with a link home.

### 4.4 Confidence

- **Confirmed:** no confidence field exists in `AiDraft`, `OperationsAiExtraction`, the ERD (`ai_extractions`) or the SRS. Root CLAUDE.md H5: "Low confidence returns null; Laravel owns label→`report_types.id` mapping". `apps/api/CLAUDE.md`: thresholds type 0.60, severity 0.50 (backend-internal); slugs `security`, `infrastructure`, `natural_disaster` map to null.
- **Consequence:** on mobile, "low confidence" can only mean **a null extracted field**. The UI shows such a field as "Not determined" with a prompt to choose, never a guessed value, score or colour. No design shows a confidence indicator (pages 08/24 and 10/26). The meaning of null is S8-G4 (Needs Confirmation).

### 4.5 What Prism returns today (probed 2026-12-08 on a temporary Prism, port 4019, `--errors`, then stopped)

| Probe | Result | Note |
|---|---|---|
| text 201 | `AiDraft` with placeholder values: `input_text: "string"`, `extracted_type {id: 0, …"string"}`, `extracted_severity: "low"`, `status: pending_review`, **`report_id` and `confirmed_at` filled**, `is_anonymous: true` | No examples in the contract → schema-generated data that contradicts the lifecycle (S8-G1) |
| text `input_text: ""` | 422 `validation_failed` (generic `close_reason` example body) | Request validation works; error body is the shared example |
| `Prefer: code=503` (text, audio) | 503 `{code: ai_component_unavailable, message, fallback: manual_report, request_id}` | Fallback path testable on Prism |
| audio with a file part | 201 (same generated body, `input_mode: text`) | Voice-specific fields are not reflected |
| audio without `audio` | 422 | Required part validated |
| get / patch / cancel | 200; PATCH `{}` → 422 (`minProperties`) | — |
| confirm with `{location}` | 201; `draft.status: pending_review`, `report.source: "sos"` | Inconsistent placeholder data (S8-G1) |
| confirm with **no body** | **422** | requestBody is `required: true`: the client always sends `{}` at least (S8-G9) |
| `Prefer: code=409` / `code=422` on confirm | 409 `invalid_state_transition` (report example text); 422 generic | No draft-specific 409/422 examples (S8-G1, S8-G3) |

## 5. Audio Configuration and Lifecycle

### 5.1 Configuration found

| Item | Value | Source |
|---|---|---|
| Expo SDK | `expo ~57.0.34` | `apps/mobile-citizen/package.json` |
| Recorder | `expo-audio ~57.0.5` (owner-approved 2026-12-04, VERSIONS.md) | package.json, `docs/engineering/VERSIONS.md` |
| File system | `expo-file-system ~57.0.7` (`File` API: `exists`, `size`, `delete`) | package.json, `services/audio.ts` |
| Plugin | `expo-audio` with `microphonePermission` text, `enableBackgroundPlayback: false`, `enableBackgroundRecording: false`; `expo-image-picker` also declares `microphonePermission` | `app.json` |
| Format | `RecordingPresets.HIGH_QUALITY` = AAC in MPEG-4 (`.m4a`, `audio/mp4`), ~1 MB/min | `services/audio.ts` |
| Location of the file | Recorder-chosen app cache (`cache/Audio` on Android, emulator-verified in S3) | progress-mobile 2026-12-08 |
| Duration | Finalized file read by `readAudioFileDurationMs` (player load, never played, 3 s timeout, fallback to the recorder measurement) | `services/audio.ts` |
| Size | `File.size` after stop | `services/audio.ts` |
| Caps | `ATTACHMENT_LIMITS.audio`: `audio/mp4|audio/mpeg|audio/wav`, 5 MB, `maxDurationMs 60_000` (strict, no rounding); `VOICE_NOTE_AUTO_STOP_MS = 59_000`; native `forDuration` + JS timer both at 59 s | `reports/attachment-limits.ts` |
| Permissions | `getMicrophonePermission` / `requestMicrophonePermission` → `granted|undetermined|denied|blocked`; localized explanation before the system prompt; settings link when blocked | `services/audio.ts`, `reports/hooks/useMicrophoneAccess.ts` |
| Background | Leaving the app while recording ends the note (`interrupted`) and keeps what was recorded | `services/audio.ts` |
| Verification so far | S3 voice note: Jest + Android emulator (Pixel_8, API 37) verified; **not** verified on a physical phone or iOS | progress-mobile 2026-12-08 |
| Upload | RN `FormData` file descriptor `{uri, name, type}` through `api.http.post` (no copy, no base64) | `reports/api/reports.api.ts` |

### 5.2 Lifecycle of the S8 recording (Proposed)

1. The voice screen opens from the assistant screen's mic button.
2. Microphone permission: `granted` → step 3; `undetermined` → localized explanation, then the system prompt; `denied`/`blocked` → localized message with a settings link, no recorder, no file.
3. Recording starts (`useVoiceRecorder({ maxMs: VOICE_NOTE_AUTO_STOP_MS })`). The timer and waveform show progress.
4. The recording ends by: Stop (user) → step 5; 59 s cap → step 5 with a "stopped at 59 seconds" notice; app backgrounded (`interrupted`) → step 5 is **not** automatic: the finished file waits on screen for Stop/Send or Delete (Proposed, Q5); Delete → file deleted, back to the assistant; screen left/unmounted → file deleted; recorder error → file deleted, localized error.
5. Validation of the finalized file: non-empty; `durationMs ≤ 60_000` (file duration, strict); `size ≤ 5 MB`; MIME `audio/mp4`. A refused file is deleted at once and never uploaded.
6. Upload: `createAiDraftFromAudio` with the file descriptor, per-request timeout (§17), upload progress, then a "processing" state until the response.
7. The call settles (201, any error, timeout, abort, including the one replay after a 401 refresh) → the file is deleted in `finally`. Nothing keeps a copy.
8. 201 → the draft is put in the TanStack cache; next screen per Q2. 503 `ai_component_unavailable` → manual fallback (§13.2). Other errors → localized message; the citizen must record again (no retry with the deleted file).

## 6. Audio Limits and Immediate Deletion Policy

### 6.1 Limits (owner requirement for S8)

| Limit | Value | Enforcement (client) | Contract |
|---|---|---|---|
| Auto-stop | 59 s | Native `forDuration: 59` + JS timer at 59,000 ms (existing) | — |
| Max duration | 60,000 ms, strict | File duration checked after stop; > 60,000 ms → refused + deleted | **Not documented for this operation** (D-24 covers report attachments only) → S8-G2 |
| Max size | 5 MB (5 × 1024 × 1024 bytes, as `ATTACHMENT_LIMITS`) | `File.size` checked; over → refused + deleted | Not documented → S8-G2 |
| Format | `audio/mp4` (.m4a) from the recorder | Fixed by the preset | Not documented → S8-G2 |
| Send blocked when invalid | Stop/Send disabled until a valid file exists; the request is built only from a validated, existing file | Unit + component tests | — |

Server stays authoritative. A 422 from the server on `audio` shows the localized field message (or the generic one) and the recording is already deleted.

### 6.2 What "immediate deletion" means

- **Design 09/25:** the bottom note says the recording is deleted as soon as it is transcribed and never stored, and identity is not sent. That matches the **server** behaviour in the contract ("audio deleted immediately after transcription (also on failure)", FR-018, NFR-015). The trash button is the citizen's way to throw the recording away before it is sent.
- **Project rules for the device (Confirmed):** mobile-citizen CLAUDE.md "Delete local audio file after upload (H2)" and "Don't keep a voice recording after upload/confirm or on failure/cancel (H2): `services/audio` owns recording and guaranteed deletion."
- **Policy (Proposed, consistent with both):** the local file lives only from "recording started" to "the upload call settled" or "the citizen deleted it", whichever comes first. There is no retention period on the device and no retry copy.

### 6.3 Deletion points

| # | Trigger | When the file is deleted | Already implemented in `services/audio`? |
|---|---|---|---|
| D1 | Trash pressed while recording | After the native stop resolves (`cancel`) | Yes (`cancel` → `discard`) |
| D2 | Trash pressed on a finished, unsent file | At once | New in `ai-draft` (calls the delete helper) |
| D3 | Screen left / unmounted while recording or before send | Unmount cleanup | Yes for recording; new for the "finished, not sent" state |
| D4 | Recorder error, empty file, start failure | At once | Yes (`fail`) |
| D5 | Refused by limits (duration, size, MIME) | At once, before any request | New in `ai-draft` (same as `addRecording` in reports) |
| D6 | Upload call settled: 201, 4xx, 5xx, 503, network error, timeout, abort | In `finally` of the API call, after the promise settles (never while Axios may still read the file, including the 401 replay) | New in `ai-draft` |
| D7 | App killed during upload | Not reachable by JS; the file stays in the OS cache | Risk R4 (§19); optional startup sweep needs Q16 |

### 6.4 Deletion failure

- Today `deleteRecording` swallows errors and returns nothing. S8 needs to know the result so it never claims success it does not have.
- **Proposed (Track B, additive):** a `deleteRecordingChecked(uri): boolean` in `services/audio.ts` (true when the file no longer exists afterwards). The existing `deleteRecording` keeps its behaviour for S3.
- On `false`: the URI is still dropped from state (it can never be sent again), nothing is logged except a non-sensitive marker in dev, and the UI never shows a "deleted" confirmation. The design has no "deleted" toast, so none is added. A dev-only test asserts the failure path.

### 6.5 No extra copies

The upload streams from the recorder's file URI. No copy to the documents directory, no base64, no caching in TanStack (only the draft JSON is cached), nothing in Zustand, AsyncStorage or SecureStore.

## 7. Design References and Screen Mapping

### 7.1 Which files are the pages

- `apps/mobile-citizen/design/` today holds 01–08 only. Its `INDEX.md` says the AI assistant comes in S8 and that pages were exported from the owner's citizen PDF ("Estijaba (استجابة) — UI UX", 32 pages: Arabic 1–16, English 17–32).
- **The S8 screens are not exported yet.** For this plan, PDF pages 1, 2, 8, 9, 10, 17, 18, 24, 25, 26 were rendered to a scratch folder outside the repo (Windows PDF renderer) and inspected. The repo is unchanged.
- **Numbering finding:** PDF pages 1/17 are **Login** (ar/en) and 2/18 are **Create account**, not home. The home screen with the AI card is the repo's `01-home.ar.png` / `01-home.en.png` (owner mockups, 2026-12-05), which already show the card. Pages 8/24, 9/25, 10/26 are the assistant, voice message and review screens as the brief describes (ar n ↔ en n+16). Q1 asks the owner to confirm.

| Function | Arabic | English | Repo file after P0 (Proposed) | Phase |
|---|---|---|---|---|
| Home AI card | `design/01-home.ar.png` | `design/01-home.en.png` | existing | P1 |
| Assistant, text input, extracted card | PDF p8 | PDF p24 | `design/09-ai-assistant.{ar,en}.png` | P2 |
| Voice message | PDF p9 | PDF p25 | `design/10-voice-message.{ar,en}.png` | P3 |
| Review and edit | PDF p10 | PDF p26 | `design/11-ai-review.{ar,en}.png` | P4 |

### 7.2 Home card (01-home ar / en)

- Position: after the "Security report" / "My area alerts" row and before "Manual report". With area alerts hidden until S10 (S5 owner decision 6), it goes between the full-width security card and the manual card.
- Content: tinted icon tile with a sparkles icon; title "Report with the AI assistant" / «الإبلاغ بالمساعد الذكي»; body "Describe the incident by text or voice" / «صف الحادثة نصاً أو صوتاً»; trailing chevron (left in ar, right in en).
- Same anatomy as the existing manual card → `EntryCard row` with `icon={Sparkles}`. Tokens: `card`, `border`, `surface-tint`, `callout-info-fg` icon, `text-secondary` body (existing). Press → push `/ai-draft`.
- Accessibility: role button, label = title, hint = body (existing pattern).

### 7.3 Assistant screen (p8 / p24)

- Header: back arrow (start side), title "AI assistant" / «المساعد الذكي», subtitle "Report by text or voice" / «إبلاغ نصي أو صوتي». No design for the existing `BackHeader` subtitle → extend locally or add a subtitle prop (P2).
- Message list (top to bottom, content anchored to the bottom):
  1. **Intro bubble** (assistant, start-aligned, `card` surface, border): "Describe what is happening in your own words, by text or voice. I will turn it into a structured report for you to review before sending."
  2. **User bubble** (end-aligned, `primary` background, `primary-foreground` text, `body-lg`) with the sent text and the send time (`22:41`, device time, LTR-isolated digits).
  3. **Result bubble** (assistant): "I extracted the report details from your description. Nothing is sent until you confirm." containing the **extracted-data card** (`surface-raised`/muted inner card): type name (bold), severity badge "Severity: Critical" / «الخطورة: حرجة» (badge carries the text, so not colour-only), location row with a pin icon and `extracted_location_text`, primary button "Review the report before sending" / «مراجعة البلاغ قبل الإرسال».
- Footer: lock icon + "Your identity is never sent to the AI assistant; only the description text is processed." Composer: mic button (start side, tinted square), text field "Describe the incident" / «اكتب وصف الحادثة», circular send button (end side, `primary`).
- RTL: the whole layout mirrors (assistant bubbles on the right in ar, user bubble on the left; mic on the right, send on the left). The send icon and back arrow mirror; digits and times do not.
- The extracted card shows type, severity and location only. The description appears on review.
- **No design:** sending/loading state, error state, null type or severity, null location, voice transcript bubble, 429. These are built from the same bubble styles and marked "no design, needs review".

### 7.4 Voice message screen (p9 / p25)

- Header: back arrow + "Voice message" / «رسالة صوتية».
- "● Recording" / «جارٍ التسجيل» label (`recording-fg`, dot + text, not colour-only), timer `00:14` (`display-timer`, 64/700 Inter tabular, never mirrored), hint "Say what kind of incident it is, where it is and what you can see now."
- Waveform bars: `waveform-active` for the elapsed part, `waveform-idle` for the rest (tokens §5.11). "Waveforms never mirror" (DESIGN_TOKENS).
- Controls: 96 px round stop button (`record-button`, white square icon, `record-button-ring` 10 px halo) and a round outlined **trash** button beside it (start side: left in en, right in ar). Caption "Tap to stop and turn the message into a report" → Stop also sends.
- Bottom note card with a lock: "The recording is deleted as soon as it is transcribed and is never stored. Your identity is not sent to the AI assistant."
- **No design:** permission explanation/blocked, starting, auto-stop notice, processing/uploading, refused file, error, interrupted state. Existing S3 recorder strings and patterns are reused where they fit; new ones are "no design, needs review".

### 7.5 Review screen (p10 / p26)

- Header: back arrow + "Review report" / «مراجعة البلاغ».
- Info banner (`callout-info-*`, sparkles icon): "**Draft from your voice message.** Edit any field. No report is created until you confirm." The text-mode wording has no design → a parallel string "Draft from your description." (Proposed, needs review).
- Fields in order: **Incident type** select showing "Fire · Civil emergencies" (`name · category`) with a chevron; **Estimated severity** four chips Low / Medium / High / Critical, the selected one filled (critical = destructive surface) **with a check icon** (not colour-only); **Location description** single-line input; **Incident description** multi-line input with scroll.
- Location line: pin + "Your device location is attached on confirmation · 33.5024, 36.2493" (coordinates LTR-isolated, as fixed in S7 for field: LRI…PDI).
- "Hide my identity" card with an eye-off icon, subtitle "Staff will see you as 'Anonymous Reporter'." and a switch (off in both pages).
- Bottom: primary "✓ Confirm and send report" / «تأكيد وإرسال البلاغ»; destructive text button "Discard draft" / «إلغاء المسودة».
- **No design:** loading the draft, null type/severity ("not determined"), location unavailable/denied, saving/confirming spinners, 409/404/422 states, the type picker sheet itself, the discard confirmation.

### 7.6 Arabic ↔ English comparison

| Function | Arabic | English | RTL/LTR notes | Shared components |
|---|---|---|---|---|
| Home AI card | 01-home.ar | 01-home.en | Chevron left in ar, right in en; icon tile at start | `EntryCard row` |
| Assistant | p8 | p24 | Bubbles and composer mirror; time `22:41` stays LTR; back arrow → in ar | `ChatBubble`, `ExtractedDraftCard`, `Composer`, `SeverityBadge` (reuse `my-reports` badge if its look matches) |
| Voice | p9 | p25 | Trash on the right in ar, left in en; timer and waveform never mirror | `RecordingTimer`, `Waveform`, `RecordControls`, `PrivacyNote` |
| Review | p10 | p26 | Severity chips run right-to-left in ar (Low at the right); switch mirrors; coordinates isolated LTR | `TypeSelect`, `SeverityChips` (`ChoiceGroup`/`SegmentedControl` from `packages/ui` if they fit), `AnonymousField`-style card, `PrivacyNote` |

Real differences found: none functional. Copy differs naturally (e.g. ar subtitle «تظهر للمشغل والوحدة كـ «مبلّغ مجهول»» names operator and unit; en says "Staff"). Translations stay idiomatic, not literal.

## 8. P0 — Foundation, API Analysis and Test Setup

1. **Goal:** everything later phases need, with no user-visible change: design pages in the repo, the typed API module, Prism and Jest scaffolding, i18n keys skeleton, icons, the audio helper decision, and the Track A questions sent.
2. **Functional scope:** export pages; `aiDrafts.api.ts` (six wrappers); `isAiUnavailable(error)` helper; draft fixtures; Prism smoke test; `deleteRecordingChecked` (if Q16/§6.4 approved); `mobile.aiDraft.*` keys used in P1–P5 (can also be added per phase); four icons.
3. **Screens/components:** none.
4. **Design pages:** export PDF p8/p24, p9/p25, p10/p26 at 1x to `design/09-ai-assistant`, `10-voice-message`, `11-ai-review` (`.ar/.en.png`); update `design/INDEX.md` (rows 09–11 and the PDF page numbers, plus the note that PDF p1/17 are login).
5. **API operations:** all six (wrappers only).
6. **Files expected:** `apps/mobile-citizen/design/{09,10,11}-*.{ar,en}.png`, `apps/mobile-citizen/design/INDEX.md`, `src/features/ai-draft/api/aiDrafts.api.ts`, `src/features/ai-draft/errors.ts`, `src/features/ai-draft/index.ts`, `src/services/audio.ts` (additive), `packages/ui/src/icons.ts`, `packages/i18n/src/locales/{ar,en}.ts` (`mobile.aiDraft` only), `test/ai-drafts.prism.test.ts`, `test/ai-draft-api.test.ts`, `test/fixtures.tsx` (draft fixtures), `test/setup.ts` (only if a mock gap appears).
7. **Track A dependencies:** none blocking. S8-G1..G9 are sent (after owner approval).
8. **Prism:** smoke for each operation (201/200 shapes, `Prefer: code=503`, PATCH `{}` → 422, confirm with `{}`). Assertions are on shapes and codes only, never on placeholder values.
9. **Jest:** API module unit tests with a mocked client: correct method/path/body; multipart field name `audio` with `{uri, name, type: 'audio/mp4'}`; per-request timeout passed; confirm always sends an object; `isAiUnavailable` true only for 503 + `ai_component_unavailable` (false for 503 with another code, 500, network). `deleteRecordingChecked` true/false.
10. **Errors/edges:** generated Prism data must not drive logic in tests (fixtures instead).
11. **Acceptance:** design files and INDEX present; typecheck, ESLint, Prettier, Jest green; Prism smoke passes with `PRISM_URL`; traceability script green.
12. **Risks/questions:** Q1 (page mapping), S8-G1 (Prism examples).
13. **Done when:** owner approved this plan; files above committed in Track B paths; gates green; progress entry added.

## 9. P1 — Home AI Assistant Card and Navigation

1. **Goal:** the home entry and a reachable assistant route.
2. **Scope:** AI `EntryCard` on home; `app/ai-draft/index.tsx` rendering the assistant screen shell (header, intro bubble, privacy line, disabled composer until P2); back navigation.
3. **Screens/components:** `HomeScreen` (one card), `AssistantScreen` shell, `ChatBubble` (assistant variant).
4. **Design:** `01-home.ar/en`; header and intro bubble from p8/p24.
5. **API:** none.
6. **Files:** `src/components/HomeScreen.tsx`, `app/ai-draft/_layout.tsx` (only if the stack needs options), `app/ai-draft/index.tsx`, `src/features/ai-draft/screens/AssistantScreen.tsx`, `src/features/ai-draft/components/ChatBubble.tsx`, `src/features/ai-draft/index.ts`, `packages/i18n` (`mobile.aiDraft.home.*`, `mobile.aiDraft.assistant.title|subtitle|intro|privacy`), `test/home.test.tsx`, `test/ai-assistant.test.tsx`.
7. **Track A:** none.
8. **Prism:** not needed.
9. **Jest:** "FR-013 home shows the AI assistant card between the security and manual cards (ar/en)"; "FR-013 pressing the AI card pushes /ai-draft"; existing home tests (SOS, security, manual, active report, bell) still pass; card accessible name/hint; RTL chevron direction.
10. **Edges:** area alerts card absent (S10) → layout as decided in S5; dark mode tokens.
11. **Acceptance:** card text and order match 01-home in ar and en; navigation works; no network call added to home.
12. **Risks:** none significant.
13. **Done when:** tests green, gates green, emulator screenshot ar/en light/dark compared with 01-home (differences listed in progress).

## 10. P2 — AI Assistant Text Input and Extracted Data

1. **Goal:** send a description and show the extracted draft.
2. **Scope:** composer state (trimmed non-empty to enable send; no max length in the contract), send via `createAiDraftFromText` with per-request timeout; user bubble added at send time; "assistant is working" bubble; double-send blocked while pending; on 201 cache the draft (`['ai-draft', id]`) and show the result bubble + extracted card; card button → `/ai-draft/[id]`; error handling; P5 hooks for 503.
3. **Screens/components:** `AssistantScreen`, `Composer`, `ChatBubble` (user/assistant/pending/error), `ExtractedDraftCard`, `useCreateTextDraft`.
4. **Design:** p8 / p24.
5. **API:** `createAiDraftFromText`. (`is_anonymous` not sent here; chosen on review, Proposed.)
6. **Files:** `src/features/ai-draft/{screens/AssistantScreen.tsx, components/Composer.tsx, components/ExtractedDraftCard.tsx, components/ChatBubble.tsx, hooks/useCreateTextDraft.ts, schemas/assistant.schema.ts}`, `src/lib/format.ts` (time display if not already there), `packages/i18n` (`mobile.aiDraft.assistant.*`, `mobile.aiDraft.card.*`), `packages/ui/src/icons.ts` (if not done in P0), `test/ai-assistant.test.tsx`, `test/ai-drafts.prism.test.ts`.
7. **Track A:** backend + AI (Real API Deferred); S8-G1 examples, S8-G5 timeout.
8. **Prism:** 201 shape; `Prefer: code=503`; 422 with whitespace-only text is blocked client-side, so 422 is tested with a mocked client.
9. **Jest:** "FR-013 sends the typed text once and shows it as the user bubble"; "FR-015 shows type, severity label and location from the draft"; "FR-015 null type/severity/location show 'Not determined' (S8-G4)"; "FR-013 send is disabled while pending and for blank text"; "FR-017 no report is created: the card only navigates to review"; "NFR-014 the request body holds only input_text"; 422/429/401/network/500 messages; text kept in the composer on any error; ar/en and RTL alignment; the user bubble shows the original text, the card shows extracted values only.
10. **Edges:** very long text (scrolling); keyboard avoiding; leaving the screen while pending (request aborted with `signal`, no navigation afterwards); server returns `confirmed`/`cancelled` (not expected on create; treated by status in review).
11. **Acceptance:** with Prism or mocks, a description produces a draft card matching p8/p24; errors keep the text.
12. **Risks/questions:** Q11 (one draft per session), Q12, S8-G4, S8-G5.
13. **Done when:** tests and gates green; Prism smoke for the text path green; screenshots ar/en light/dark compared with p8/p24.

## 11. P3 — Voice Message and Audio Draft Creation

1. **Goal:** record up to 59 s, delete or send, create the voice draft, and prove deletion on every path.
2. **Scope:** mic button → `/ai-draft/voice`; permission flow (reuse `useMicrophoneAccess`); auto-start (Q3); timer `mm:ss`; waveform (Q6); trash (Q4); stop = stop + validate + upload; processing state; limits (§6.1); deletion points D1–D6; result navigation (Q2); 503 → P5; other errors → message + "Record again".
3. **Screens/components:** `VoiceMessageScreen`, `RecordingTimer`, `Waveform`, `RecordControls`, `PrivacyNote`, `useVoiceDraft` (owns the file from `onRecorded` to deletion).
4. **Design:** p9 / p25.
5. **API:** `createAiDraftFromAudio` (multipart part `audio`, `audio/mp4`, name `voice.m4a`; `is_anonymous` not sent, S8-G7).
6. **Files:** `app/ai-draft/voice.tsx`, `src/features/ai-draft/{screens/VoiceMessageScreen.tsx, components/RecordingTimer.tsx, components/Waveform.tsx, components/RecordControls.tsx, components/PrivacyNote.tsx, hooks/useVoiceDraft.ts, voice-limits.ts}`, `src/services/audio.ts` (only the additive helper from P0), `src/lib/format.ts` (`formatTimer` mm:ss, floor), `packages/i18n` (`mobile.aiDraft.voice.*`), `test/ai-voice.test.tsx`, `test/ai-voice-deletion.test.tsx`, `test/ai-drafts.prism.test.ts`.
   Limits are imported from `reports` through its `index.ts` (export `ATTACHMENT_LIMITS`/`VOICE_NOTE_AUTO_STOP_MS`/`checkAttachment` there) instead of duplicating numbers (Proposed).
7. **Track A:** backend + STT (Real API Deferred); S8-G2 (limits/errors), S8-G5 (timeout), S8-G7.
8. **Prism:** multipart 201 with a small file; `Prefer: code=503`; missing part → 422.
9. **Jest:** "FR-014 records and auto-stops at 59,000 ms (nothing at 58,999)"; "FR-014 a 60,000 ms file is sent; a 60,001 ms file is refused and deleted, no request"; "FR-014 a file over 5 MB is refused and deleted, no request"; "FR-018 H2 trash while recording deletes the file and sends nothing"; "FR-018 H2 trash after stop deletes the file"; "FR-018 H2 leaving the screen while recording deletes the file"; "FR-018 H2 file deleted after 201 / 422 / 429 / 500 / 503 / network / timeout" (asserts `File.exists === false` in the mocked file system and the order: request settled → delete); "FR-018 H2 file still present during the 401 refresh replay, deleted after"; "FR-018 a deleted file can never be sent (send disabled, no request)"; "FR-018 delete failure shows no success and the file is never resent"; permission denied/blocked shows the message and creates no file; recorder failure; "NFR-014 the multipart body holds only `audio`"; timer `00:14`, `00:59`; ar/en mirroring of controls; zero files remain after every test (S8 exit criterion, mobile half).
10. **Edges:** app backgrounded while recording (Q5); interruption by a call; double tap on Stop; back pressed during upload (Q15: abort, delete, stay safe); microphone missing → recorder start failure path; 3 s duration-read fallback (existing).
11. **Acceptance:** voice flow matches p9/p25; every deletion point has a passing test; no request is ever built from a refused or deleted file.
12. **Risks/questions:** Q2–Q6, Q15, Q16, R1–R4; device behaviour needs emulator (Android) and, later, iPhone.
13. **Done when:** tests and gates green; Android emulator pass (record, auto-stop, trash, send on Prism, `cache/Audio` empty after each path, as in S3); iOS and physical phone listed as not verified.

## 12. P4 — Draft Review, Editing, Confidence and Confirmation

1. **Goal:** review, edit, confirm or discard a draft.
2. **Scope:** `/ai-draft/[id]` reads the draft from the cache or `getAiDraft`; form (RHF + Zod) prefilled from the draft; type select from `useReportTypes` (manual types, SOS excluded); severity chips; location text ≤ 255; description; hide identity; device location (same permission/consent pattern as the manual form); Confirm = PATCH changed fields (if any) then confirm with `{location?}` (Q9); Discard = confirm dialog then `cancelAiDraft` (Q10); states by `status`; double-tap protection; after confirm → `router.replace('/reports/[id]')` with `report.id` and invalidate `my-reports` queries.
3. **Screens/components:** `DraftReviewScreen`, `DraftInfoBanner`, `TypeSelect` (+ picker sheet, no design), `SeverityChips`, `DeviceLocationLine`, `HideIdentityField` (reuse `reports` `AnonymousField` through `index.ts` if it matches the design), `useDraft`, `useUpdateDraft`, `useConfirmDraft`, `useCancelDraft`.
4. **Design:** p10 / p26.
5. **API:** `getAiDraft`, `updateAiDraft`, `confirmAiDraft`, `cancelAiDraft`; `listReportTypes` (existing).
6. **Files:** `app/ai-draft/[id].tsx`, `src/features/ai-draft/{screens/DraftReviewScreen.tsx, components/*.tsx, hooks/*.ts, schemas/review.schema.ts}`, `src/features/reports/index.ts` (export `useReportTypes`, `AnonymousField` if reused), `packages/i18n` (`mobile.aiDraft.review.*`), `test/ai-review.test.tsx`, `test/ai-drafts.prism.test.ts`.
7. **Track A:** backend (Real API Deferred); S8-G3 (409 code), S8-G4 (null meaning), S8-G8 (404 after purge), S8-G9 (`{}` body).
8. **Prism:** get 200, patch 200, patch `{}` 422, confirm `{}`/`{location}` 201, `Prefer: code=409|422|404`, cancel 200.
9. **Jest:** "FR-016 prefilled from the draft"; "FR-016 PATCH sends only changed fields and never an empty object"; "FR-016 no PATCH when nothing changed"; "FR-009 hide identity is sent as is_anonymous"; "FR-016 SOS type is not offered (D-25)"; "FR-015 null type shows 'Not determined' and Confirm explains that a type is required (422 report_type_required also mapped to the type field)"; "FR-015 null severity: no chip selected, confirm allowed (contract)" (Q8); "FR-017 confirm only on the button, once, with {} or {location}"; "FR-017 201 and 200 both open the report"; "FR-016 discard asks first, then cancels, then leaves"; 409 on update/confirm → refetch + message; 404 → 'draft no longer available' + home; 422 field errors on the right fields; location denied → confirm without location and the line says so; coordinates isolated LTR; `confirmed` draft → report link; `cancelled` draft → read-only notice; ar/en.
10. **Edges:** confirm pressed during PATCH; PATCH succeeds but confirm fails (the draft is `edited`; retry keeps edits); network loss; very long description; the report type of the draft missing from the manual list (show its name read-only until changed, Proposed).
11. **Acceptance:** the citizen can review, edit, confirm or discard; low confidence (null) is shown honestly; no report is created without the button.
12. **Risks/questions:** Q8–Q10, Q14, S8-G3, S8-G4.
13. **Done when:** tests and gates green; Prism pass; screenshots ar/en light/dark compared with p10/p26.

## 13. P5 — Manual Fallback, Prism/Jest and Readiness

### 13.1 Goal and scope

Manual fallback on 503 `ai_component_unavailable`; full-flow tests; Prism closure pass; readiness checklist for real-API validation.

### 13.2 Fallback rules

1. Trigger only when `error.status === 503 && error.code === 'ai_component_unavailable'` (`isAiUnavailable`). Any other 503 or 5xx shows the generic error and stays on the screen.
2. **Text:** the typed text stays in the composer (never cleared on error). The app navigates with `router.replace` to `/reports/new` with a `description` route param (Q12) and shows `errors.ai_component_unavailable` ("The assistant is unavailable right now. You can submit a manual report."). `NewReportScreen` uses the param as the description default value once, at mount; the type step still comes first.
3. Remounts: the value comes from the route params, so it survives re-renders and remounts of the form. It is not persisted to storage and not logged.
4. **Voice:** the transcript does not exist on 503 (transcription failed or extraction failed; the contract returns no draft). The file is already deleted (D6). The app opens the manual form empty with the same message. The recording is **not** attached as a voice note and not converted (H2, design note).
5. Nothing from a draft (id, extracted values) or a recording state reaches the manual form.
6. 429 is not a fallback trigger: localized "too many requests" with the `Retry-After` wait; a secondary "Write a manual report" link is Proposed (Q14).

### 13.3 Files

`src/features/ai-draft/{hooks/useCreateTextDraft.ts, hooks/useVoiceDraft.ts, errors.ts}`, `src/features/reports/screens/NewReportScreen.tsx` (read `description` param), `packages/i18n` (`mobile.aiDraft.fallback.*` if a banner is approved), `test/ai-fallback.test.tsx`, `test/ai-flow.test.tsx`, `test/ai-drafts.prism.test.ts`, `test/reports.test.tsx` (prefill case).

### 13.4 Tests

- "NFR-020 FR-014 text 503 ai_component_unavailable opens the manual form with the typed text as the description (ar/en)"; "NFR-020 the prefill survives a remount"; "NFR-020 a 503 with another code does not fall back"; "NFR-020 voice 503 opens an empty manual form, no voice note attached, no file left"; "NFR-020 no draft data reaches the manual form".
- Full flows (mocked client, then Prism): home → assistant → text → card → review → edit → confirm → report detail; home → assistant → voice → (Q2) → review → discard → home; 429 with `Retry-After`; network error; duplicate taps on send, stop, confirm, discard; ar and en.
- Zero-audio sweep: after the voice suites, the mocked cache holds no file.

### 13.5 Acceptance and done

All Prism/Jest work above green; gates green; Android emulator pass on Prism for the four screens (ar/en, light/dark) with differences listed; readiness checklist (§16) written into progress; real-API and NFR-003 explicitly **not** claimed.

## 14. Track A Dependency Matrix

| Feature | API operation | Contract complete? | Prism | Track A dependency | Real API deferred | Decision |
|---|---|---|---|---|---|---|
| Home card + navigation | — | n/a | n/a | none | no | **Prism-Ready** (no API) |
| Text draft creation | `createAiDraftFromText` | Yes for shape and errors; no examples; timeout not stated | 201 generated, 503 via `Prefer` | backend + AI; S8-G1, S8-G5 | yes | **Prism-Ready with Limitations** |
| Extracted card | (response of create) | Yes (nullable fields); no confidence | generated values | S8-G1, S8-G4 | yes | **Prism-Ready with Limitations** |
| Voice draft creation | `createAiDraftFromAudio` | Shape yes; **file limits/MIME/413 and Boolean encoding missing** | 201 generated, 503 via `Prefer`, 422 on missing part | backend + STT; S8-G2, S8-G5, S8-G7 | yes | **Prism-Ready with Limitations**; limits **Track A Contract Gap** |
| Local limits, deletion | — | owner rule + H2 | n/a | none | device checks | **Prism-Ready** (Jest + emulator) |
| Load draft | `getAiDraft` | Yes; purge 404 implied | 200 generated | S8-G8 | yes | **Prism-Ready** |
| Edit draft | `updateAiDraft` | Yes; 409 code not stated | 200, 422 on `{}` | S8-G3 | yes | **Prism-Ready with Limitations** |
| Low confidence display | (null fields) | No confidence field by design | no null examples | S8-G4 | yes | **Needs Confirmation** |
| Confirm | `confirmAiDraft` | Yes (201/200, 409, 422 `report_type_required`); body required | 201 (needs `{}`), 409/422 via `Prefer` | S8-G1, S8-G3, S8-G9 | yes — Prism does not create a report | **Prism-Ready with Limitations** |
| Cancel | `cancelAiDraft` | Yes | 200, 409 via `Prefer` | S8-G3 | yes | **Prism-Ready** |
| Manual fallback 503 | create ops | Yes (`ServiceUnavailable` with `fallback`) | 503 example | S8-G6 (optional) | yes | **Prism-Ready** |
| 429 handling | create ops, confirm | Yes (`TooManyRequests` + `Retry-After`) | via `Prefer: code=429` | — | yes | **Prism-Ready** |
| Live AI, NFR-003, NFR-005 | all | — | — | ai-service + Laravel S8 | **yes** | **Real API Deferred** |

## 15. Prism and Jest Test Strategy

- **Jest (default, always run):** RNTL component and flow tests with the API module mocked or the client stubbed; node-environment unit tests for helpers. Draft fixtures cover `pending_review`, `edited`, `confirmed`, `cancelled`, voice/text, null type/severity/location. Each test name carries FR/NFR IDs (FR-013..FR-018, FR-009, NFR-003 only where the timeout is configured, NFR-011, NFR-014, NFR-015, NFR-020, NFR-022 as in earlier mobile slices) and H2/H5 where relevant.
- **Audio mocks:** the existing `expo-audio` and `expo-file-system` mocks in `test/setup.ts` (recorder status, `createAudioPlayer`, `File.exists/size/delete`). Deletion tests assert both the delete call and `exists === false`, and the order relative to the request promise.
- **Prism (opt-in):** `test/ai-drafts.prism.test.ts` (node env, `PRISM_URL`, same mocked `lib/api` pattern as `reports.prism.test.ts`). It checks shapes, status codes and the 503 body, never placeholder values. `Prefer` headers are passed per call through `config.headers`. Run with `pnpm mock:api` then `PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen test ai-drafts.prism`.
- **Device:** Android emulator with `start:mock` (Prism through `adb reverse`), as in S3/S7. iOS and physical phones are listed as not verified until available.
- **Gates per phase:** `pnpm --filter mobile-citizen typecheck`, `pnpm --filter mobile-citizen test`, ESLint and Prettier on touched Track B paths, `@istigaba/i18n` test when keys change, `@istigaba/ui` typecheck when icons change, `pnpm traceability`.
- **Never:** a Prism pass reported as real integration; tests that depend on Prism's generated values.

## 16. Real API / NFR-003 Deferred Validation

**Deferred until Track A marks the S8 operations Backend + Tested in `CONTRACT_NOTES_TRACK_B.md`:**

- Live `real-api` tests (opt-in, like `real-api.ui.test.tsx`) for: text draft, voice draft, get, update (incl. SOS type 422), cancel (idempotent), confirm (201 then 200 replay, `source = ai_bot`, `is_anonymous` copied), 422 `report_type_required`, 409 on a cancelled draft, 503 with the AI service stopped, 429 after 10/hour.
- **NFR-003:** on an Android device/emulator against Laravel + ai-service, time from "start recording" to "report created" for a set of recordings (short, ~30 s, ~59 s), with the median and worst case under 2 minutes. Recorded with the device, network and model version.
- NFR-005 (85 % accuracy) is a Track A test-plan measurement; mobile only shows the results.
- Server-side zero-audio (FR-018/NFR-015) is proven by Track A tests; mobile proves the device side only.

**Entry conditions:** CONTRACT_NOTES marks the six operations Backend + Tested; S8-G2 and S8-G5 answered; a reachable Laravel + ai-service per `API_ENVIRONMENTS.md`; seeded citizen test account from the project's seed files.

## 17. Error Handling and Edge Cases

| Case | Where | Handling (Proposed) |
|---|---|---|
| 503 `ai_component_unavailable` | text, audio | Fallback (§13.2) |
| 503 other code / 500 | any | Localized generic error; stay; text kept; voice must re-record |
| 401 | any | Shared refresh + one replay; after failure the auth gate signs out |
| 403 | any | `errors.forbidden`; should not happen for a Citizen |
| 404 | get/update/cancel/confirm | "This draft is no longer available" + home (draft purged after 7 days or not owned) |
| 409 | update/cancel/confirm | Refetch the draft; `confirmed` → open report; `cancelled` → notice; message from `errors.*` (code per S8-G3) |
| 422 | text (blank), audio (file), update (fields, SOS type), confirm (`report_type_required`) | Field-level messages where the key maps to a field; else form-level |
| 429 | create, confirm | `rate_limited` with `Retry-After` wait; buttons disabled until then; optional manual link (Q14) |
| Network error / offline | any | Localized network error; nothing queued; voice file deleted |
| Client timeout | text, audio | Per-request timeout: proposed 65 s (text) and 150 s (audio), final values after S8-G5; message says the assistant took too long; the server may still have created a draft (left to the 7-day purge) |
| Double taps | send, stop, confirm, discard | Disabled while pending; mutation guards; confirm is idempotent server-side anyway |
| Leaving during a request | text, audio | `AbortController` signal; no navigation after unmount; voice file deleted |
| Permission denied/blocked | voice | Message + settings link; no file |
| Empty/corrupt recording | voice | Deleted; localized failure; record again |
| Location unavailable | review | Confirm without `location`; the line says the location is not attached (no design) |
| Long texts / dialect | assistant, review | Scrollable; no client truncation (contract has no max except location text 255) |
| Bidi | all | Times, coordinates and digits isolated LTR (S7 `isolateLtr` pattern) |

## 18. Requirement-to-Phase Traceability

| Requirement | Phase | Operation | Screen | Test file (planned) |
|---|---|---|---|---|
| FR-013 | P1, P2 | `createAiDraftFromText` | Home card, Assistant | `home.test.tsx`, `ai-assistant.test.tsx` |
| FR-014 | P3, P5 | `createAiDraftFromAudio` | Voice | `ai-voice.test.tsx`, `ai-fallback.test.tsx` |
| FR-015 | P2, P4 | create ops (response) | Extracted card, Review | `ai-assistant.test.tsx`, `ai-review.test.tsx` |
| FR-016 | P4 | `getAiDraft`, `updateAiDraft`, `cancelAiDraft` | Review | `ai-review.test.tsx` |
| FR-017 | P4 | `confirmAiDraft` | Review | `ai-review.test.tsx`, `ai-flow.test.tsx` |
| FR-018 / NFR-015 / H2 | P0, P3 | `createAiDraftFromAudio` | Voice | `ai-voice-deletion.test.tsx` |
| FR-009 | P4 | `updateAiDraft` (`is_anonymous`) | Review | `ai-review.test.tsx` |
| NFR-014 / H3 | P2, P3 | create ops (bodies) | Assistant, Voice | `ai-assistant.test.tsx`, `ai-voice.test.tsx` |
| NFR-020 | P5 | create ops (503) | Assistant, Voice → Manual form | `ai-fallback.test.tsx`, `reports.test.tsx` |
| NFR-019 | P3 | `createAiDraftFromAudio` | Voice | `ai-voice.test.tsx` |
| NFR-011 | P2–P4 | create ops, confirm (429) | all | `ai-assistant.test.tsx`, `ai-review.test.tsx` |
| NFR-003 | P3 (timeouts), deferred (measurement) | `createAiDraftFromAudio` | Voice | `ai-voice.test.tsx`; live: deferred |
| H5 | P2, P4 | confirm only via button | Assistant, Review | `ai-flow.test.tsx` |
| D-25 | P4 | `updateAiDraft` | Review | `ai-review.test.tsx` |
| Audio limits 59 s / 60,000 ms / 5 MB | P3 | — | Voice | `ai-voice.test.tsx` |
| NFR-022 (devices) + i18n rule (ar/en, RTL) | P1–P5 | — | all | every suite has ar and en cases; emulator pass per phase |
| Contract shapes | P0–P5 | all six | — | `ai-drafts.prism.test.ts` |

## 19. Risks and Open Questions

### 19.1 Track A requests (approved to send 2026-12-08, still open; none blocks P0–P5 on Prism)

| ID | Request | Class |
|---|---|---|
| S8-G1 | Add named examples for the six operations: text draft, voice draft (`input_mode: voice`, transcript), low-confidence draft (null type/severity), edited, cancelled, confirmed (201 and 200 replay with `report_id`, `source: ai_bot`), and draft-specific 409/422/404 examples (`report_type_required`, SOS type, audio validation). Today Prism returns lifecycle-inconsistent placeholder data (§4.5) | Track A Contract Gap |
| S8-G2 | Document the audio limits for `createAiDraftFromAudio` (MIME, max bytes, max duration "without rounding", 413 or 422, error field name). Mobile applies the D-24 voice-note limits (m4a, 5 MB, 60,000 ms) per the owner's S8 rule | Track A Contract Gap |
| S8-G3 | Which `code` does a draft 409 use (update/cancel on confirmed, confirm on cancelled)? `invalid_state_transition` or a draft-specific code? | Track A Contract Gap |
| S8-G4 | Confirm that a null `extracted_type` / `extracted_severity` is the only low-confidence signal and that no confidence value will be exposed to the citizen | Needs Confirmation |
| S8-G5 | Maximum server time for the text and audio operations, so mobile can set per-request timeouts (backend: `/transcribe` 90 s, `/extract` 30 s + 1 retry; client default is 30 s) | Needs Confirmation |
| S8-G6 | Optional: expose the contract's `fallback` field on `ApiError` in `packages/api-client` | Track A (optional) |
| S8-G7 | Multipart encoding of `is_anonymous` on the audio request (`"0"/"1"` as for manual reports, or `true/false`). Mobile does not send it and sets it with `updateAiDraft` | Needs Confirmation |
| S8-G8 | Confirm that a purged (7-day) or foreign draft returns 404 on all four draft operations | Needs Confirmation |
| S8-G9 | Confirm that Laravel accepts `{}` on confirm when no location is sent (the contract makes the body required) | Needs Confirmation |

### 19.2 Owner questions (recommended answer first)

1. **Q1 Design pages:** use repo `01-home` for the card (PDF p1/17 are login) and export PDF p8–10/24–26 as `design/09-ai-assistant`, `10-voice-message`, `11-ai-review` in P0? *Recommended: yes.*
2. **Q2 After a voice draft:** go back to the assistant screen showing the transcript as the user bubble and the extracted card (then Review), or go straight to Review? *Recommended: back to the assistant (the citizen sees what was transcribed; one result view for both modes).*
3. **Q3 Voice start:** start recording as soon as the screen opens (after permission), or show a start button (no design)? *Recommended: auto-start.*
4. **Q4 Trash:** delete and return to the assistant, or stay on the voice screen ready to record again (no design)? *Recommended: return to the assistant.*
5. **Q5 App backgrounded while recording:** keep the finished file on screen for Send or Delete (existing `interrupted` behaviour), or delete it? *Recommended: keep it on screen; it is deleted if the screen is left.*
6. **Q6 Waveform:** elapsed-time progress with the waveform tokens (no new API), or live input level (enables recorder metering)? *Recommended: progress.*
7. **Q7 Timer:** `00:14` (design) with a new display helper, keeping `formatDuration` for S3? *Recommended: yes.*
8. **Q8 Null severity at confirm:** allow (contract only requires a type), or require a choice? *Recommended: allow, with the "Not determined" hint.*
9. **Q9 Saving edits:** one PATCH with the changed fields when Confirm is pressed, or autosave per field? *Recommended: on Confirm.*
10. **Q10 Leaving review:** Back asks "Discard draft?" (yes → `cancelAiDraft`; no → stay); leaving the assistant with an unreviewed draft leaves it to the 7-day purge. *Recommended: yes.*
11. **Q11 Drafts per assistant session:** one draft per visit (composer disabled after extraction; start over via Discard), or allow a new message that replaces the card? *Recommended: one per visit.*
12. **Q12 Fallback hand-off:** `description` route param read once by `NewReportScreen`, or an in-memory (non-persisted) hand-off? *Recommended: route param.*
13. **Q13 Fallback notice:** show the existing `errors.ai_component_unavailable` text as a banner on the manual form, or as an alert before navigating? *Recommended: banner on the form (no design, needs review).*
14. **Q14 429:** add a "Write a manual report" link next to the rate-limit message? *Recommended: yes, as a secondary action (not automatic).*
15. **Q15 Back during upload/processing:** confirm dialog that abandons the wait (request aborted, file deleted; a server draft may remain until purge)? *Recommended: yes.*
16. **Q16 Leftover recordings after a crash (D7):** add a startup sweep of AI recordings, or rely on the OS cache? A sweep must not touch a manual-form voice note in progress. *Recommended: no sweep in S8; record as a known limitation.*
17. **Q17 Hide identity on the review card:** reuse `reports`' `AnonymousField` (export through `reports/index.ts`) if it matches p10/p26. *Recommended: yes.*

### 19.3 Owner decisions (approved 2026-12-08: every recommended answer in §19.2 is accepted)

| Q | Decision |
|---|---|
| Q1 | Home card from repo `01-home`; PDF p8–10/24–26 exported in P0 as `design/09-ai-assistant`, `10-voice-message`, `11-ai-review` |
| Q2 | After a voice draft, return to the assistant screen (transcript bubble + extracted card), then Review |
| Q3 | Recording starts when the voice screen opens, after permission |
| Q4 | Trash deletes the file and returns to the assistant |
| Q5 | A recording ended by backgrounding stays on screen for Send or Delete; leaving the screen deletes it |
| Q6 | Waveform shows elapsed-time progress (no metering) |
| Q7 | New display-only `mm:ss` timer helper (`00:14`); `formatDuration` unchanged for S3 |
| Q8 | Null severity allowed at confirm, with the "Not determined" hint; a type is still required |
| Q9 | Edits saved with one PATCH of the changed fields when Confirm is pressed |
| Q10 | Back on review asks "Discard draft?" → `cancelAiDraft`; an unreviewed draft left on the assistant goes to the 7-day purge |
| Q11 | One draft per assistant visit; composer disabled after extraction; start over via Discard |
| Q12 | Fallback text handed over in a `description` route param, read once by `NewReportScreen` |
| Q13 | Fallback notice shown as a banner on the manual form (no design, needs review) |
| Q14 | 429 shows the rate-limit message plus a secondary "Write a manual report" link |
| Q15 | Back during upload/processing asks first; confirming aborts the request and deletes the file |
| Q16 | No startup sweep in S8; a crash during upload leaving the file in the OS cache is a known limitation (R4) |
| Q17 | Reuse `reports`' `AnonymousField` through `reports/index.ts` if it matches p10/p26 |

### 19.4 Risks

- **R1** Prism placeholder data may mislead UI work → fixtures drive tests; Prism checks shapes only (S8-G1).
- **R2** Client timeout shorter than the server pipeline → orphan drafts and false errors (S8-G5).
- **R3** Server audio rules differ from the client's D-24 limits → late 422s (S8-G2).
- **R4** A crash during upload leaves the file in the OS cache (D7, Q16).
- **R5** `expo-audio` finalization on iOS and physical phones is unverified (carried over from S3).
- **R6** Low-confidence UI could be read as an error → copy says "Not determined, please choose", no alarm colour (S8-G4).
- **R7** The review type picker has no design → built from the S3 type step styles, marked for review.
- **R8** `packages/i18n` keys: Track B adds `mobile.aiDraft.*` only; the existing microphone text ("up to 60 seconds") stays as is.

## 20. Out of scope

Backend/ai-service/contract/api-client changes; realtime; chat; area alerts; on-device transcription; audio playback; offline queueing; NFR-003/NFR-005 measurement before Track A is ready; any change to S6 or S7 status.

## 21. Track A sync 2026-12-21 and joint phone test

Sync `24b5244` → `84f30c2` (`/sync-track-a`). Contract Notes §S8 mark all six operations **Backend + Tested**; both creates answer 503 + `fallback: manual_report` unless Track A's local demo is running. The §16 entry conditions are met except the reachable stack, which the joint test below provides.

### 21.1 Client changes (owner-approved 2026-12-21)

- **S8-G5 timeouts:** text 30 s, audio 90 s, confirm 15 s (`aiDrafts.api.ts`). A timeout is a failure; a create is never replayed automatically.
- **`input_too_long`:** mapped to `input_text` in `packages/mobile-auth` (the Track A placeholder `null` is replaced). The message and the "Write a manual report" link sit directly below the composer; the composer keeps the full text, never cut.
- **413:** any 413 reads `errors:payload_too_large`, also a proxy body without a contract code (S8-G2).
- **Review limits:** description 4000 and location 255 Unicode code points from `@istigaba/config` (`AI_DRAFT_DESCRIPTION_MAX_LENGTH`, `AI_DRAFT_LOCATION_MAX_LENGTH`). An overlong proposal is shown whole and marked before any request, also when unchanged. The location field no longer has `maxLength` (it could cut the proposal).
- **PC-1 (P1):** a notice next to Confirm, before sending: the confirmed description is shared with the operations room and the assigned field unit, even when the identity is hidden (`mobile.aiDraft.review.sharedNotice`, ar + en).
- **S8-G8 expired draft (owner decision 2026-12-21):** a 404 (expired, gone, not the caller's; also after a 404 on PATCH or confirm) shows `mobile.aiDraft.review.expired` and "Back to the assistant", which opens a fresh assistant (home, then `/ai-draft`). `review.unavailable` is now unused and left in place.
- **503 fallback** unchanged: status 503 + `ai_component_unavailable` decides; `ApiError.fallback` is not used.

### 21.2 Joint test on a physical Android phone (with Track A, real backend)

Setup (no `.env` change; the variables are set in the Metro shell only):

1. Track A's machine runs `node scripts/s8-demo.mjs --serve` (API 8000, Reverb 8080, AI 8001, worker, Web Ops 5173, all on loopback). The phone is connected to **that** machine by USB with USB debugging on, and the citizen development build is installed on it.
2. Forward the ports over USB, so the loopback-bound services stay off the LAN:
   ```powershell
   adb reverse tcp:8000 tcp:8000
   adb reverse tcp:8080 tcp:8080
   adb reverse tcp:8081 tcp:8081
   ```
3. Start Metro for the real API with `EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1`, `EXPO_PUBLIC_REVERB_HOST=localhost`, `EXPO_PUBLIC_REVERB_PORT=8080`, `EXPO_PUBLIC_REVERB_SCHEME=http`, then `pnpm --filter mobile-citizen start:api`. The dev badge must say the real API, not Prism.
4. Sign in as `citizen1@demo.istigaba.test` (demo password from Track A's local API config, off screen). Web Ops beside it as the dispatcher, Reports queue visible, live indicator on.

Checks (record pass/fail per row in `docs/progress-mobile.md`):

| # | Check | Expected |
|---|---|---|
| J1 | Text draft (fictional prompt from `docs/ai-service/s8-expo-demo.md`) | Draft card; no report in Web Ops before confirm |
| J2 | Review screen, ar and en, light and dark | PC-1 notice visible above Confirm before sending; RTL correct |
| J3 | Edit description and location, choose type/severity, hide identity, allow device location, Confirm once | One report, `ai_bot`, received; Web Ops shows the reviewed description, anonymous reporter, no name/phone/raw input/model data; live queue update |
| J4 | Voice draft (under 60 s), then review and confirm | Transcript bubble; recording deleted on the phone after the call; one report |
| J5 | Assign the report to a unit in Web Ops; open it in the field app | The unit sees the reviewed description only, anonymous label |
| J6 | Paste `'!'.repeat(4600)` (Track A confirmed 2026-12-21: the real backend answers 422 `input_too_long` with `errors.input_text`) | All 4600 characters stay in the composer; the localized message and the manual link sit directly below it; no draft card, no review, no new report in My Reports or Web Ops; the link opens the manual form with the full text. API side: `real-api.ai-drafts.test.ts` |
| J7 | Stop the AI service (Track A) and send text | 503 → manual form with the text, nothing sent |
| J8 | Expired draft (Track A expires one in the DB, or a wrong id) | Expired message, "Back to the assistant" opens a fresh assistant |
| J9 | NFR-003 timing for 3 recordings (short, ~30 s, ~59 s) | Start of recording → report created, median and worst under 2 min; note phone, network, model version |

Before the phone, the API side of J6 can run from the Metro machine (same USB forwarding or the API reachable on `localhost`): `REAL_API_URL=http://127.0.0.1:8000/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.ai-drafts.test.ts` (registers a new citizen).

Out of the phone test: server-side zero-audio (Track A tests), NFR-005 accuracy (Track A test plan).

### 21.3 Client close-out 2026-12-25 (defects found on the emulator, fixed)

| Id | Defect | Root cause | Correction |
|---|---|---|---|
| S8-01 (J7) | A text 503 crashed the Android app during the hand-over to the manual form (`addViewAt … child already has a parent`) | The composer's input box had `opacity-60` only while sending. On Fabric that made the box own the native text field just for that time. The 503 set the opacity back and called `router.replace` together, so the field was moved to another native parent while the leaving screen's removal transition still held it | `collapsable={false}` on the box (`Composer.tsx`): the field never changes parent. No delay, no caught exception, Fabric stays on |
| S8-04 | After confirm → report → Back, the assistant still offered the finished draft and its composer stayed locked; the same for an expired or cancelled draft | The assistant showed any draft it had an id for, whatever its status. Presentation only: a second submission was not possible | `AssistantScreen.tsx`: a draft that is no longer editable, or is gone (404), is dropped and the assistant starts fresh. Pending and edited drafts stay offered |
| Q15 race | The "Stop sending?" dialog could go Back from the wrong screen when the answer arrived while it was open | The dialog outlived the upload | `VoiceMessageScreen.tsx`: "leave" does nothing once the upload has ended or the screen is gone |
| Keyboard | On Android the keyboard covered the composer and lower form fields | With SDK 57 edge-to-edge the window is no longer resized, and `KeyboardAvoidingView` had no Android behaviour | `KeyboardAvoider` in `packages/ui`, used by both `Screen` components, the assistant and the chat |
| Labels | "تأكيد وإرسال البلاغ" and "إلغاء المسودة" could lose their last word on Android | A label laid out a pixel too narrow wrapped onto a hidden second line | One-line labels; `Button` shrinks a label that is too long for a narrow button (to 70 % at most) |
| Labels (2026-12-26) | The correction above was not enough: on the manual form "ابتزاز", "انهيار" and "تسرب غاز" lost their last letters or word, mostly on a second visit | Text a fraction too narrow; `adjustsFontSizeToFit` itself also dropped words | `LabelText` in `packages/ui` (one line + end padding with an equal negative margin, no shrinking), used by `Button`, `ChoiceGroup`, the report-type chips and the My Reports filters. A label that is really too long now ends in "…" instead of shrinking |

**Speech and audio improvement is deferred by the owner (2026-12-25):** no change to microphone presets, noise handling, recording format or limits, the speech model or the AI contract.

### 21.4 Track A handoff: exact verification steps

Track A passed J1–J6, J8 and J9 on its emulator on 2026-12-24 (`docs/plans/S8.md`); J7 failed there and S8-04 was observed. Steps 1–3 retest those two and come first. Setup as in §21.2, with these commits pulled and `2026_12_14_000001_add_s8_columns_to_ai_extractions` applied to the database in use. Reload the citizen app after pulling. Do not start Metro with `CI=1`: it stops watching files and serves the old bundle. The native binaries on the phones must contain NetInfo (field: rebuild if older than 2026-12-12).

1. **J7 text:** stop the AI service, send a text with the keyboard open, then again with it closed. Expected: no crash; one manual form with the banner and the full text; no report in Web Ops. Press Back: home. Start the AI service: the assistant works again.
2. **J7 voice:** AI service stopped, send a recording. Expected: an empty manual form with the banner, no invented text, no crash.
3. **S8-04:** confirm a text draft, then Back from the report; repeat with a voice draft. Expected: a fresh assistant each time, and exactly one report per draft in Web Ops. Back from the review of a pending draft asks "Discard draft?" (Q10); "Continue editing" keeps it. Leaving the assistant itself starts a fresh one (the draft expires on the server).
4. **J6:** run `real-api.ai-drafts.test.ts` (§21.2), then paste the 4600 characters on the phone.
5. **J1–J5, J8, J9** as in the §21.2 table. For J5 also check that the field app updates live and after the network is turned off and on.
6. **Keyboard and labels, on a small phone if possible:** composer, manual form and login stay above the keyboard; no button label is cut, in ar and en, light and dark. The chat composer can only be checked once the chat backend (S9) exists.

### 21.5 Real-stack results on the Track B machine (2026-12-26)

Emulator, real Laravel, frozen Attempt 2 and Whisper large-v3 on CPU. Details: `docs/progress-mobile.md`, 2026-12-26. This is not the joint physical-phone acceptance.

| Check | Result |
|---|---|
| J1, J2 (ar, light), J3 text | Pass; J3 without device location |
| J4 voice | Pass with an injected synthetic voice; needs the CPU settings below |
| J6 | Pass: API with 4600 characters, app with 4849 |
| J7 text and voice, S8-01 | Pass |
| S8-04 text and voice | Pass |
| J5, J8, J9, English, physical phone, human voice | Not run |
