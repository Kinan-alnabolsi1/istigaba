# mobile-citizen design pages

Owner-provided mockups (2026-12-05). Each page has an English (`.en.png`, layout reference) and an Arabic (`.ar.png`, RTL and Arabic copy) version. Light mode only: dark mode uses the dark values in `docs/design/DESIGN_TOKENS.md`.

| # | Page | Slice | Notes |
|---|---|---|---|
| 01 | `01-home` | S3 (part) | Welcome, security report, manual report, active report card. SOS banner (S5), AI assistant (S8), area alerts (S10) and the bell (S6) come later. |
| 02 | `02-report-type` | S3 | New report, step 1 of 2: types grouped by category with the suggested authority. |
| 03 | `03-new-report` | S3 | New report, step 2 of 2: type card, description, location, location description, attachments, hide identity, send. The map waits for an EAS dev build. |
| 04 | `04-my-reports` | S3 | My reports: All / In progress / Closed filter, report cards. The Alerts tab comes in S10. |
| 05 | `05-report-tracking` | S3 | Report tracking: summary card, status timeline. The chat button comes in S9. |
| 06 | `06-sos-countdown` | S5 | SOS countdown: "SOS" label, heading, countdown ring and digit, location panel ("Location found" state), identity and severity note, "Cancel request" button and its footnote. |
| 07 | `07-sos-sent` | S5 | SOS sent: back header, success mark, summary card (type, short id, severity, status, time), location card, "Track report status". The map waits for an EAS dev build; the chat button comes in S9. |
| 08 | `08-notifications` | S6 | Notifications (FR-011, FR-038): back header with "Mark all read", list newest first; each row has a type icon, title, body, time and an unread dot; unread rows on `surface-raised`. The "Area alert" row is an example of a later slice (S10). Empty, loading and error states have no page (no design, needs review). |

Pages 06–07 were exported (2026-12-06) from the original citizen mockup PDF: pages 4–5 (ar) and 20–21 (en), rendered at 1x.

Page 08 was exported (2026-12-06) from the same PDF: page 13 (ar) and page 29 (en), rendered at 1x. Page 01 (home) also shows the S6 notification bell with its unread badge (top end of the header).

S7 (assignments and field missions) adds no citizen page: the original citizen PDF has no S7-only screen. The mission statuses the field unit sets ("Unit en route", "On site", "Mission completed") already appear on pages 01 (active report card), 04 (report cards), 05 (status timeline) and 08 (notification rows), reused as they are (`docs/plans/S7-mobile.md` §7).

How each page is used is in `docs/plans/S3-mobile.md` (01–05, section "Design pages"), `docs/plans/S5-mobile.md` (01, 04, 05, 06, 07) and `docs/plans/S6-mobile.md` (01 bell, 05, 08).
