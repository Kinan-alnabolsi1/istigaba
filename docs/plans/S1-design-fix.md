# S1 design fix (web, Track A): plan

> Status: **approved 2026-12-03 and implemented** (owner decisions below). Visual changes only: no behaviour, API, contract or route changes.

## Owner decisions (2026-12-03)

| # | Decision |
|---|---|
| Register screen (C1) | Not added: citizens self-register on mobile |
| web-admin (C10) | Included, using the Admin PDF |
| lucide-react (C2) | Approved: 1.75.0 pinned in `catalog:web`, recorded in `docs/engineering/VERSIONS.md` |
| tw-animate-css (C3) | Deferred to S2 |
| Theme control (C4) | `role="radiogroup"` with Monitor / Sun / Moon next to the language toggle; i18n aria-labels and tooltips; persists under `istigaba-theme` (default `system`) |
| Show/hide password (C5) | Kept, inside the field: Eye (hidden) / EyeOff (visible), 40×40 hit area inside the 40 px input, i18n aria-label, aria-pressed, mirrors in RTL |
| Copy (C8) | Approved as **new web-only keys** in the `web` i18n namespace. No existing key or value changed (the mobile apps read `auth.sessionExpired`, `auth.lockedMinutes_*`, `errors.*`, `validation.*`, `password.mismatch`, `theme.*`, `language.*`, `common.*`, `apps.*`) |
| C6, C7, C9, C11, C12 | Recommended options (keep our dark variant and head script, build the shell now with an empty nav, use token dark values, compare with the PDFs before closing a slice) |
| Product name | English name is **Istigaba** (DESIGN_TOKENS.md §1); the PDFs' old spelling is not used. `tooling/brand-name.test.mjs` fails if it appears in `apps/` or `packages/` |

### Brand mark

**Brand mark = mobile PNG (raster), copied from 033bf53; vector original requested from Track B; follow-up: replace with an SVG when available.**

- **Source:** `packages/ui/assets/logo-mark.png` (512×512 RGBA, Track B commit `033bf53`), copied byte-for-byte (same sha256) to `packages/config/assets/brand/logo-mark.png`. Not traced, not recoloured. `packages/ui` is not imported by web code.
- **Why not the PDF pulse mark:** the owner chose the mobile mark. For the record, every PDF page is a single raster (no vector paths); the PDF pulse matches the legacy Lucide `activity` polyline (84 % pixel overlap).
- **Rendering:** one component, `BrandMark` (`packages/web-ui/src/components/brand-mark.tsx`): an `<img>` with explicit width/height and alt text `web:brand.mark` ("استجابة / Istigaba"), on a white tile with a 1 px border and the 14 px radius and no padding, as in `packages/ui` `Logo.tsx`. It stays full-colour in light and dark by design.
- **Used on:** the login hero panel and form header (`AuthLayout`, `LoginForm`) and the sidebar brand block (`AppShell`).
- **Favicons:** `apps/web-ops/public` and `apps/web-admin/public`: `favicon-32.png`, `favicon-192.png` and `favicon.ico` (16/32/48), generated with Pillow 10.4.0 (exact command in commit `4925110`), linked from both `index.html`.

### Screens with no design frame: needs review

**No design, needs review:** `/profile`, `/profile/password`, and **all dark-mode screens** (the PDFs are light only). They are built from the design's card and form patterns and the token doc's dark values.

## 0. Sources and scope

**Design references used:**

| Source | Pages used | What they show |
|---|---|---|
| `Desktop/istigaba/ui/Estijaba (استجابة) — UI UX-Operations Room.pdf` | p01 (ar), p12 (en) | Login (light only) |
| same | p02, p13 | App shell: sidebar, top bar, user block |
| `Desktop/istigaba/ui/Estijaba (استجابة) — UI UX-System Administrator.pdf` | p01 (ar), p13 (en) | Admin login (light only) |
| same | p02, p14 | Admin shell |
| `docs/design/DESIGN_TOKENS.md` v1.1.0 | §2, §5.1–5.3, §6, §7, §8, §9.1–9.3 only | Token spec |

