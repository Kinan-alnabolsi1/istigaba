# web-ops design pages (Dispatcher dashboard)

Each screen has `<NN>-<slug>.en.png` (LTR) and `<NN>-<slug>.ar.png` (RTL). Light mode only; **no dark-mode pages exist**. Rules: `docs/design/README.md`.

Routes and folders are under `apps/web-ops/src`. "—" means not built yet; the folder shown is where it is expected to land.

| NN | Slug | Shows | Route / component | Slice |
|---|---|---|---|---|
| 01 | `login` | Split login frame: brand hero + sign-in form | `/login` → `features/auth` `LoginPage` (`AuthLayout`, `LoginForm` in `packages/web-ui`) | **S1** |
| 02 | `live-map-priority-queue` | Console shell (sidebar, user block, top bar) around the live map and the priority queue | Shell: `app/layout/RootLayout` + `AppShell` + `OpsNav` (**S1**, nav **S3**). Content: `/` → `features/map` `LiveMapPage` (`LiveMap`) + `features/reports` `PriorityQueue` | **S1** (shell), S3 (read), S6 (live updates) |
| 03 | `reports-filter-sort` | Reports list with filters and sorting | `/reports` → `features/reports` `ReportsPage` (`ReportFilters`, `ReportsTable`) | S3 |
| 04 | `report-details-identified` | Report details with an identified reporter | `/reports/:reportId` → `features/reports` `ReportDetailPage` | S3 |
| 05 | `report-review-anonymous` | Report review for an anonymous reporter (no identity fields, H1) | `/reports/:reportId` → `features/reports` `ReportDetailPage` + `ReportActions` (Start review: no design, needs review) | S3 (read), **S6** (review) |
| 06 | `assign-field-unit` | Assign a report to a field unit | `features/dispatch` `AssignUnitDialog` (assign + reassign), `AssignmentCard` on the detail page | **S7** |
| 07 | `edit-report` | Edit report data | `features/reports` `EditReportDialog` | **S6** |
| 08 | `close-report` | Close report | `features/reports` `CloseReportDialog` (S7: D-03 warning when a mission is active) | **S6** (close), **S7** (early close, D-03) |
| 09 | `field-units` | Field units list / availability | `/field-units` → `features/dispatch` `FieldUnitsPage` | **S7** |
| 10 | `geographic-alerts` | Geographic alert composer | `/alerts` (`features/alerts`) | S10 |
| 11 | `statistics-export` | Statistics charts and export | `/statistics` (`features/statistics`, `features/exports`) | S11 |

No page: `/profile`, `/profile/password` (S1, "no design, needs review"), chat (S9), notification panel (S6, `features/notifications` `NotificationBell`, "no design, needs review"). The top-bar live indicator and bell follow the top bar of pages 02–08 (S6, `features/realtime` `LiveIndicator`).
