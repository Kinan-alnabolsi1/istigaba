import { describe, expect, it } from 'vitest';
import { areaOf, decide, detectTrack, groupRelevant, notice } from './lib.mjs';

describe('track sync: relevant paths', () => {
  it('labels Track A paths that can affect mobile', () => {
    expect(areaOf('docs/api/openapi.yaml')).toBe('contract');
    expect(areaOf('docs/api/CONTRACT_NOTES_TRACK_B.md')).toBe('contract-docs');
    expect(areaOf('packages/api-types/src/openapi.d.ts')).toBe('api-types');
    expect(areaOf('packages/api-client/src/error-codes.ts')).toBe('api-client');
    expect(areaOf('packages/config/src/validation.ts')).toBe('config');
    expect(areaOf('packages/i18n/src/locales/ar.ts')).toBe('i18n');
    expect(areaOf('docs/plans/S2.md')).toBe('plans');
    expect(areaOf('pnpm-lock.yaml')).toBe('lockfile');
    expect(areaOf('package.json')).toBe('tooling');
  });

  it('ignores Track B files, other Track A apps and nested package.json files', () => {
    for (const p of [
      'apps/mobile-citizen/src/lib/api.ts',
      'packages/ui/src/index.ts',
      'packages/mobile-auth/src/index.ts',
      'docs/plans/S1-mobile.md',
      'docs/progress-mobile.md',
      'apps/web-ops/src/main.tsx',
      'apps/api/app/Modules/Identity/routes.php',
      'apps/mobile-field/package.json',
    ]) {
      expect(areaOf(p), p).toBeNull();
    }
  });

  it('groups relevant paths by area and drops the rest', () => {
    expect(
      groupRelevant([
        'packages/i18n/src/locales/en.ts',
        'apps/mobile-field/app/_layout.tsx',
        'docs/api/openapi.yaml',
        'packages/api-types/src/openapi.d.ts',
      ]),
    ).toEqual({
      contract: ['docs/api/openapi.yaml'],
      'api-types': ['packages/api-types/src/openapi.d.ts'],
      i18n: ['packages/i18n/src/locales/en.ts'],
    });
  });
});

describe('track sync: which track', () => {
  const local = (t) =>
    `Active developer track on this machine: **Track ${t}** (apps/...).\nDo not edit Track A files.`;

  it('reads CLAUDE.local.md and lets ISTIGABA_TRACK override it', () => {
    expect(detectTrack({}, [local('B')])).toBe('B');
    expect(detectTrack({}, [local('A')])).toBe('A');
    expect(detectTrack({ ISTIGABA_TRACK: 'b' }, [local('A')])).toBe('B');
  });

  it('is unknown when nothing states it (a mere mention of Track B does not count)', () => {
    expect(detectTrack({}, [])).toBeNull();
    expect(detectTrack({}, ['Do not edit Track B files.'])).toBeNull();
  });
});

describe('track sync: hook decision', () => {
  const base = { track: 'B', head: 'h2', baselineIsAncestor: true, relevantCount: 1 };

  it('stays silent on Track A or an unknown track', () => {
    expect(decide({ ...base, track: 'A', state: {} }).notify).toBe(false);
    expect(decide({ ...base, track: null, state: {} }).notify).toBe(false);
  });

  it('asks for a first sync when no baseline exists', () => {
    expect(decide({ ...base, state: {} })).toEqual({ notify: true, kind: 'no-baseline' });
  });

  it('notifies about relevant changes once per HEAD', () => {
    expect(decide({ ...base, state: { lastSynced: 'h1' } })).toEqual({
      notify: true,
      kind: 'changes',
    });
    expect(decide({ ...base, state: { lastSynced: 'h1', lastNotifiedHead: 'h2' } }).notify).toBe(
      false,
    );
  });

  it('stays silent when synced at HEAD or nothing relevant changed', () => {
    expect(decide({ ...base, state: { lastSynced: 'h2' } }).notify).toBe(false);
    expect(decide({ ...base, relevantCount: 0, state: { lastSynced: 'h1' } }).notify).toBe(false);
  });

  it('flags a baseline that left the history (e.g. after a rewrite)', () => {
    expect(decide({ ...base, baselineIsAncestor: false, state: { lastSynced: 'h0' } })).toEqual({
      notify: true,
      kind: 'baseline-lost',
    });
  });

  it('builds a notice that names the areas and the command, and promises no automatic edit', () => {
    const text = notice('changes', {
      groups: { contract: ['docs/api/openapi.yaml'], i18n: ['a', 'b'] },
      commits: 2,
      since: 'abcdef123',
    });
    expect(text).toContain('contract (1), i18n (2)');
    expect(text).toContain('/sync-track-a');
    expect(text).toContain('abcdef1');
    expect(notice('no-baseline')).toContain('/sync-track-a');
  });
});