All design frames are 1080 × 675, i.e. the 1440 × 900 web frame (§7.2) scaled by 0.75. Measurements below are converted back to the 1440 frame.

> **2026-12-03: the PDFs are replaced by PNGs** (rules: `docs/design/README.md`; do not read the PDFs). The page numbers in this plan map to:
>
> | PDF pages | PNG (2880 × 1800, i.e. 1440 × 900 at 2×) |
> |---|---|
> | Ops p01 (ar) / p12 (en) | `docs/design/web-ops/01-login.ar.png` / `.en.png` |
> | Ops p02 / p13 | `docs/design/web-ops/02-live-map-priority-queue.{ar,en}.png` (shell) |
> | Admin p01 (ar) / p13 (en) | `docs/design/web-admin/01-login.ar.png` / `.en.png` |
> | Admin p02 / p14 | `docs/design/web-admin/02-user-management.{ar,en}.png` (shell) |
> | Admin p03 | `docs/design/web-admin/03-create-user.{ar,en}.png` (S2) |
>
> The login was re-compared against the PNGs on 2026-12-03; results and the control-height decision are in `docs/progress.md`.

**Not in the designs:**
- No dark-mode frame. Dark values come from the token doc's dark columns only.
- No profile, change-password or register screen in either PDF. The only "إنشاء حساب" in the admin PDF (p03) is the S2 create-user dialog.
- No theme control anywhere: no `system | light | dark` switcher in the login or the shell.

**Screens in scope (all exist today, routes unchanged):** `/login`, the signed-in shell (header and the placeholder home), `/profile`, `/profile/password`.

**Packages:**
- `packages/config`: tokens and the generated CSS.
- `packages/web-ui`: primitives, auth forms, theme script.
- `apps/web-ops`: the app CSS, `index.html`, the shell and the auth pages.
- `apps/web-admin`: see Q1. It renders the same `@istigaba/web-ui` forms, so it changes too unless it is isolated.

**Not touched:** `apps/mobile-*`, `packages/ui`, `packages/mobile-auth`, `apps/api`, `docs/api/openapi.yaml`.

---

## a. What exists today, and how it differs from the token doc

### a.1 `packages/config` (`src/tokens.ts` → `src/generate.ts` → `css/theme.web.css`)

A scripted diff of the doc's §8 CSS blocks against the generated `css/theme.web.css` found the token values already match:

| Block | Doc vars | Generated vars | Different values | Only in doc |
|---|---|---|---|---|
| `:root` | 212 | 219 | 0 | 0 |
| `.dark` | 198 | 213 | 0 | 0 |
| `[data-app="admin"]`, `.dark[data-app="admin"]` | 3 + 3 | 3 + 3 | 0 | 0 |
| `:root:lang(ar)` | 2 | 2 | 0 | 0 |
| `@theme inline` | 169 | 225 | 0 | 0 |

The extra generated variables are exactly the ones §9.3 asks for:
- the mobile chrome tokens `field-header-*` and `tabbar-*`;
- the map, marker, heat and chart mappings;
- `radius-input-m`;
- a few dark keys that repeat the light value (`text-on-chrome`, `sos-*`, `sensitive-header-fg`, `sidebar-restricted*`).

`build-css.ts` is split into `scripts/build-css.ts` + `src/generate.ts`. `css/tailwind-tokens.json` replaces §9.3's `theme.native.css`, because NativeWind v4 was chosen (decision B4). `tokens:check` already fails CI on drift.

**Conclusion:** no token value needs to change. The visual gaps are in the app CSS base layer, the components and the layouts.

### a.2 Web CSS (`apps/web-ops/src/styles/app.css`, same in web-admin)

