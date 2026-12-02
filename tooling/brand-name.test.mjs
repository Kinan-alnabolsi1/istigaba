// The English product name is "Istigaba" (DESIGN_TOKENS.md §1, brand cleanup). The design PDFs
// still show the retired spelling; it must never reach our code or locale files.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RETIRED = ['Esti', 'jaba'].join(''); // split so this file does not match itself

describe('NFR-022 product name', () => {
  it('NFR-022 the retired English spelling appears nowhere in apps/ or packages/', () => {
    let hits = '';
    try {
      // git grep scans tracked and untracked (non-ignored) files, never node_modules.
      hits = execFileSync(
        'git',
        ['grep', '-I', '-n', '--untracked', '-i', RETIRED, '--', 'apps', 'packages'],
        { cwd: root, encoding: 'utf8' },
      );
    } catch (error) {
      // git grep exits 1 when nothing matches.
      if (error?.status !== 1) throw error;
    }
    expect(hits).toBe('');
  });
});
