# web-admin design pages (Admin console)

Each screen has `<NN>-<slug>.en.png` (LTR) and `<NN>-<slug>.ar.png` (RTL). Light mode only; **no dark-mode pages exist**. Rules: `docs/design/README.md`.

Routes and folders are under `apps/web-admin/src`. "—" means not built yet; the folder shown is where it is expected to land.

| NN | Slug | Shows | Route / component | Slice |
|---|---|---|---|---|
| 01 | `login` | Split login frame: brand hero + sign-in form (admin copy) | `/login` → `features/auth` `LoginPage` (`AuthLayout`, `LoginForm` in `packages/web-ui`) | **S1** |
| 02 | `user-management` | Console shell (near-black admin chrome, sidebar, top bar) around the users table | Shell: `app/layout/RootLayout` + `AppShell` (**S1**). Content: — (`features/users`) | **S1** (shell), S2 (FR-034) |
| 03 | `create-user` | Create user account dialog | — (`features/users`) | S2 (FR-034) |
| 04 | `deactivate-account` | Deactivate account confirmation | — (`features/users`) | S2 (FR-034) |
| 05 | `roles-permissions` | Roles and their permissions | — (`features/roles`) | S2 (FR-004, FR-034) |
| 06 | `system-settings-report-types` | System settings and report types | — (`features/settings`, `features/report-types`) | S2 (FR-036, FR-008) |
| 07 | `field-unit-management` | Field unit management (`field_unit.manage`) | — (`features/field-units`) | S2 |
| 08 | `audit-log` | Audit log viewer | — (`features/audit-logs`) | S2 (FR-035) |
| 09 | `identity-disclosure-request` | Identity reveal: request with mandatory reason | — (`features/identity-reveal`) | S4 (FR-037) |
| 10 | `identity-disclosure-confirmation` | Identity reveal: confirmation modal | — (`features/identity-reveal`) | S4 (FR-037) |
| 11 | `identity-disclosure-result` | Identity reveal: revealed identity (no-store, audited) | — (`features/identity-reveal`) | S4 (FR-037) |
| 12 | `simulated-integration-log` | Simulated authority integration log (`/admin/simulated-integration-logs`) | — (no feature folder yet) | S7 (FR-039) |

No page: `/profile`, `/profile/password` (S1, "no design, needs review").
