# Huawei follow-up — mobile plan (Track B: mobile-citizen, mobile-field)

Date: 2026-12-29. Base: `2f2e7b8` (= `origin/main`, no newer Track A commit). Scope given by the owner's request of 2026-12-29, based on Track A's observations on a Huawei INE-LX1 (Android 9, API 28, Expo Go 57.0.9). Track B files only: no contract, permission, dependency, backend or shared Track A package change. New i18n keys only, under `mobile.*`.

Not reopened (passed on Huawei): J6 (exactly 4,600 characters), J7 text and voice, J8 on a server refusal, S8-04.

## 1. Findings and corrections

| Id | Priority | Finding | Root cause | Correction |
|---|---|---|---|---|
| H1 | P0 | Confirm with no type: the error is above the visible area (FR-015, FR-016, FR-017) | The error is only shown under the field; nothing scrolls, focuses or says so near the button | After a refused submit (local check or server 422) the first invalid field in screen order is scrolled into view. A text field gets the cursor; the type picker, severity and identity switch get accessibility focus and the keyboard closes. A message above Confirm names the fields; the server's general message stays when it also rejects something this form does not show. Nothing is sent again by itself |
| H2 | P0 | Type corrected to Fire, but the suggested "Low" went out unnoticed (FR-015, FR-016) | Nothing asks the citizen to look at the severity again | Non-blocking note above Confirm when the type was missing or was changed: it shows the current severity and links to severity and description. The severity is never changed, inferred or required; null may still be confirmed (Q8) |
| H3 | P0 | Voice: the location and the description can spell the same place differently (FR-014, FR-016) | Location is extracted from a normalised copy; the description starts as the transcript | Voice drafts show the original transcript (`input_text`, author only) between location and description, with a note that the two are corrected separately. Nothing is compared, replaced or sent |
| H4 | P0 | Photo/video picker loops into a failing Google Play services download (FR-007, FR-033) | Android 8–10 never have the system photo picker; `PickVisualMedia` then uses the Google Play services module | `legacy: true` (`ACTION_GET_CONTENT`, the phone's own files app) on Android API < 30 only. API 30+ and iOS unchanged. One press opens one picker; cancel or failure never opens another |
| H5 | P0 | A picker failure says nothing in the citizen app (FR-007) | `pickMedia` rejections were not caught | Localized message; attachments and form kept; malformed or unreadable results refused |
| H6 | P1 | Initial chat denial: six list calls instead of at most two under load (FR-025, NFR-007) | A `403/404` that settles just before React renders it can be followed by another refused-subscription signal, which reads again and hides the denial | A signal for a thread whose last read was denied starts no read. The bound and the test are unchanged |
| H7 | P1 | Recording counter restarted (FR-014, FR-007) | While stopping (up to 3 s, reading the file's duration) and when the native cap resets the recorder, the counter fell to 00:00 | The counter keeps the last measured time until the recording is handed over; it never runs backwards |
| H8 | P1 | Development warning over the Field action bar | Require cycle `missions → notifications → missions` | `textDirection` and `useDayTime` moved to `src/lib`; no cycle between features |

No defect: Arabic category and type names in the English interface. S2 Q12 (S3-mobile §0, G4) decided that they are Arabic data shown as they are in both languages. English names would need a Track A data and contract change.

## 2. Needs data or a decision from outside Track B

- Marking *which* words the server normalised in the location needs new response data. Not requested; the citizen compares the texts.
- Phones on Android 11–12 without the system picker still depend on Google Play services. If one fails, extend `legacy` to them (recommendation: only on evidence).

## 3. Tests

Red first, IDs in the names: `ai-review-guidance.test.tsx`, `attachments.test.tsx`, `chat-realtime.test.tsx`, `voice-recorder.test.tsx`, `ai-voice.test.tsx`; field `missions.actions.test.tsx`, `feature-cycles.test.ts`.

## 4. Status

Published in `f71b481`. The table below records the original 29 December test state. See [joint evidence](../verification/joint-acceptance.md) for subsequent physical checks.

On 29–31 December, Huawei covered H3 with human speech and H4 with both media types. Samsung covered H1 and H2 and [foreground reconnection](../verification/joint-acceptance.md#31-december-foreground-chat-outage). The denied-read count for H6 is an automated regression check. A reconnect does not force a 403. H5 was not provoked, H7 retained a nonzero timer during conversion on the [Samsung build](../verification/joint-acceptance.md#31-december-standalone-citizen-and-j9) and H8 has emulator evidence. No frame-by-frame observation or Huawei timer retest is claimed.

| Id | Jest / Prism | Emulator (Pixel_8, API 37, local real API) | Physical Huawei |
|---|---|---|---|
| H1 | green | passed: keyboard closed and open, Arabic dark, 360×640 dp with 1.5× text | joint retest |
| H2 | green | passed: type missing, type chosen, severity set, anonymous confirmation | joint retest |
| H3 | green | passed: draft made from a synthetic voice clip by the local model; Ops received only the edited description | joint retest with a real recording |
| H4 | green | passed: system picker (cancel, photo, video). The `legacy` call was forced for one run and returned a photo from the files app | **joint retest: API 28 itself was not run** |
| H5 | green | not provoked | joint retest if it occurs |
| H6 | green | not run | joint retest (interrupted chat) |
| H7 | green | not run (nobody was recorded) | joint retest; the cause was found in code, not shown to be the one seen on the phone |
| H8 | green | passed: action bar visible, no require-cycle warning in the device log | none needed |
