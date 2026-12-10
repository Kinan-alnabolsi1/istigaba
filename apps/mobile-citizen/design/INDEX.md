# mobile-citizen design pages

Owner-provided mockups (2026-12-05). Each page has an English (`.en.png`, layout reference) and an Arabic (`.ar.png`, RTL and Arabic copy) version. Light mode only: dark mode uses the dark values in `docs/design/DESIGN_TOKENS.md`.

| # | Page | Slice | Notes |
|---|---|---|---|
| 01 | `01-home` | S3 (part) | Welcome, security report, manual report, active report card. SOS banner (S5), AI assistant card (S8), area alerts (S10) and the bell (S6) come later. |
| 02 | `02-report-type` | S3 | New report, step 1 of 2: types grouped by category with the suggested authority. |
| 03 | `03-new-report` | S3 | New report, step 2 of 2: type card, description, location, location description, attachments, hide identity, send. The map waits for an EAS dev build. |
| 04 | `04-my-reports` | S3 | My reports: All / In progress / Closed filter, report cards. The Alerts tab comes in S10. |
| 05 | `05-report-tracking` | S3 | Report tracking: summary card, status timeline. The chat button comes in S9. |
| 06 | `06-sos-countdown` | S5 | SOS countdown: "SOS" label, heading, countdown ring and digit, location panel ("Location found" state), identity and severity note, "Cancel request" button and its footnote. |
| 07 | `07-sos-sent` | S5 | SOS sent: back header, success mark, summary card (type, short id, severity, status, time), location card, "Track report status". The map waits for an EAS dev build; the chat button comes in S9. |
| 08 | `08-notifications` | S6 | Notifications (FR-011, FR-038): back header with "Mark all read", list newest first; each row has a type icon, title, body, time and an unread dot; unread rows on `surface-raised`. The "Area alert" row is an example of a later slice (S10). Empty, loading and error states have no page (no design, needs review). |
| 09 | `09-ai-assistant` | S8 | AI assistant (FR-013, FR-015): back header with title and subtitle, intro bubble, user message bubble with its time, result bubble with the extracted-data card (type, severity badge, location, "Review the report before sending"), identity note with a lock, composer (mic, text field, send). |
| 10 | `10-voice-message` | S8 | Voice message (FR-014, FR-018): back header, "Recording" label with a dot, `00:14` timer, hint, waveform, round stop button and a trash button, caption, note card saying the recording is deleted once transcribed and identity is not sent. |
| 11 | `11-ai-review` | S8 | Review report (FR-015, FR-016, FR-017, FR-009): info banner, incident type select, estimated severity chips (selected one with a check), location description, incident description, device location line with coordinates, "Hide my identity" switch, "Confirm and send report", "Discard draft". |
| 12 | `12-chat` | S9 | Chat with the operations room (FR-025): back header with "Operations room", report type and short id, status chip; dark anonymity banner ("seen as Anonymous Reporter") for anonymous reports; "Today" day separator; operations-room bubbles (surface, start side) and citizen bubbles (primary, end side), each with its time; composer (text field, round send button). No read/delivery marks. Closed, empty, loading and error states have no page (no design, needs review). |

Pages 06–07 were exported (2026-12-06) from the original citizen mockup PDF: pages 4–5 (ar) and 20–21 (en), rendered at 1x.

Page 08 was exported (2026-12-06) from the same PDF: page 13 (ar) and page 29 (en), rendered at 1x. Page 01 (home) also shows the S6 notification bell with its unread badge (top end of the header).

Pages 09–11 were exported (2026-12-08) from the same UI UX design PDF (32 pages: Arabic 1–16, English 17–32) with the Windows built-in PDF renderer at 1x (488 × 1055): page 8 / 24 → 09, page 9 / 25 → 10, page 10 / 26 → 11 (ar / en). PDF pages 1 / 17 are Login and 2 / 18 Create account, not home: the S8 AI assistant home card is the one already shown on `01-home` (owner decision Q1, `docs/plans/S8-mobile.md` §7.1, §19.3).

Page 12 was exported (2026-12-09) from the same UI UX design PDF with the Windows built-in PDF renderer at 1x (488 × 1055): page 15 (ar) and page 31 (en). The S9 chat entry points are the "Chat with the operations room" buttons already shown on `05-report-tracking` (PDF page 12 / 28) and `07-sos-sent` (PDF page 5 / 21); they were not re-exported (`docs/plans/S9-mobile.md`).

S7 (assignments and field missions) adds no citizen page: the original citizen PDF has no S7-only screen. The mission statuses the field unit sets ("Unit en route", "On site", "Mission completed") already appear on pages 01 (active report card), 04 (report cards), 05 (status timeline) and 08 (notification rows), reused as they are (`docs/plans/S7-mobile.md` §7).

How each page is used is in `docs/plans/S3-mobile.md` (01–05, section "Design pages"), `docs/plans/S5-mobile.md` (01, 04, 05, 06, 07), `docs/plans/S6-mobile.md` (01 bell, 05, 08), `docs/plans/S8-mobile.md` (01 AI card, 09, 10, 11) and `docs/plans/S9-mobile.md` (05 and 07 chat buttons, 12).

S10 (area alerts, FR-012, FR-005) reuses `01-home` (the "My area alerts" card with its unread badge, beside the security report card), `04-my-reports` (the Alerts tab, third of four) and `08-notifications` (the "Area alert" row, which now opens its alert). The area alerts **list** and **detail** screens have no exported page: they are built from the existing card, notice and back-header styles and are marked **no design, needs review** (owner decision Q1, `docs/plans/S10-mobile.md` §4.2, §8.4). The loading, empty, error and location callout states of both screens have no page either (no design, needs review).
