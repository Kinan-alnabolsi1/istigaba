# Track A → Track B sync workflow

How mobile (Track B) picks up API, contract and shared-package changes from Track A without anyone reading
every diff by hand. Ownership rules are in root `CLAUDE.md` §12. This document covers the mechanics.

## Pieces

| Piece | File | Owner | What it does |
|---|---|---|---|
| Contract | `docs/api/openapi.yaml` → `packages/api-types` | A | Single source of truth. `pnpm api-types:check` (CI) fails when the generated types are stale |
| Error-code catalog | `packages/api-client/src/error-codes.ts` | A | Typed `ApiErrorCode` for exhaustive `Record<ApiErrorCode, …>` mappings. `scripts/error-codes/lib.test.mjs` fails when it drifts from the docs or the backend |
| Error messages | `packages/i18n` `errors` namespace | A | Arabic + English for every `ApiErrorCode`. `packages/web-ui/test/error-codes.test.ts` fails on a missing one |
| Field rules | `packages/config/src/validation.ts` | A | Phone/password/name/email constraints. `packages/config/test/validation.test.ts` pins them to `openapi.yaml` |
| Handoff notes | `docs/api/CONTRACT_NOTES_TRACK_B.md` | A | One "Contract Notes for Track B" section per slice, with Contract / Backend / Tested status per operation |
| Change detection | `scripts/track-sync/` + `.claude/settings.json` (SessionStart hook) | A | Tells a Track B Claude Code session that relevant Track A commits arrived. Never edits code |
| Integration | `.claude/commands/sync-track-a.md` (`/sync-track-a`) | A writes, B runs | Analyses the changes and updates **Track B files only** |
| Environments | `docs/engineering/API_ENVIRONMENTS.md` | A | Prism mock vs real Laravel API |

## Track A: start a session

Track A uses Claude Code (since 2026-12-09). Codex is a supported alternative for Track A.

- **Claude Code:** start in the primary checkout on `main`. Claude Code loads `CLAUDE.md`, `CLAUDE.local.md` and the nested app rules itself.
- **Codex:** the root `AGENTS.md` directs Codex to the same files.

With either agent, confirm Track A and read the slice plan's status section and the Track A progress log before implementation. Check for unpublished `codex/*` or `claude/*` branches and stash entries (`CLAUDE.md` §12.6). Use the same plan approval, testing, Git, and handoff requirements below. The plan and `docs/progress.md` are the handoff between agents.

Use `pnpm sync:status` to inspect relevant changes without updating the sync marker. The SessionStart notice stays silent on Track A. Track B uses Claude Code's SessionStart notice and `/sync-track-a`.

## Track A: every time a contract or shared package changes

1. Contract change (needs explicit approval):
   - edit `openapi.yaml`;
   - run `pnpm api-types:generate`;
   - commit both together, in their own commit (CLAUDE.md §1, §8).
2. New or changed error code:
   - document it in `openapi.yaml` (example or "`<status> \`code\``" prose) or `STATE_TRANSITIONS.md`;
   - add it to `error-codes.ts`;
   - add `errors.<code>` in `ar.ts` and `en.ts`;
   - add it to `apps/api/lang/{ar,en}/errors.php` when the backend emits it.

   `pnpm test` and `pnpm typecheck` fail until all of these agree.
3. Changed field constraint:
   - update `openapi.yaml` (approval) and `packages/config/src/validation.ts`;
   - the config test fails until they match.
4. Every slice (or contract-affecting commit): append or update its "Contract Notes for Track B" section.
   - Fill the status columns from facts: routes in `apps/api`, Pest tests and the last green run. Never mark Backend or Tested from the contract alone.
   - List breaking changes explicitly.
5. Gates (CLAUDE.md §7):

   ```bash
   pnpm lint && pnpm typecheck && pnpm test && pnpm openapi:lint && pnpm api-types:check
   ```

   Then commit with explicit paths, `git pull --rebase origin main` and push. Tell Track B when a shared package or the contract changed (CLAUDE.md §12.5).

## Track B: after every pull