| Doc §8 | Today | Gap |
|---|---|---|
| `@import "tw-animate-css"` | missing | Only needed for dialog and popover animations (none in S1); see conflict C3 |
| `@custom-variant dark (&:is(.dark *))` | `(&:where(.dark, .dark *))` | Ours also matches `<html class="dark">` itself, with zero specificity. Keep ours (C6) |
| `@layer base`: `* { border-color: var(--border) }` | missing | Borders fall back to `currentColor` where no colour class is given |
| `body { font-size: 14px; line-height: var(--leading-body) }` | `line-height` only, on `html` | Body text is 16 px (browser default) instead of `body` 14/400 |
| `:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px }` | missing; components use shadcn `ring-[3px] ring-ring/50` | The focus ring differs from §7.4 (2 px solid, 2 px offset) |
| `::placeholder { color: var(--text-placeholder) }` | per component only | ok, but not global |
| `.num` (Inter, tabular, `dir=ltr`, isolate) and `.code` (mono) | missing | Rule 6 (emails, phones, numbers) is not applied: emails and phones in the form fields only get `dir="ltr"` |
| `prefers-reduced-motion` block | missing | §7.5 |

### a.3 `index.html` and the theme script

| Doc §8 / §8.2 | Today | Gap |
|---|---|---|
| `<html lang dir data-app="ops\|admin">` | web-admin has `data-app="admin"`; **web-ops has no `data-app`** | Add `data-app="ops"` |
| Inline `<head>` script: reads `istigaba-theme`, toggles `.dark`, sets `color-scheme`; no next-themes | `packages/web-ui/src/theme/head.ts` does exactly this, plus `lang`/`dir` from `istigaba-lang`, and is injected `head-prepend` with a CSP hash. The theme store listens to `matchMedia` changes in `system` mode | None. Keep as is (C7) |

### a.4 Components (`packages/web-ui`) against §8.1 and §6–§7

| Element | Doc | Today |
|---|---|---|
| `Button` default | `h-10 rounded-md font-bold`, hover/pressed tokens, 14/700 | matches, except the 3 px focus ring |
| `Input` | `h-10 rounded-md border-input placeholder:text-text-placeholder`, text 14 | **`rounded-input-m` (10 px, mobile token)**, text 16 (`text-base`), 3 px ring |
| `Card` | `rounded-lg` (12) `border bg-card shadow-none`, padding 16 | **`rounded-xl` (14), padding 24 (`p-6`), gap 24** |
| Form label | `label-web` 12/700, `--text-secondary` | **14/700, `--foreground`** |
| Login heading | `headline-lg` 26/700 | `CardTitle` 20/700 |
| Login hero title | `display-hero` 40/700 | none |
| Top bar | 60 high, `--topbar`, page padding 16 × 20 | about 56 high with `px-6 py-3`; content `max-w-5xl p-6` (24) |
| Segmented control | track `--muted` with `rounded-lg`, inner item `rounded-unit` (7), active `--primary` / `--primary-foreground` | border-only track; active = `--surface-selected` + bold + `--selected-border` |
| Callout | `rounded-input-m` (10) | matches |
| Helper or error text | `caption` 12 | hint 12, error 14/700 |

---

## b. Each design compared with the current screen

The images in your request template were not attached, and the PDFs have no dark, register or profile frame. So each row below compares a PDF page with today's screen: the S1 browser check on 2026-11-27, plus the code. No web code has changed since (`git diff eec3b29..HEAD` touches only validation and dev tooling).

### b.1 Login, light (Ops p01 / p12; Admin p01 / p13)

