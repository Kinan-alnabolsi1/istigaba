# S7 Field app UI check (Pixel 8 emulator, 2026-12-11)

Native debug build of `apps/mobile-field` (`expo prebuild` + `expo run:android`, Android 16 emulator), Metro with
`start:api`, real Laravel API on 127.0.0.1:8002 (dev DB), signed in by the owner as a representative of شرطة المزة 2.
Mission: the anonymous theft report #A36B5B68. Screenshots are downscaled to 540 px.

| File | Screen | Design |
|---|---|---|
| 01-missions-active-en-light | Missions, Active (1) | 02 |
| 02-history-placeholder-en-light | History tab: "not available yet" placeholder | 08 (not built) |
| 03-mission-assigned-en-light | Mission detail, assigned, anonymous label | 03 |
| 04-mission-en-route-en-light | After "En route" | 04 |
| 05-mission-on-site-en-light | After "On site" | 05 |
| 06-field-action-form-photo-en-light | Field action form with one photo | 06 |
| 07-field-action-submitted-en-light | Field action shown on the mission | 05/06 |
| 08-complete-confirm-en-light | "Complete this mission?" confirmation | — |
| 09-mission-completed-en-light | Completed mission | 07 |
| 10-unit-availability-set-en-light | Unit, availability set to Available | 09 |
| 11-unit-location-error-en-light | "Update location now" with device location off | 09 |
| 12-missions-empty-ar-dark | Missions, Arabic RTL, dark | 02 |
| 13-unit-ar-dark | Unit, Arabic RTL, dark (availability not preselected) | 09 |

Results and gaps: `docs/progress.md`, section "S7 Field app UI check".
