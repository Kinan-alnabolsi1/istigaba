# API environments: Prism mock vs real Laravel API

Every frontend talks to exactly one of two API targets. The developer chooses the target explicitly, through the start script. Nothing switches it automatically: not a `git pull`, not a push, and not an endpoint that appears in `openapi.yaml`.

| Target | What answers | Base URL (from this PC) | Path prefix | Data |
|---|---|---|---|---|
| **Prism mock** | `prism mock docs/api/openapi.yaml` | `http://127.0.0.1:4010` | none (Prism serves at the root) | contract examples only; nothing persists |
| **Real API** | Laravel (`apps/api`) | `http://127.0.0.1:8000/api/v1` | `/api/v1` | your local PostgreSQL |

Pushing to GitHub **deploys nothing**. A Laravel route exists only where someone runs `apps/api`. The project has two environments: local and production (CLAUDE.md §2).

## Server scripts (root `package.json`)

| Script | Binds | Use it for |
|---|---|---|
| `pnpm mock:api` | 127.0.0.1:4010 | web apps, Android emulator (`10.0.2.2`), iOS simulator on the same PC |
| `pnpm mock:api:lan` | 0.0.0.0:4010 | a physical phone on the same Wi-Fi |
| `pnpm dev:api` | 127.0.0.1:8000 | web apps and emulators on the same PC |
| `pnpm dev:api:lan` | 0.0.0.0:8000 | a physical phone, or another developer's machine, on the same trusted LAN |

The LAN variants expose the server to the whole network:
- Use them only on a private network you trust, and stop them when you are done.
- The first run triggers a Windows Defender Firewall prompt for `node.exe` (Prism) or `php.exe` (Laravel). Allow **Private networks** only.
- Alternatively, add an inbound rule for TCP 4010 / 8000 on the Private profile.

## Web apps (Track A)

| Script | Target | Variable read |
|---|---|---|
| `pnpm dev:web-ops` / `pnpm dev:web-admin` | real API | `VITE_API_BASE_URL` |
| `pnpm dev:web-ops:mock` / `pnpm dev:web-admin:mock` | Prism mock | `VITE_MOCK_API_BASE_URL` (default `http://127.0.0.1:4010`) |

- Both variables live in the app's `.env` (copy `.env.example`).
- Mock mode is Vite `--mode mock`. `@istigaba/web-ui/vite/api-target` pins `import.meta.env.VITE_API_BASE_URL` to the mock URL, so a real URL in `.env` cannot leak in.
- The CSP `connect-src` follows the active target.
- The dev server prints the active target (`➜  API target: Prism mock …` or `real Laravel API …`) when it starts.
- App code still reads only `import.meta.env.VITE_API_BASE_URL` through `src/lib/api.ts`.
- Browser calls to the real API need the web origin in `CORS_ALLOWED_ORIGINS` (`apps/api/.env`). The defaults cover `localhost`/`127.0.0.1` on ports 5173 and 5174.

## Mobile apps (Track B owns these files)

The mobile apps read `process.env.EXPO_PUBLIC_API_BASE_URL` in `src/lib/api.ts`. Track B sets up the two targets in its own files. The recommended shape mirrors the web:

- `apps/mobile-*/.env.example` documents two variables:
  - `EXPO_PUBLIC_API_BASE_URL` (real API, with the `/api/v1` suffix);
  - `EXPO_PUBLIC_MOCK_API_BASE_URL` (Prism, **no** `/api/v1`).
- An explicit selector, `EXPO_PUBLIC_API_TARGET=mock|api`, is set by two scripts, e.g. `start:mock` and `start:api`. Expo loads only `.env`, `.env.local` and `.env.<NODE_ENV>` files, so the scripts set the variable themselves.
- `src/lib/api.ts` picks the URL from `EXPO_PUBLIC_API_TARGET`. If the selected URL is empty, it fails loudly with a dev-only message instead of silently falling back to the other target.
- Development builds show a localized badge only for Prism. The real API has no overlay in either app (owner decision, 31 December 2026). The explicit API selector and release guard are unchanged.

Host addresses from a phone or emulator:

| Device | Prism | Laravel |
|---|---|---|
| Android emulator | `http://10.0.2.2:4010` | `http://10.0.2.2:8000/api/v1` |
| iOS simulator | `http://127.0.0.1:4010` | `http://127.0.0.1:8000/api/v1` |
| Physical phone, same Wi-Fi | `http://<PC LAN IP>:4010` with `pnpm mock:api:lan` | `http://<PC LAN IP>:8000/api/v1` with `pnpm dev:api:lan` |