| Aspect | Design | Today |
|---|---|---|
| **Layout** | Full-height split, 50/50. The hero panel is on the **start** side (right in RTL, left in LTR); the form panel is on the end side. No card, no app header | Centred card under the full app header (logo, app name, theme + language switchers) |
| **Hero panel** | `bg-sidebar` (Ops navy `#0F2A47`; Admin near-black `#0B1420`, already handled by `[data-app="admin"]`) | — |
| Hero: brand | Top: white rounded tile with a pulse icon, plus "استجابة / Estijaba" (≈ 20/700, `text-on-chrome`) | — |
| Hero: title | Vertically centred: "غرفة العمليات" / "إدارة النظام" (`display-hero` 40/700), then a description (≈ 15/400, `text-on-chrome-muted`, max ≈ 420 px) | — |
| Hero: footer | Bottom: access note (caption 12, muted). Admin: with a lock icon | — |
| **Form panel** | `bg-card`. Column ≈ 400 px wide, vertically centred | Card `max-w-md` (448), padding 24, `rounded-xl` |
| Heading | `headline-lg` 26/700: "تسجيل الدخول" / "Log in"; Admin: "تسجيل دخول المدير" / "Administrator log in" | 20/700 "تسجيل الدخول" / "Sign in" |
| Subtitle | 13–14 `text-secondary`: "استخدم حساب المشغل الذي أنشأه مدير النظام." (Admin: "للمصرّح لهم بدور مدير النظام فقط.") | 14 muted: "سجّل الدخول بحسابك للمتابعة إلى …" |
| Labels | 12/700 `text-secondary`, 6–8 px above the field | 14/700 `foreground` |
| Inputs | 40 high, `rounded-md` (9), 1 px `--input`, white, text 14; email shown LTR | 40 high, radius 10, text 16 |
| Password visibility toggle | **not in the design** | Separate outlined "إظهار" button beside the field (C5) |
| Button | Full-width primary, 40 high, `rounded-md`, 14/700: "تسجيل الدخول" / "Log in" | Full width, "دخول" / "Sign in" |
| Under-button note (Ops only) | Lock icon + caption 12 muted: "جلسة آمنة محدودة المدة. تُسجَّل عمليات الإسناد والتعديل والإغلاق في سجل التدقيق." | — |
| Language control | Top end corner of the form panel. Segmented "عربي \| EN", ≈ 36 high; active segment `bg-primary text-primary-foreground`, inactive `bg-card`, `rounded-md`, 1 px `--input` border | Header switcher "العربية \| English", selected = tint + bold |
| Theme control | **none** | Header switcher "حسب النظام \| فاتح \| داكن" (C4) |
| Errors and lockout callouts | Not designed | `Alert` danger/info; restyle only (radius, 12–13 text) |

### b.2 Login, dark (no design frame)

Same layout with dark tokens:
- **Hero:** `--sidebar` dark (Ops `#0C1D31`, Admin `#04070C`).
- **Form panel:** `--card` `#131C2B` on `--background` `#0B1220`.
- **Inputs and text:** inputs with `--input` `#6E7F97` borders; primary button `#8AB4F8` with `#0B1A2E` text.

Today's dark login is a dark card on a dark page, with a light-blue button. Colours are already right; only the layout and type differ.

### b.3 Register

**Not applicable on web.** There is no `/register` route in web-ops or web-admin, and none may be added. FR-001 registration is Citizen-only, and citizens use the mobile app (S1 plan §1 and §5). Neither PDF has a web register frame. Only the mobile citizen design has one, which is Track B. If your image 3 shows a web-ops register screen, it conflicts with the plan; see C1.

### b.4 Signed-in shell and profile (Ops p02 / p13 shell; no profile frame)

| Aspect | Design shell | Today |
|---|---|---|
| Frame | Sidebar 228 px on the start side, `bg-sidebar`; content on `--background`; top bar 60 px `bg-topbar` with a bottom border | One top header bar only, no sidebar |
| Sidebar head | Brand tile + "استجابة" + "غرفة العمليات" (muted) | App name in the header |
| Sidebar nav | Live map, reports, units, alerts, statistics: **none exist in S1** | — |
| Sidebar foot | Divider (`--sidebar-border`); round avatar with the initial; name (14/700, `text-on-chrome`); role ("مشغل غرفة العمليات", caption, muted); sign-out icon button at the end | Header: name, "الملف الشخصي" and "تغيير كلمة المرور" links, outlined "تسجيل الخروج" |
| Top bar start | Page title `title-md` 18/700 + subtitle caption | — |
| Top bar end | Live indicator and bell (S6), language segmented control | Theme + language switchers |
| Content | Padding 16 × 20, cards `rounded-lg`, border, padding 16, no shadow | `max-w-5xl p-6`, card radius 14, padding 24 |
| Profile and password pages | **No design.** Proposed: render them inside the shell with the design's form and card patterns (§c.5) | Card titled "الملف الشخصي" with three fields |

