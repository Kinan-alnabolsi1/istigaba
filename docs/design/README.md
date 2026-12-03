# UI design references (web)

The finalized web UI/UX mockups, exported as one PNG per screen and language.

```
docs/design/
  DESIGN_TOKENS.md   Light/Dark semantic tokens (visual values). Source for packages/config.
  web-ops/           Dispatcher dashboard screens  → INDEX.md
  web-admin/         Admin console screens         → INDEX.md
```

## File naming

`<NN>-<screen-slug>.<lang>.png`, for example `03-create-user.en.png` and `03-create-user.ar.png`.

- `NN` is the page number from the original export and is stable.
- `lang` is `en` (LTR) or `ar` (RTL). Every screen has both.
- ASCII kebab-case only: no spaces, no `·`, no Arabic characters.

## How to use them

1. Read the app's `INDEX.md` first. Open only the pages for the screen being built, one or two at a time (each PNG is large).
2. Use the `.en.png` for layout. Open the `.ar.png` only to check RTL mirroring and the Arabic copy.
3. The PNGs define **layout and structure** (regions, order, spacing rhythm, which controls exist). **Visual values** (colors, radii, font sizes, shadows) come from `DESIGN_TOKENS.md`. Read only the sections you need; it is long.
4. Never read the original PDFs. The PNGs replace them; page numbers in older plans (`p01`, `p12`, …) refer to the PDFs.
5. Copy comes from `packages/i18n`, not from the image text. The images use an old English product name; the English name is **Istigaba** (DESIGN_TOKENS.md §1).

## What the designs do not cover

- **Dark mode: no design pages exist.** Every PNG is light mode. Build dark from the dark values in `DESIGN_TOKENS.md`.
- **Mobile widths:** the pages are desktop only.
- **Theme control** (`system | light | dark`, required by CLAUDE.md §9): not drawn.
- **Screens with no page** (for example web `/profile` and `/profile/password`): build them from the existing card and form styles and record them in the slice plan as **"no design, needs review"**.

## Comparing before finishing a UI task

Before closing a UI task, run the screen and compare it with its PNG in all four combinations: **ar/RTL and en/LTR**, **light and dark** (dark against the token doc, since there is no dark page). List every difference with a reason (owner decision, later slice, not in the design, or a bug to fix) in the slice plan or `docs/progress.md`.

## Slices at a glance

| Slice | web-ops | web-admin |
|---|---|---|
| S1 (login, shell) | 01; shell frame from 02 | 01; shell frame from 02 |
| S2 | — | 02–08 |
| S3 | 02 (queue/map read), 03, 04, 05 (read) | — |
| S4 | — | 09–11 |
| S6 | 02 (live updates), 05 (review), 07, 08 | — |
| S7 | 06, 08 (early close), 09 | 12 |
| S10 | 10 | — |
| S11 | 11 | — |

Per-screen detail is in each `INDEX.md`.
