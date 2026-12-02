---
description: Track B only. Analyse Track A changes pulled from main (contract, api-types, api-client, config, i18n, Contract Notes) and update Track B code where the contract makes it unambiguous.
argument-hint: "[--since <ref>]"
allowed-tools: Bash(node scripts/track-sync/cli.mjs:*), Bash(pnpm sync:status:*), Bash(git status:*), Bash(git log:*), Bash(git diff:*), Bash(git show:*), Bash(git rev-parse:*), Bash(git fetch:*), Bash(git rev-list:*), Bash(pnpm install --frozen-lockfile:*), Bash(pnpm --filter:*), Bash(pnpm exec eslint:*), Bash(pnpm exec prettier --check:*), Read, Grep, Glob
---

# /sync-track-a: integrate Track A changes into Track B

You are running on the **Track B (mobile)** machine after the developer pulled `main`. Your job: find which
Track A changes since the last sync affect the mobile apps, update **Track B-owned code** where the contract
makes the change unambiguous, run Track B's checks, and finish with a report. Workflow reference:
`docs/engineering/TRACK_SYNC.md`. Arguments: `$ARGUMENTS` (optional `--since <ref>`, e.g. `--since ORIG_HEAD`
right after `git pull --rebase`).

## Hard rules (apply to every step)

1. **Write only inside Track B's area:**
   - `apps/mobile-citizen/**`, `apps/mobile-field/**`, `packages/ui/**`, `packages/mobile-auth/**`;
   - `docs/plans/*-mobile.md`, `docs/progress-mobile.md`;
   - in `packages/i18n/src/locales/{ar,en}.ts`, only **new keys inside mobile namespaces**. Never edit, rename, reorder or reformat an existing key or namespace.

   Before every edit, check the path against this list. Everything else is Track A-owned. That includes `docs/api/**`, `packages/api-types/**`, `packages/api-client/**`, `packages/config/**`, `packages/web-ui/**`, `apps/api/**`, `apps/web-*/**`, `scripts/**`, `.claude/**`, `.github/**`, `eslint.config.js`, `package.json` (root), `pnpm-workspace.yaml` and `pnpm-lock.yaml`. For those, **report** the needed change and do not edit them.
2. **No invention.**
   - Endpoints, fields, enums, permissions, error codes, WebSocket events and behaviour come only from `docs/api/openapi.yaml`, `docs/api/REALTIME_EVENTS.md`, `docs/api/STATE_TRANSITIONS.md`, `docs/api/CONTRACT_NOTES_TRACK_B.md`, `docs/srs.md` and the shared packages.
   - If those sources disagree or are silent, stop on that item and list it under "Decisions".
3. **No git writes.** Never run `add`, `commit`, `push`, `pull`, `merge`, `rebase`, `reset`, `checkout`, `switch`, `stash`, `clean` or `restore`. If the branch is behind `origin/main`, tell the developer to run `git pull --rebase origin main` and stop.
4. **No dependency or lockfile edits.** If `pnpm-lock.yaml` changed, run `pnpm install --frozen-lockfile` only. A new Track B dependency is a decision for the developer.
5. **Never switch the API target.** Do not edit `.env*` files and do not point the app at the real Laravel API. Prism vs real API is the developer's choice (`docs/engineering/API_ENVIRONMENTS.md`). Do not claim integration with the real backend works unless the developer has it running and you actually exercised it.
6. **Do not overwrite working mobile code.** Make the smallest change that aligns it with the contract, keep the app's structure (its nested `CLAUDE.md`), and leave unrelated code alone. Follow the root `CLAUDE.md` (§3, §4 H1/H5, §9) for every edit.
7. **Uncommitted changes** in the working tree belong to the developer. Do not revert them, and say so in the report if they overlap a file you need to touch.

## Steps

1. **Confirm the track.**
   - Read `CLAUDE.local.md`. It must say `Active developer track on this machine: **Track B**`, or `ISTIGABA_TRACK=B` must be set.
   - If it says Track A or nothing, stop and say why.
   - Read the root `CLAUDE.md` §12 and the nested `CLAUDE.md` of each mobile app.
2. **Git state.**
   - Run `git status --short`, `git rev-parse --abbrev-ref HEAD`, `git fetch origin` and `git rev-list --count HEAD..origin/main`.
   - If behind, stop with the pull instruction (rule 3).
3. **Detect changes.**
   - Run `node scripts/track-sync/cli.mjs status --json $ARGUMENTS`.
   - If the baseline is valid with no relevant commits, report "No relevant Track A changes since <sha>", make no edits, and skip to step 9.
   - With no baseline, or a baseline that is no longer in the history, do a **full review**: treat every watched area as changed and compare the current mobile code against the current contract and shared packages.
