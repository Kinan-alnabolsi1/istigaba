# mobile-field design pages

Owner-provided mockups from the field-unit UI/UX PDF ("Istigaba — UI UX-field-unit", 22 pages: 1–11 Arabic, 12–22 English). Each exported page has an English (`.en.png`, layout reference) and an Arabic (`.ar.png`, RTL and Arabic copy) version. Light mode only: dark mode uses the dark values in `docs/design/DESIGN_TOKENS.md`.

File numbers follow the Arabic page number in the PDF, so pages exported in later slices keep their place.

| # | Page | Slice | Notes |
|---|---|---|---|
| 02 | `02-missions` | S7 | Missions, Active tab (FR-031): navy header with the unit type, the unit name and an availability chip ("Busy"); Active (count) / History segmented control; mission cards (type, category · short id, severity chip, location text, mission status chip, "Assigned today 22:45"); info note "Only reports assigned to your unit appear here, ordered by severity"; Missions tab active (Missions, Unit, Notifications, Account). The header chip needs the unit's current availability (S7-G1). Empty, loading and error states have no page (no design, needs review). |
| 03 | `03-mission-assigned` | S7 | Mission detail, status `assigned` (FR-031, FR-032, H1): back header "New mission" with a status chip; summary card (type, severity, category · short id, description, "Reporter" with the "Anonymous Reporter" chip); 4-step stepper (Assigned, En route, On site, Completed) with times; map card with "Directions", location text and coordinates; "No attachments with this report"; primary "Start moving · En route" with the note that reporter and operations room are notified automatically. The map waits for an EAS dev build. |
| 04 | `04-mission-en-route` | S7 | Mission detail, status `en_route` (FR-031, FR-032): header "Active mission"; identified reporter shown by display name only (D-19); stepper with Assigned and En route done; "Report attachments" tiles (photo, voice "0:18": the duration is not in `AttachmentOut`, S7-G8); primary "We are on site". |
| 05 | `05-mission-on-site` | S7 | Mission detail, status `on_site` (FR-032, FR-033): stepper up to On site; green primary "Mission completed" and outlined "Add field action report" (D-04: action reports are allowed in `on_site` and `mission_completed`). |
| 06 | `06-field-action-report` | S7 | Field action report form (FR-033): back header; mission card (type icon, type · short id, location text, status chip); "Action taken (required)" text area with the note "The dispatcher reads this before closing the report"; "One attachment (optional)" row with file name, size and delete; primary "Submit report". Allowed attachment types and sizes are not in the contract (S7-G7). |
| 07 | `07-mission-completed` | S7 | Completed mission (FR-031, FR-033): header "Completed mission" with the "Mission completed" chip; summary; stepper all done with times; field action report card (text, submitter name, "1 attachment", time); info callout "The unit's part is done. The report is waiting to be closed by the operations room."; outlined "Add another action report" and primary "Back to missions". |
| 08 | `08-mission-history` | S7 | Missions, History tab (FR-031): completed missions and a cancelled one ("Assignment cancelled" chip and the note "The operations room reassigned this report to another unit. No action needed."). The list filter (`active=false`), the row times (completed/cancelled time not in `FieldAssignmentSummary`) and the cancellation cause (reassignment D-01 or early close D-03) need Track A answers (S7-G3, S7-G4, S7-G5). |
| 09 | `09-unit` | S7 | Unit (FR-021): navy app bar "Unit"; unit card (type icon, name, type, availability chip); "Unit availability" radio cards Available / Busy / Offline with descriptions; location card (map, "Unit location · updated 22:58", coordinates, "Update location now"); info note on the operations map; Unit tab active. The initial availability and location need a field read of the own unit (S7-G1). The map waits for an EAS dev build. |
| 10 | `10-notifications` | S6 | Notifications (FR-011): navy app bar "Notifications" with "Mark all read", list newest first; each row has a type icon, title, body, time and an unread dot; Notifications tab active in the tab bar (Missions, Unit, Notifications, Account). The rows show examples from later slices: "New mission" and "Assignment cancelled" (S7) and "Area alert" (S10). Empty, loading and error states have no page (no design, needs review). |

Page 10 was exported (2026-12-06) from the PDF: page 10 (ar) and page 21 (en), rendered at 1x (488 × 1055), the same way as the citizen pages.

Pages 02–09 were exported (2026-12-07) from the same PDF: pages 2–9 (ar) and 13–20 (en), rendered at 1x (488 × 1055) with the same method (a re-render of page 10/21 is byte-identical to the S6 files).

Pages used earlier but not exported: 1/12 (login) and 11/22 (Account), applied in S1 (`docs/progress-mobile.md`, 2026-12-01).

Dialogs, empty/loading/error states, the 409 "mission no longer active" state, the location-permission prompt and the unit screen before its first read have no page (no design, needs review; listed in `docs/plans/S7-mobile.md` §7).

How each page is used is in `docs/plans/S6-mobile.md` (10) and `docs/plans/S7-mobile.md` (02–09).