1. Run `git pull --rebase origin main`, then `pnpm install --frozen-lockfile` if `pnpm-lock.yaml` changed.
2. Start (or restart) Claude Code. If relevant Track A commits arrived since the last sync, the SessionStart hook prints:

   > Track A sync: N new commit(s) since abc1234 touch Track A files that can affect mobile: contract (1), i18n (2). Run /sync-track-a to analyse them. Nothing was changed automatically.

3. Run `/sync-track-a`. Right after a pull, `/sync-track-a --since ORIG_HEAD` reviews exactly what that pull brought in.
4. Review the report and the diff, then commit with explicit paths yourself. The command never commits, pushes or switches the API target.

`pnpm sync:status` prints the same change summary without Claude. `pnpm sync:mark [ref]` records a baseline by hand.

### Track B rollout evidence

The Track B developer verified that the Claude Code SessionStart notice appeared and `/sync-track-a` completed successfully. All executed Track B checks passed. The run required no Track B application edits and found no compatibility issues. Some integration tests were skipped because neither Prism nor the real API was running.

The Track B developer supplied the following fields from `pnpm sync:status --json` on the teammate's clone.

```json
{
  "track": "B",
  "branch": "main",
  "upstream": "origin/main",
  "behindUpstream": 0,
  "head": "9d33d6aefbc40c7ec09ceb305f261e9340c24638",
  "baseline": "9d33d6aefbc40c7ec09ceb305f261e9340c24638",
  "baselineSource": "marker",
  "baselineValid": true,
  "commits": []
}
```

The output confirms that the valid recorded baseline matched Track B's `HEAD` at the time of verification. Other Claude Code runtime scenarios remain unverified.

- **Independently verified on GitHub.** `9d33d6a` corrected the retired product name in the field app's design index. All four CI jobs passed at that commit, and the JS job log shows `tooling/brand-name.test.mjs` passed for NFR-022. [Naming correction](https://github.com/Kinan-alnabolsi1/istigaba/commit/9d33d6aefbc40c7ec09ceb305f261e9340c24638) · [CI results](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/47693411019) · [JS test log](https://github.com/Kinan-alnabolsi1/istigaba/actions/runs/47693411019/job/146220824283)
- **Verified in Git.** The shared Claude Code configuration, `/sync-track-a` command, and `scripts/track-sync/` match the versions before the migration.

## Change detection: how it works and its limits

- **State.** One local file, `<git common dir>/istigaba-track-sync.json`, holds `lastSynced` (set by `/sync-track-a` after green checks, or by `pnpm sync:mark`) and `lastNotifiedHead`.
  - The file sits inside `.git/`, so it is never committed.
  - It is shared by all worktrees of the clone.
  - `pnpm sync:status` reads the marker. The SessionStart hook sets `lastNotifiedHead` when it emits a notice. The `mark` subcommand advances `lastSynced` after a completed integration or when invoked manually through `pnpm sync:mark`.
- **Which track.** The hook acts only when `ISTIGABA_TRACK=B` is set, or `CLAUDE.local.md` contains `Active developer track on this machine: **Track B**`. On Track A, or when the track is unknown, it prints nothing.
- **What counts as relevant:** `scripts/track-sync/lib.mjs` `WATCHED`. That covers `docs/api/`, `packages/{api-types,api-client,config,i18n}/`, `docs/plans/` (except `*-mobile.md`), `docs/engineering/`, `docs/progress.md`, `docs/srs.md`, the ERD, root `CLAUDE.md`, tooling, the lockfile and CI. Track B's own paths never count.
- **Notifies at most once per HEAD.** It stays silent when nothing relevant changed since the baseline. It asks for a first sync when no baseline exists, and for a new one when the baseline left the history.
- **When it runs.** Claude Code has no "after git pull" event. The hook runs when a session starts, resumes, clears or compacts.
  - A pull made in a terminal during a running session is detected at the next session start.
  - You can run `/sync-track-a` at any time without waiting for the notice.
- **Integration.** The hook reads Git state, records the notification marker, and emits a notice. `/sync-track-a` handles analysis and edits under its ownership rules, with developer review.
- **Prerequisites.**
  - Node on `PATH`. The hook command uses `$CLAUDE_PROJECT_DIR`, so Claude Code must run hooks through Git Bash (the project default on Windows).
  - The hook comes from the shared `.claude/settings.json`, which Claude Code applies only after the developer trusts the project folder.
  - A hook error is swallowed and never blocks a session.
