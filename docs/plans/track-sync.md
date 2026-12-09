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

## Codex onboarding for Track A

The owner approved this tooling change on 2026-12-06. Track A uses Codex and Track B continues to use Claude Code. Both tracks work on the shared `main` branch under `CLAUDE.md` §12, including its ownership rules and the scoped exceptions approved in the existing plans.

- Replace the imported root `AGENTS.md` with a short entry point that directs Codex to the canonical `CLAUDE.md`, the clone's `CLAUDE.local.md`, the applicable app rules, and the current plan and progress log.
- Document Track A startup and the distinction between the read-only status command, the notification marker, and the completed-sync baseline in `docs/engineering/TRACK_SYNC.md`.
- Keep the imported Codex hook in a verified local quarantine outside the repository. Copy the historical worktree hooks to the backup and leave those checkouts intact.

The migration diff is limited to `AGENTS.md`, this plan, and `docs/engineering/TRACK_SYNC.md`. The existing Claude Code `/sync-track-a` command and hook continue to serve Track B.

### Acceptance checks

- Verify that `main` advanced to the reviewed commit, the audit-log edit was restored unstaged, and the migration diff contains only the approved paths.
- Check Markdown and diff integrity, run the existing track-sync tests, verify that `pnpm sync:status` leaves the sync marker unchanged, and verify the preserved Claude Code files, contract, app files, and progress logs.
- In fresh Codex sessions at the root and in a Track A app, verify instruction discovery, track recognition, and context reconstruction from the repository. Use read-only scenarios to verify the stop conditions for ownership conflicts, protected paths, and shared-contract changes, along with the plan approval, TDD, validation, and Git rules.
- Confirm the SessionStart notice and `/sync-track-a` in a real Claude Code session on Track B using an agreed baseline or fixture. Record local validation and Track B runtime validation independently.

### Runtime validation for the initial rollout

- **Root-level Codex startup — PASS.** The owner verified a fresh session started from the repository root.
- **Independent app-directory startup — PARTIAL PASS, accepted for the initial rollout.** Codex discovered and interpreted `apps/web-admin/CLAUDE.md` in a session started from the repository root. Starting a fresh session directly in `apps/web-admin` remains unverified.
- **Track B Claude Code runtime — DONE.** The Track B developer confirmed the SessionStart notice, successful `/sync-track-a` completion, and a valid recorded baseline at `9d33d6a`. All executed Track B checks passed. Integration tests requiring an unavailable Prism mock or real API target were skipped. [Track B rollout evidence](../engineering/TRACK_SYNC.md#track-b-rollout-evidence)

## Track A returns to Claude Code (2026-12-09)

The owner moved Track A back to Claude Code. Codex stays available for Track A through `AGENTS.md`.

- `CLAUDE.md` §12.6 records that both tracks use Claude Code, that Codex may work on Track A, and that agent state lives in the repository (slice plan, `docs/progress.md`, `main`), never only in a private branch, worktree or stash.
- `AGENTS.md` now states the primary agent, points Codex to the slice plan's status section, and requires it to ask before adding a dependency or toolchain and to record its state before ending a session.
- `docs/engineering/TRACK_SYNC.md` describes Track A startup for both agents.
- The Codex S3 A03/A04 work found on branch `codex/s3-a03-a04-release-candidate`, the `s3-a04-windows-launcher` worktree and the stash is listed in [S3 §0](S3.md#0-status-review-2026-12-09). Nothing was deleted.
