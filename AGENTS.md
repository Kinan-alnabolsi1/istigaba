# istigaba — Codex project entry point

1. Read the root [CLAUDE.md](CLAUDE.md). It is the canonical shared project guidance for Codex and Claude Code.
2. Read the clone-local `CLAUDE.local.md` and confirm the active track against `CLAUDE.md` §12 and any applicable approved plan exceptions. Track A uses Codex and Track B uses Claude Code on the shared `main` branch. If the marker is missing or ambiguous, or conflicts with the requested track or an `ISTIGABA_TRACK` setting, stop and ask the owner before editing.
3. Before implementation, read the tracked `apps/<app>/CLAUDE.md` for each app in scope. Check file ownership before editing. Stop and obtain explicit approval before editing the other track’s files, protected project paths, or shared contracts. Apply the specific approval and API-type regeneration requirements in `CLAUDE.md`.
4. Reconstruct current context from the working tree, the applicable approved plan under `docs/plans/`, the active track’s progress log, and the authoritative references in `CLAUDE.md` §1. Use imported conversations as historical context.
5. Follow the approved scope, architectural decisions, FR/NFR traceability, tests-first workflow, per-app validation gates, and Git conventions in `CLAUDE.md` and the applicable app rules. Apply those requirements when using optional plugins and skills.
6. Follow the [Track A to Track B handoff](docs/engineering/TRACK_SYNC.md) for contract and shared-package changes. Use its existing contract notes and verification status. Track B continues to use `/sync-track-a` in Claude Code.

## Context and Token Efficiency

- Read mandatory project guidance and load only task-relevant context. Prefer targeted searches and file reads over broad repository scans. Load optional skills only when directly relevant.
- Use canonical project documentation, including approved plans and progress logs, for continuity across sessions. Avoid restating established instructions or repeating completed investigations. Reuse verified evidence when its relevant inputs remain unchanged.
- Run all mandatory tests and acceptance gates. Keep verbose logs outside the conversation, inspect the relevant results, and report failures or missing evidence.
- Keep progress updates and final reports concise. Include outcomes, evidence, and decisions or blockers that need attention.