---

## c. Proposed changes

### c.1 `packages/config`
- **No token value changes.**
- `tokens.ts` / `generate.ts`: add nothing unless Q3 adds `scrim` or animation tokens later.
- One new **generated block** (generator change, values from the doc's §8 tail):
  - `@layer base`: border colour default, `body` 14 px + `--leading-body`, the `:focus-visible` 2 px ring with 2 px offset, `::placeholder`.
  - `@layer components`: `.num`, `.code`.
  - The `prefers-reduced-motion` block.

  Emitting these from `generate.ts` into `theme.web.css` keeps both apps identical. The alternative is to keep them hand-written in each app's `app.css`; I recommend generating them, because §8 says each app's CSS only imports the generated file.
- `test/tokens.test.ts`: assert the generated CSS contains the base rules, and keep `tokens:check` green (regenerate and commit).

### c.2 `packages/web-ui` primitives (shadcn overrides per §8.1)

| Component | Change |
|---|---|
| `Input` | `rounded-md`, `text-sm` (14), drop `ring-[3px]` in favour of the global `:focus-visible` outline; `aria-invalid` keeps the `border-destructive` style |
| `Button` | Drop `ring-[3px] ring-ring/50` (global outline); nothing else |
| `Card` | `rounded-lg`, `p-4` (16), `gap-4`, `shadow-none`; `CardTitle` `title-sm` 16/700 |
| `Label` | 12/700 `text-text-secondary` |
| `TextField`, `PasswordField` | Labels as above; hint and error `caption` 12 (error 12/700 `--danger-text`); email/phone inputs get `.num` |
| `PasswordField` toggle | Moves *inside* the input, at the end edge, as a small ghost button. Text or icon per C5. Behaviour unchanged |
| `Alert` (callout) | Unchanged colours; text 13; radius `rounded-input-m` (10) |
| `ThemeSwitcher`, `LanguageSwitcher` | Restyle the shared `Segmented`: track `bg-muted rounded-lg p-1`, items `rounded-unit` 32 high, active `bg-primary text-primary-foreground font-bold` with `aria-pressed`. Short language labels "عربي" / "EN" (new i18n keys `language.arShort` / `language.enShort`, appended) |
| **New `AuthLayout`** | The split login frame: hero (`bg-sidebar text-text-on-chrome`, brand, title, description, footer note) + form panel (`bg-card`) + a top-end slot for the controls. Hero title and copy are props (no strings in web-ui) |
| **New `AppShell`** | The design shell: sidebar 228 px (`bg-sidebar`, brand, `nav` slot, user block), top bar 60 px (`bg-topbar`, title/subtitle slot, actions slot) and content with padding 16 × 20. Props and slots only; each app passes its brand title, nav items and user data |
| **New `UserBlock`** | Avatar initial, name, role label and sign-out button (an icon with `aria-label`, or text per C2). The name links to `/profile` |
| `LoginForm` | Drop the `Card`. Heading `headline-lg` 26/700, subtitle 14 `text-secondary`, full-width button, optional `footnote` prop (lock + caption) |
| `ProfileForm`, `ChangePasswordForm` | Same field styles; actions aligned to the start; max width ≈ 560 px |

### c.3 `apps/web-ops`
- `index.html`: `<html lang="ar" dir="rtl" data-app="ops">`.
- `styles/app.css`: keep `@import 'tailwindcss'`, the generated theme, the `@custom-variant` and `@source`. Remove the hand-written base layer once c.1 generates it.
- `app/layout/RootLayout.tsx` → uses `AppShell`:
  - an empty `nav` in S1, and the brand "استجابة / غرفة العمليات";
  - the top-bar title from the current route (the home placeholder, "الملف الشخصي", "تغيير كلمة المرور");
  - top-bar actions: the language control, plus the theme control per C4;
  - the user block: name from the `['me']` query, role label from i18n.
- **The `/login` route** renders outside the shell, inside `AuthLayout`. This is a layout regrouping only: the paths, guards and redirects stay the same.
- `features/auth`:
  - `UserMenu` is replaced by `UserBlock` wiring; sign-out behaviour is unchanged.
  - The links to Profile and Change password move: the name opens `/profile`, and the profile page links to `/profile/password`.

### c.4 i18n (`packages/i18n`, appended keys only)

**New keys (ar + en):**
- `auth.heroDescription`, `auth.heroFootnote`, `auth.secureSessionNote`.
- `auth.subtitleOps`, or a per-app subtitle key (the current `signInHint` stays for compatibility).
- `language.arShort`, `language.enShort`.
- `roles.dispatcher`, `roles.systemAdministrator` (web role labels).
- `auth.adminTitle` (if Q1 = yes).

**Value changes to existing Track A keys:**
- `auth.submit`: "دخول" → "تسجيل الدخول".
- `auth.signInTitle` (en): "Sign in" → "Log in".

This is copy, not behaviour (C8). The design's English copy and the Arabic designs are the source.

### c.5 Profile and password (no design frame)
- Inside the shell, the page title comes from the top bar ("الملف الشخصي" / "تغيير كلمة المرور") with a one-line subtitle.
- One card (`rounded-lg`, border, padding 16).
- Fields in one column, max ≈ 560 px.
- The primary button at the start.
- Success and error callouts at the top of the card.
- A read-only role row (a pill per §5.7 `role-dispatcher-*` / `role-admin-*`) is **optional**. It is not in S1 and would only show data already in `/me`, so ask first (Q5).

### c.6 Verification after implementation
- **Unit tests:**
  - existing suites updated only where accessible names change (e.g. "العربية" → "عربي");
  - new tests: `data-app="ops"`; base CSS present in the generated file; `AuthLayout` puts the hero on the start side in both directions; the segmented control's active item is shown by `aria-pressed` + weight, not colour alone; no physical-direction classes in the new primitives.
- **Gates:** `pnpm lint`, `typecheck`, `test`, `tokens:check`, both web builds.
- **Browser:**
  - login (ar/en × light/dark), shell, profile and password, at 1440 × 900 and at 768 px, against the real API;
  - side-by-side screenshots against PDF p01, p12 and p02 at the same width;
  - contrast spot checks of the new pairs (hero text on sidebar navy and near-black, both modes) against §12.
- **Behaviour:** no route, API, auth or behaviour change; the auth flow tests stay green unchanged except for labels.

---

## d. Conflicts and open questions (not decided silently)

| # | Conflict | Sources | Options (recommendation first) |
|---|---|---|---|
| **C1** | Your image list includes a **"web-ops register"** screen | S1 plan §1, §5; SRS FR-001 (Citizen self-registration only); no web register frame in either PDF | **(a) No web register screen; restyle only login/shell/profile/password** · (b) you meant the mobile citizen register (Track B, out of scope) |
| **C2** | The designs use icons (brand pulse, lock, sign-out, eye). There is no icon library: `components.json` names lucide, but `lucide-react` is **not installed** and not in `VERSIONS.md` | CLAUDE.md §6 (ask before adding dependencies); DESIGN_TOKENS §8.1 sample uses lucide | **(a) Add `lucide-react`, pinned to the newest release at least two weeks old, in the catalog** · (b) inline SVGs in `web-ui` for the 4–5 icons S1 needs |
| **C3** | §8 imports `tw-animate-css` | Not installed; CLAUDE.md §6 | **(a) Defer to the first slice with dialogs (S2)**; S1 has no animated components · (b) add now |
| **C4** | Designs have **no theme control**, but every frontend must support `system \| light \| dark` | CLAUDE.md §9; DESIGN_TOKENS header ("Theme modes … default system") | **(a) Keep a compact segmented theme control next to the language control (top bar and login corner), styled like it** · (b) put it only in the shell (not on login) · (c) system-only, no control (violates §9 as written) |
| **C5** | The password **visibility toggle is not in the design**, but helps accessibility | S1 implementation; design p01 | **(a) Keep it, moved inside the field as a small ghost button with a text label** · (b) icon-only with `aria-label` (needs C2) · (c) remove it |
| **C6** | `@custom-variant dark` differs: doc `(&:is(.dark *))`, ours `(&:where(.dark, .dark *))` | §8 | **(a) Keep ours**: it also matches `<html class="dark">` and keeps specificity at 0 · (b) copy the doc |
| **C7** | The doc's theme script does not set `lang`/`dir`; ours does (from `istigaba-lang`) and runs under a hashed CSP | §8.2; S0 decision (no flash of the wrong direction) | **(a) Keep ours** (a superset of §8.2) |
| **C8** | Matching the designs changes **copy** (button "دخول" → "تسجيل الدخول", EN "Sign in" → "Log in", new subtitle, hero text, footnotes). Your brief says "visuals only" | Design p01/p12/p13 | **(a) Treat copy as visual and update the strings (append new keys, change two existing Track A values)** · (b) keep the current copy |
| **C9** | **The sidebar shell has no nav items in S1** (map, reports … arrive in S3+) | Design p02; S1 scope | **(a) Build the shell now with an empty nav (brand + user block only)**, so later slices only add items · (b) keep the top-header layout until S3 |
| **C10** | **`apps/web-admin` is not in your scope list, but shares every `web-ui` component.** Restyling `LoginForm`/primitives changes web-admin too | Your scope; Admin PDF p01/p02 provided | **(a) Include web-admin: same work with admin copy and the `data-app="admin"` near-black chrome (tokens already exist)** · (b) web-ops only, with web-admin keeping a temporary old layout (duplicated styles, not recommended) |
| **C11** | Design frames are **light only**; the dark appearance is derived from tokens | DESIGN_TOKENS header (dark values "new") | **(a) Use the token dark values as-is** and screenshot both modes for your review |
| **C12** | `docs/plans/S1.md` §4.5 said the screens were verified against the plan, not the PDFs | Process | **(a) From S2 on, compare each web screen with the PDF page in the browser before closing the slice** (add to the DoD) |

No conflict with `docs/api/openapi.yaml`: nothing in this plan changes requests, responses, paths or error codes.

**Questions:**
- **Q1 (C10):** include web-admin?
- **Q2 (C2):** may I add `lucide-react`?
- **Q3 (C3):** defer `tw-animate-css`?
- **Q4 (C4):** where does the theme control go?
- **Q5 (c.5):** show the role pill on the profile page?
- **Q6 (C8):** may I change the copy?

## e. Execution outline (after approval)

**Commits:**
1. `feat(config): generate web base layer, num/code helpers, reduced motion [NFR-022]`
2. (if C2a) `build(web): add lucide-react [NFR-022]`
3. `feat(i18n): login hero, short language labels, role labels [NFR-022]`
4. `feat(web-ui): design primitives, AuthLayout, AppShell, UserBlock [NFR-022]`
5. `feat(web): S1 screens on the design shell (web-ops[, web-admin]) [FR-002,NFR-022]`
6. `docs: S1 design fix progress [NFR-022]`

**Gates:** per §c.6. Commits use explicit paths, and `git pull --rebase` runs first. I stop before pushing.
