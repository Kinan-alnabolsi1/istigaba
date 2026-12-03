# web-ops design pages (Dispatcher dashboard)

Each screen has `<NN>-<slug>.en.png` (LTR) and `<NN>-<slug>.ar.png` (RTL). Light mode only; **no dark-mode pages exist**. Rules: `docs/design/README.md`.

Routes and folders are under `apps/web-ops/src`. "—" means not built yet; the folder shown is where it is expected to land.

| NN | Slug | Shows | Route / component | Slice |
|---|---|---|---|---|
| 01 | `login` | Split login frame: brand hero + sign-in form | `/login` → `features/auth` `LoginPage` (`AuthLayout`, `LoginForm` in `packages/web-ui`) | **S1** |
| 02 | `live-map-priority-queue` | Console shell (sidebar, user block, top bar) around the live map and the priority queue | Shell: `app/layout/RootLayout` + `AppShell` (**S1**). Content: — (`features/map`, `features/reports`) | **S1** (shell), S3 (read), S6 (live updates) |
| 03 | `reports-filter-sort` | Reports list with filters and sorting | — (`features/reports`) | S3 |
| 04 | `report-details-identified` | Report details with an identified reporter | — (`features/reports`) | S3 |
| 05 | `report-review-anonymous` | Report review for an anonymous reporter (no identity fields, H1) | — (`features/reports`) | S3 (read), S6 (review) |
| 06 | `assign-field-unit` | Assign a report to a field unit | — (`features/dispatch`) | S7 |
| 07 | `edit-report` | Edit report data | — (`features/reports`) | S6 |
| 08 | `close-report` | Close report | — (`features/reports`) | S6 (close), S7 (early close, D-03) |
| 09 | `field-units` | Field units list / availability | — (`features/dispatch`) | S7 |
| 10 | `geographic-alerts` | Geographic alert composer | — (`features/alerts`) | S10 |
| 11 | `statistics-export` | Statistics charts and export | — (`features/statistics`, `features/exports`) | S11 |

No page: `/profile`, `/profile/password` (S1, "no design, needs review"), chat (S9), notification center (S6).
