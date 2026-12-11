# S7 verification screenshots (2026-12-11)

Web Ops at 1440 × 900 against the real local API, Reverb and queue worker, dev database with demo data only
(`DemoSeeder` people and units; the reports named "S7 check: …" were created for this check). Details and results:
`docs/progress.md` → "S7 integration verification".

| File | Shows |
| --- | --- |
| `01-field-units-ar-light.jpg` | Design 09, Arabic RTL light: counts, filters, table, map with legend |
| `02-assign-dialog-ar-light.jpg` | Design 06: suggested authority preselected, distance, selected unit, info callout |
| `03-close-dialog-d03-warning-ar.jpg` | Design 08 with the D-03 warning for an active mission |
| `04-report-assigned-en-dark.jpg` | Report detail after assignment, English LTR dark |
| `05-live-queue-new-reports.jpg` | Live map: three new reports arrived without reload (7 → 10) |
| `06-lifecycle-en-route-live.jpg` | Field rep marked en route over the API; Web Ops updated live |
| `07-lifecycle-completed-live.jpg` | Mission completed: stage times and the field action report, live |
| `08-reassign-dialog-note.jpg` | Reassign mode: other unit type chosen, note, reassign info |
| `09-reassigned-history.jpg` | After reassignment: new unit active, old one "Cancelled" in history |
| `10-early-close-cancelled.jpg` | Early close (D-03): report closed, mission listed as cancelled |
| `11-field-unit-busy-live.jpg` | Unit availability/location update arrived live (Busy, new coordinates) |
| `12-reconnected-resynced.jpg` | After a Reverb restart: Live again and the change made while offline is shown |