`localhost` and `10.0.2.2` always mean **the machine running the emulator**, never the other developer's PC. To use Track A's backend from Track B's machine, Track A must run `pnpm dev:api:lan`, and Track B must use Track A's LAN IP. Otherwise, run the API locally (below).

Native apps are not subject to CORS. The Laravel rate limits are keyed by IP when unauthenticated, so every device behind one NAT shares the same login/register budget.

## What must be running for real-API testing

1. PostgreSQL 18 + PostGIS 3.7, with the dev DB created by `pnpm db:setup` (once).
2. `apps/api/.env` from `.env.example`, with:
   - `DB_*`;
   - `JWT_SECRET` (`php artisan jwt:secret`);
   - `ADMIN_*` for the first administrator;
   - `DEMO_USER_PASSWORD` (8+ characters) for the demo accounts, local only;
   - `APP_URL` matching the host clients use.
3. `php artisan migrate` and `php artisan db:seed`: roles, permissions, first admin, report types and system settings, plus the demo accounts when `APP_ENV=local`. On another environment, add them with `php artisan db:seed --class=DemoSeeder` (it refuses production).
4. `pnpm dev:api` (or `dev:api:lan`).

   Check it with `GET <base>/health`. That route is outside `/api/v1`, e.g. `http://127.0.0.1:8000/health`.
5. From S6, also Reverb and the queue worker (realtime events are broadcast from the `broadcasts` queue):
   - `apps/api/.env`: `BROADCAST_CONNECTION=reverb` and `REVERB_APP_ID/KEY/SECRET` (generate your own key and secret), `REVERB_HOST=127.0.0.1`, `REVERB_PORT=8080`, `REVERB_SCHEME=http`;
   - `cd apps/api && php artisan reverb:start --host=127.0.0.1 --port=8080` (or `--host=0.0.0.0` for devices on the LAN);
   - `cd apps/api && php artisan queue:work --queue=broadcasts,notifications,alerts,default --sleep=1`;
   - Web Ops: `VITE_REVERB_APP_KEY` (same key), `VITE_REVERB_HOST/PORT/SCHEME` in `apps/web-ops/.env`. Empty key = no live updates (Prism mode);
   - Mobile: Android emulator `10.0.2.2:8080`, scheme `http`; production `wss` on 443. Channel auth is `POST <API origin>/broadcasting/auth`, outside `/api/v1`.

   For S8 engineering with gates off, use `pnpm dev:ai`. For the Windows [Expo demonstration](../ai-service/s8-expo-demo.md), use `node scripts/s8-demo.mjs --serve` in place of the separate API, AI, Reverb, worker and Web Ops commands. The launcher uses the dedicated inference environment and process-only switches. It never binds the AI service to the LAN.

A feature is ready for real-API testing only when `docs/api/CONTRACT_NOTES_TRACK_B.md` marks it **Backend** and **Tested**, *and* the steps above are running on a host your device can reach. "Contract: yes" alone means Prism only.

## Prism tips

- Prism returns the first example of the first 2xx response. Ask for another one with the request header `Prefer: code=401` or `Prefer: example=account_locked`.
- Prism validates requests against the contract (`--errors`). A 422 from Prism means the request does not match `openapi.yaml`.
- Prism keeps no state: a created report will not appear in a later list.

## Demo accounts (DemoSeeder, dev only)

All demo accounts share the password from your local `DEMO_USER_PASSWORD`. It is never committed. Units have Damascus coordinates.

| Email | Role | Field unit (type) | Active |
|---|---|---|---|
| `dispatcher@demo.istigaba.test` | Dispatcher | — | yes |
| `police.rep@demo.istigaba.test` | Field Unit Representative | شرطة المزة 2 (شرطة) | yes |
| `civil.rep@demo.istigaba.test` | Field Unit Representative | دفاع مدني المزة 1 (دفاع مدني) | yes |
| `ambulance.rep@demo.istigaba.test` | Field Unit Representative | إسعاف المواساة 2 (إسعاف) | yes |
| `traffic.rep@demo.istigaba.test` | Field Unit Representative | مرور المزة 1 (مرور) | **no**: login returns 403 `account_deactivated` |
| `citizen1@demo.istigaba.test` | Citizen | — | yes |
| `citizen2@demo.istigaba.test` | Citizen | — | yes |

The System Administrator is the first admin from `ADMIN_*`. The seeder is idempotent: a second run creates nothing new and never changes an existing account.