4. **Read what changed.** For each area in `groups`, run `git diff <baseline>..HEAD -- <files>` and note:
   - `contract`: operations added/removed/changed (`operationId`, path, method, request/response schemas, status codes, `x-required-roles`, `x-required-permissions`, `x-rate-limited`, `Idempotency-Key`, pagination `page`/`per_page`, filters, `sort`).
   - `contract-docs`:
     - new or changed sections of `docs/api/CONTRACT_NOTES_TRACK_B.md`, read in full, including the **status columns**. "Contract only" means Prism-only, so do not wire it as if the backend existed;
     - `STATE_TRANSITIONS.md`;
     - `REALTIME_EVENTS.md`: channels, events, payloads.
   - `api-types`: removed/renamed schemas or fields that mobile code uses.
   - `api-client`: export changes, behaviour notes, and `API_ERROR_CODES` additions.
   - `config`: new or changed field rules (`src/validation.ts`) or tokens.
   - `i18n`: new `errors` keys, and keys Track B relies on.
   - `plans`, `progress`, `project-rules`, `tooling`, `lockfile`, `ci`: rules or checks that change how Track B must work.
5. **Impact on Track B** (search `apps/mobile-*`, `packages/ui`, `packages/mobile-auth`):
   - **Error handling:**
     - every `Record<ApiErrorCode, …>` / `satisfies` mapping must cover new codes;
     - no hard-coded error strings: messages come from i18n `errors:<code>`;
     - unknown codes fall back to `errors:unknown_error`;
     - `retryAfterSeconds` is used for 429.
   - **Validation:** find duplicated or conflicting rules (phone regexes, `min(8)`, 150/255 lengths, …) and switch them to `@istigaba/config` (`PHONE_E164_PATTERN`, `isE164Phone`, `PASSWORD_MIN_LENGTH`, `FULL_NAME_MAX_LENGTH`, `EMAIL_MAX_LENGTH`).
   - **Requests and responses:** calls to changed paths, methods, bodies and response fields. Use only `@istigaba/api-client` + `@istigaba/api-types` types; never ad-hoc Axios or `fetch`.
   - **Auth and permissions:** token flow (refresh rotation, logout, role mismatch) and role/permission gates against `x-required-*`. UI hiding stays cosmetic.
   - **Realtime:** new or changed channels/events.
   - **Privacy (H1):** no reporter identity on any non-owner surface.
6. **Apply only the unambiguous changes** to Track B files (rule 1).
   - Unambiguous means it follows directly from the contract or a shared export, e.g.: map a new error code, replace a duplicated regex with the shared rule, rename a field the contract renamed, or adjust a type the generated types changed.
   - Anything needing product or UX choices, new screens, new dependencies or a Track A change goes to the report.
   - Add or adjust tests next to changed code, with FR/NFR IDs in their names (root `CLAUDE.md` §3.1).
7. **Run the checks** for every Track B workspace (skip any that do not exist yet and say so):
   - `pnpm --filter mobile-citizen typecheck` and `pnpm --filter mobile-citizen test`;
   - `pnpm --filter mobile-field typecheck` and `pnpm --filter mobile-field test`;
   - `pnpm --filter @istigaba/ui typecheck` and `pnpm --filter @istigaba/mobile-auth typecheck`/`test` when present;
   - `pnpm exec eslint apps/mobile-citizen apps/mobile-field packages/ui packages/mobile-auth`;
   - `pnpm exec prettier --check apps/mobile-citizen apps/mobile-field packages/ui packages/mobile-auth`;
   - if shared packages changed, also `pnpm --filter @istigaba/api-client typecheck` and `pnpm --filter @istigaba/i18n test` (read-only confirmation that Track A's side is green here).

   Report the real output: never say a check passed unless you ran it.
8. **Record the baseline.**
   - Only if every check ran green and no blocker remains, run `node scripts/track-sync/cli.mjs mark`.
   - Otherwise do not mark, so the next session reminds the developer again, and say how to mark manually (`pnpm sync:mark`).
9. **Report** in this exact structure:
   - **Track A changes detected:** baseline → HEAD, commits, and areas. For each relevant change, give its contract status (Contract / Backend / Tested, from Contract Notes).
   - **Track B files modified:** path and one-line reason each, or "none".
   - **Compatibility issues found:** fixed vs open.
   - **Checks executed:** command, then pass/fail/blocked with the reason.
   - **Requests for Track A:** exact file and the change needed, for anything in Track A's area.
   - **Decisions requiring human confirmation.**
   - **Remaining blockers.**
   - **Baseline:** marked at <sha>, or not marked and why.

   End by reminding the developer that nothing was committed, and that the API target (Prism or real) was not changed.
