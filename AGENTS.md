# istigaba — Codex project entry point

Since 2026-12-09 both tracks use **Claude Code** as the primary agent. Codex remains a supported secondary agent for **Track A**. It follows the same rules and leaves the work in a state Claude Code can continue.

1. Read the root [CLAUDE.md](CLAUDE.md). It is the canonical project guidance for Codex and Claude Code, including §12.6 (agents).
2. Read the clone-local `CLAUDE.local.md` and confirm the active track against `CLAUDE.md` §12. Codex works on Track A only. If the marker is missing or ambiguous, names Track B, or conflicts with the requested track or an `ISTIGABA_TRACK` setting, stop and ask the owner before editing.
3. Before implementation, read the tracked `apps/<app>/CLAUDE.md` for each app in scope. Check file ownership before editing. Stop and obtain explicit approval before editing the other track's files, protected project paths, or shared contracts. Apply the specific approval and API-type regeneration requirements in `CLAUDE.md`.
4. Reconstruct the current state from the repository:
   - the current slice plan under `docs/plans/` (for S3, start at [§0 Status review](docs/plans/S3.md#0-status-review-2026-12-09));
   - the latest sections of [docs/progress.md](docs/progress.md);
   - `git log` on `main` and any unpublished `codex/*` or `claude/*` branches and stash entries named in the plan.
   The repository is the handoff between agents. Do not rely on imported conversations or private worktrees.
5. Follow the approved scope, architectural decisions, FR/NFR traceability, tests-first workflow, per-app validation gates, and Git conventions in `CLAUDE.md` and the applicable app rules.
6. Keep scope to the approved plan. Ask the owner before adding a dependency, toolchain or binary (including helper programs in another language), or before widening a task beyond its plan entry.
7. Before ending a session, record the outcome in the slice plan's status section and `docs/progress.md`, and publish finished work to `main` with explicit paths. Name any work that remains on a branch, in a worktree or in a stash, and say why.
8. Follow the [Track A to Track B handoff](docs/engineering/TRACK_SYNC.md) for contract and shared-package changes. Track B uses `/sync-track-a` in Claude Code.

## Context and Token Efficiency

- Read mandatory project guidance and load only task-relevant context. Prefer targeted searches and file reads over broad repository scans. Load optional skills only when directly relevant.
- Use canonical project documentation, including approved plans and progress logs, for continuity across sessions. Avoid restating established instructions or repeating completed investigations. Reuse verified evidence when its relevant inputs remain unchanged.
- Run all mandatory tests and acceptance gates. Keep verbose logs outside the conversation, inspect the relevant results, and report failures or missing evidence.
- Keep progress updates and final reports concise. Include outcomes, evidence, and decisions or blockers that need attention.
