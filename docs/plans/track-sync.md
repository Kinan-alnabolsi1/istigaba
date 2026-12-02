# Track A → Track B sync workflow (tooling, no FR): plan

> Approved by the owner on 2026-12-02. Owner decisions:
> - **D1:** a typed error-code catalog plus a drift test, with no `openapi.yaml` change.
> - **D2:** the four 409 codes that are only in `STATE_TRANSITIONS.md` are included.
> - **D3:** Arabic and English text for every documented code now, plus a test that fails on a missing translation. No speculative codes.
> - **D4:** add `mock:api:lan`, `dev:api:lan` and web `:mock` scripts.

## Context

Track B (mobile) has to pick up contract and shared-package changes after each `git pull` without reading every diff. The audit found:
- `ApiErrorCode` was hand-written and lacked 11 documented codes. The contract types `Error.code` as a free string, so regenerating types never changes it.
- Field rules lived only in `packages/web-ui`.
- The only handoff notes were plan-time notes in `docs/plans/S1.md`.
- There was no sync command or change detection.
- Each app had a single, hand-edited API URL.

## Changes (Track A files only)

| # | What | Files |
|---|---|---|
| 1 | Error-code catalog (`API_ERROR_CODES`, `ApiErrorCode`, `isApiErrorCode`) and a drift test against `openapi.yaml`, `STATE_TRANSITIONS.md` and `apps/api/lang/*/errors.php` | `packages/api-client/src/error-codes.ts`, `scripts/error-codes/*` |
| 2 | Arabic and English for the 11 added codes; type and runtime check that every code is translated | `packages/i18n/src/locales/{ar,en}.ts`, `packages/web-ui/test/error-codes.test.ts` |
| 3 | Shared field rules, checked against `openapi.yaml`; `web-ui` schemas use them | `packages/config/src/validation.ts`, `packages/web-ui/src/auth/schemas.ts` |
| 4 | Living handoff notes with Contract / Backend / Tested / Reachable status | `docs/api/CONTRACT_NOTES_TRACK_B.md` |
| 5 | `/sync-track-a` command for Track B (writes Track B files only, never commits) | `.claude/commands/sync-track-a.md` |
| 6 | SessionStart notice (Track B only, once per HEAD; state in `.git/`), `pnpm sync:status`, `pnpm sync:mark` | `.claude/settings.json`, `scripts/track-sync/*`, root `package.json` |
| 7 | Prism vs real API: LAN scripts, web `--mode mock` that pins the URL and CSP and prints the active target | root `package.json`, `packages/web-ui/src/vite/api-target.ts`, `apps/web-*/{vite.config.ts,package.json,.env.example}`, `.claude/launch.json` |
| 8 | Workflow and environment docs | `docs/engineering/TRACK_SYNC.md`, `docs/engineering/API_ENVIRONMENTS.md` |

Not changed:
- `openapi.yaml`, `api-types`, `apps/api` and every Track B file.
- Mobile env and scripts: the required changes are documented for Track B in `API_ENVIRONMENTS.md`.

## Follow-up decisions (owner, 2026-12-02)

- **D5:** keep the literal "8" in the i18n `passwordMin` strings.
- **D6:** document 429 `account_locked` on `/me/password` beside `rate_limited`. Allowed only because S1 Q4, `ChangeMyPasswordAction` and `PasswordTest` already confirm it; the backend is unchanged.
- **D7:** prepare the commits; do not push or merge into `main` until the owner approves.

## Commits (approved; not pushed)

Contract, shared packages, tooling and docs go in separate commits (CLAUDE.md §1, §8, §12.5). The D6 contract change needs its own commit with the regenerated types, so there are five:

1. `docs(api): document account_locked 429 on change password [NFR-011,NFR-006]`: `openapi.yaml` and the regenerated `api-types` only.
2. `feat(api-client): typed error-code catalog with drift test [NFR-022]`, with i18n and the web-ui check.
3. `feat(config): shared identity field rules checked against the contract [FR-001,NFR-022]`.
4. `build(tooling): track sync command, session hook and mock/real API scripts [track-sync]`.
5. `docs: contract notes for Track B, sync and environment guides [track-sync]`.

Tell Track B after the push.
