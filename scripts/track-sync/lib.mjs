// Pure logic for Track A → Track B change detection (no git, no fs). Used by cli.mjs.
// See docs/engineering/TRACK_SYNC.md.

/**
 * Track A–owned paths whose changes can affect the mobile apps, with the label shown to Track B.
 * Prefix match on repo-relative POSIX paths. Order matters: first match wins.
 */
export const WATCHED = [
  { prefix: 'docs/api/openapi.yaml', area: 'contract' },
  { prefix: 'docs/api/', area: 'contract-docs' },
  { prefix: 'packages/api-types/', area: 'api-types' },
  { prefix: 'packages/api-client/', area: 'api-client' },
  { prefix: 'packages/config/', area: 'config' },
  { prefix: 'packages/i18n/', area: 'i18n' },
  { prefix: 'docs/plans/', area: 'plans' },
  { prefix: 'docs/engineering/', area: 'engineering-docs' },
  { prefix: 'docs/progress.md', area: 'progress' },
  { prefix: 'docs/srs.md', area: 'requirements' },
  { prefix: 'docs/erd_v1.1.dbml', area: 'requirements' },
  { prefix: 'CLAUDE.md', area: 'project-rules' },
  { prefix: '.claude/commands/', area: 'tooling' },
  { prefix: '.claude/settings.json', area: 'tooling' },
  { prefix: 'scripts/track-sync/', area: 'tooling' },
  { prefix: 'eslint.config.js', area: 'tooling' },
  { prefix: 'tsconfig.base.json', area: 'tooling' },
  { prefix: 'pnpm-workspace.yaml', area: 'tooling' },
  { prefix: 'package.json', area: 'tooling' },
  { prefix: 'pnpm-lock.yaml', area: 'lockfile' },
  { prefix: '.github/workflows/', area: 'ci' },
];

/** Track B's own plan files (e.g. docs/plans/S1-mobile.md) are not Track A changes. */
const TRACK_B_DOCS = /^docs\/plans\/.*-mobile\.md$|^docs\/progress-mobile\.md$/;

/** Area of a changed path, or null when it does not concern Track B. */
export function areaOf(path) {
  if (TRACK_B_DOCS.test(path)) return null;
  const hit = WATCHED.find((w) =>
    w.prefix.endsWith('/') ? path.startsWith(w.prefix) : path === w.prefix,
  );
  return hit ? hit.area : null;
}

/** Relevant changed paths grouped by area: `{ area: [paths] }`, areas in WATCHED order. */
export function groupRelevant(paths) {
  const groups = {};
  for (const w of WATCHED) {
    for (const p of paths) {
      if (areaOf(p) === w.area && !(groups[w.area] ?? []).includes(p)) {
        (groups[w.area] ??= []).push(p);
      }
    }
  }
  return groups;
}

/**
 * Which track this checkout belongs to. `ISTIGABA_TRACK` (A|B) wins; otherwise the line
 * "Active developer track on this machine: **Track X**" in CLAUDE.local.md. Unknown → null.
 */
export function detectTrack(env, claudeLocalTexts) {
  const fromEnv = String(env.ISTIGABA_TRACK ?? '')
    .trim()
    .toUpperCase();
  if (fromEnv === 'A' || fromEnv === 'B') return fromEnv;
  for (const text of claudeLocalTexts) {
    const m = /track on this machine:\s*\**\s*Track\s*([AB])\b/i.exec(text ?? '');
    if (m) return m[1].toUpperCase();
  }
  return null;
}

/**
 * Hook decision. Returns `{ notify: false }` or `{ notify: true, kind }` where kind is
 * 'no-baseline' | 'baseline-lost' | 'changes'. Notifies at most once per HEAD.
 */
export function decide({ track, head, state, baselineIsAncestor, relevantCount }) {
  if (track !== 'B' || !head) return { notify: false };
  if (state.lastNotifiedHead === head) return { notify: false };
  if (!state.lastSynced) return { notify: true, kind: 'no-baseline' };
  if (state.lastSynced === head) return { notify: false };
  if (!baselineIsAncestor) return { notify: true, kind: 'baseline-lost' };
  return relevantCount > 0 ? { notify: true, kind: 'changes' } : { notify: false };
}

/** One-paragraph notice for the developer and for Claude's context. */
export function notice(kind, { groups = {}, commits = 0, since = '' } = {}) {
  if (kind === 'no-baseline') {
    return 'Track A sync: no sync baseline is recorded in this clone yet. Run /sync-track-a once to review the current Track A contract and shared packages and record a baseline.';
  }
  if (kind === 'baseline-lost') {
    return `Track A sync: the last synced commit ${since.slice(0, 7)} is no longer in this branch's history. Run /sync-track-a to review and record a new baseline.`;
  }
  const areas = Object.entries(groups)
    .map(([area, files]) => `${area} (${files.length})`)
    .join(', ');
  return `Track A sync: ${commits} new commit(s) since ${since.slice(0, 7)} touch Track A files that can affect mobile: ${areas}. Run /sync-track-a to analyse them. Nothing was changed automatically.`;
}
