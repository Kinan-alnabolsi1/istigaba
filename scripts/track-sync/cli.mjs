#!/usr/bin/env node
// Track A → Track B change detection. Read-only except for one local state file inside .git/.
//   node scripts/track-sync/cli.mjs status [--since <ref>] [--json]   relevant Track A changes since the baseline
//   node scripts/track-sync/cli.mjs mark [<ref>]                       record <ref> (default HEAD) as synced
//   node scripts/track-sync/cli.mjs hook                               Claude Code SessionStart hook (Track B only)
// Root shortcuts: `pnpm sync:status`, `pnpm sync:mark`. Docs: docs/engineering/TRACK_SYNC.md.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { WATCHED, decide, detectTrack, groupRelevant, notice } from './lib.mjs';

const STATE_FILE = 'istigaba-track-sync.json';

function git(args, opts = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    ...opts,
  }).trim();
}
function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function repo() {
  const top = git(['rev-parse', '--show-toplevel']);
  const common = resolve(top, git(['rev-parse', '--git-common-dir']));
  return { top, common, statePath: join(common, STATE_FILE) };
}

function readState(statePath) {
  try {
    return JSON.parse(readFileSync(statePath, 'utf8'));
  } catch {
    return {};
  }
}
function writeState(statePath, state) {
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
}

function track(top, common) {
  // CLAUDE.local.md is untracked, so a linked worktree may only have it in the main checkout.
  const candidates = [join(top, 'CLAUDE.local.md'), join(dirname(common), 'CLAUDE.local.md')];
  const texts = candidates.filter((p) => existsSync(p)).map((p) => readFileSync(p, 'utf8'));
  return detectTrack(process.env, texts);
}

function isAncestor(a, b) {
  try {
    git(['merge-base', '--is-ancestor', a, b]);
    return true;
  } catch {
    return false;
  }
}

function changesSince(since) {
  const files = (tryGit(['diff', '--name-only', `${since}..HEAD`]) ?? '')
    .split('\n')
    .filter(Boolean);
  const groups = groupRelevant(files);
  const relevant = Object.values(groups).flat();
  const commits = relevant.length
    ? (
        tryGit([
          'log',
          '--format=%h %ad %an %s',
          '--date=short',
          `${since}..HEAD`,
          '--',
          ...relevant,
        ]) ?? ''
      )
        .split('\n')
        .filter(Boolean)
    : [];
  return { groups, relevant, commits };
}

function status(args) {
  const { top, common, statePath } = repo();
  const state = readState(statePath);
  const sinceIdx = args.indexOf('--since');
  const sinceRef = sinceIdx >= 0 ? args[sinceIdx + 1] : state.lastSynced;
  const head = git(['rev-parse', 'HEAD']);
  const out = {
    track: track(top, common),
    head,
    branch: tryGit(['rev-parse', '--abbrev-ref', 'HEAD']),
    upstream: tryGit(['rev-parse', '--abbrev-ref', '@{upstream}']),
    behindUpstream: Number(tryGit(['rev-list', '--count', 'HEAD..@{upstream}']) ?? 0),
    baseline: null,
    baselineSource: sinceIdx >= 0 ? '--since' : 'marker',
    baselineValid: false,
    groups: {},
    commits: [],
    watched: WATCHED.map((w) => w.prefix),
  };
  if (sinceRef) {
    const sha = tryGit(['rev-parse', '--verify', `${sinceRef}^{commit}`]);
    out.baseline = sha ?? sinceRef;
    out.baselineValid = Boolean(sha) && isAncestor(sha, head);
    if (out.baselineValid)
      Object.assign(out, (({ groups, commits }) => ({ groups, commits }))(changesSince(sha)));
  }
  if (args.includes('--json')) {
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    return;
  }
  const lines = [
    `Track: ${out.track ?? 'unknown (set it in CLAUDE.local.md or ISTIGABA_TRACK)'}`,
    `HEAD: ${head.slice(0, 7)} on ${out.branch}${out.upstream ? `, ${out.behindUpstream} behind ${out.upstream}` : ''}`,
  ];
  if (!out.baseline) {
    lines.push(
      'Baseline: none recorded. Review the current state in full, then run `pnpm sync:mark`.',
    );
  } else if (!out.baselineValid) {
    lines.push(
      `Baseline: ${out.baseline.slice(0, 7)} is not in this branch's history. Review in full, then re-mark.`,
    );
  } else if (out.commits.length === 0) {
    lines.push(`Baseline: ${out.baseline.slice(0, 7)}. No relevant Track A changes since then.`);
  } else {
    lines.push(
      `Baseline: ${out.baseline.slice(0, 7)}. Relevant commits:`,
      ...out.commits.map((c) => `  ${c}`),
    );
    for (const [area, files] of Object.entries(out.groups)) {
      lines.push(`[${area}]`, ...files.map((f) => `  ${f}`));
    }
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

function mark(args) {
  const { statePath } = repo();
  const ref = args[0] ?? 'HEAD';
  const sha = git(['rev-parse', '--verify', `${ref}^{commit}`]);
  const state = readState(statePath);
  writeState(statePath, { ...state, lastSynced: sha, lastSyncedAt: new Date().toISOString() });
  process.stdout.write(
    `Recorded ${sha.slice(0, 7)} as the last Track A sync baseline (${statePath}).\n`,
  );
}

function hook() {
  // Never block or fail a session: any error means "say nothing".
  try {
    const { top, common, statePath } = repo();
    const head = git(['rev-parse', 'HEAD']);
    const state = readState(statePath);
    const baselineIsAncestor = Boolean(state.lastSynced) && isAncestor(state.lastSynced, head);
    const changes = baselineIsAncestor
      ? changesSince(state.lastSynced)
      : { groups: {}, relevant: [], commits: [] };
    const decision = decide({
      track: track(top, common),
      head,
      state,
      baselineIsAncestor,
      relevantCount: changes.commits.length,
    });
    if (!decision.notify) return;
    const text = notice(decision.kind, {
      groups: changes.groups,
      commits: changes.commits.length,
      since: state.lastSynced ?? '',
    });
    writeState(statePath, { ...state, lastNotifiedHead: head });
    process.stdout.write(
      JSON.stringify({
        systemMessage: text,
        hookSpecificOutput: {
          hookEventName: 'SessionStart',
          additionalContext: `${text} Do not run /sync-track-a or edit files for this notice unless the developer asks.`,
        },
      }),
    );
  } catch {
    // silent by design
  }
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'status') status(rest);
else if (command === 'mark') mark(rest);
else if (command === 'hook') hook();
else {
  process.stderr.write('Usage: cli.mjs status [--since <ref>] [--json] | mark [<ref>] | hook\n');
  process.exitCode = 2;
}
