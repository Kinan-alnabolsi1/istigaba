# web-admin design pages (Admin console)

Each screen has `<NN>-<slug>.en.png` (LTR) and `<NN>-<slug>.ar.png` (RTL). Light mode only; **no dark-mode pages exist**. Rules: `docs/design/README.md`.

Routes and folders are under `apps/web-admin/src`. "—" means not built yet; the folder shown is where it is expected to land.

| NN | Slug | Shows | Route / component | Slice |
|---|---|---|---|---|
| 01 | `login` | Split login frame: brand hero + sign-in form (admin copy) | `/login` → `features/auth` `LoginPage` (`AuthLayout`, `LoginForm` in `packages/web-ui`) | **S1** |
| 02 | `user-management` | Console shell (near-black admin chrome, sidebar, top bar) around the users table | `/users` → `features/users/pages/UsersPage`, inside `RootLayout` and `AppShell` | **S1** (shell), S2 (FR-034), verified |
| 03 | `create-user` | Create user account dialog | `/users?new=1` → `features/users/components/UserFormDialog` (create) | S2 (FR-034), verified after role-order correction |
| 04 | `deactivate-account` | Deactivate account confirmation | `/users` → `features/users/components/DeactivateUserDialog` | S2 (FR-034), verified |
| 05 | `roles-permissions` | Roles and their permissions | `/roles` → `features/roles/pages/RolesPage` | S2 (FR-004, FR-034), verified |
| 06 | `system-settings-report-types` | System settings and report types | `/settings` → `features/settings/pages/SettingsPage` with `features/report-types` | S2 (FR-036, FR-008), verified |
| 07 | `field-unit-management` | Field unit management (`field_unit.manage`) | `/field-units` → `features/field-units/pages/FieldUnitsPage` | S2 (FR-021 dependency), verified |
| 08 | `audit-log` | Audit log viewer | `/audit-logs` → `features/audit-logs/pages/AuditLogsPage` | S2 (FR-035), verified |
| 09 | `identity-disclosure-request` | Identity reveal: request with mandatory reason | `/identity-reveal` → `features/identity-reveal` `IdentityRevealPage` (`RevealRequestCard`, `RevealHistoryPanel`) | S4 (FR-037), visual check pending |
| 10 | `identity-disclosure-confirmation` | Identity reveal: confirmation modal | `/identity-reveal` → `RevealConfirmDialog` (IP row reads "Recorded by the server when you confirm", owner decision S4 Q2) | S4 (FR-037), visual check pending |
| 11 | `identity-disclosure-result` | Identity reveal: revealed identity (no-store, audited) | `/identity-reveal` → `RevealedIdentityCard` | S4 (FR-037), visual check pending |
| 12 | `simulated-integration-log` | Simulated authority integration log (`/admin/simulated-integration-logs`) | — (no feature folder yet) | S7 (FR-039) |

For 02–08, English LTR and Arabic RTL were compared with the approved light-mode PNGs. Dark mode was inspected against the existing theme tokens. The follow-up for 03 checked the four language and theme combinations after the role-order correction. See the [S2 Part C verification checkpoint](../../progress.md#s2-administration-part-c-final-verification-track-a-2026-12-07).

Three edit dialogs were reviewed against the established design system in both languages and themes. There are no dedicated reference PNGs for these dialogs.

| Dialog | Implementation |
|---|---|
| Edit user | `/users` → `features/users/components/UserFormDialog` (edit) |
| Edit report type | `/settings` → `EditReportTypeDialog` in `features/report-types/components/ReportTypesTable` |
| Edit field unit | `/field-units` → `EditDialog` in `features/field-units/pages/FieldUnitsPage` |

No page: `/profile`, `/profile/password` (S1, "no design, needs review").
