// AUDIT_ACTIONS must list exactly the cases of the backend enum App\Modules\Audit\Enums\AuditAction,
// in the same order (S2 Part C: the audit log's action filter). Adding an action on either side without
// the other fails here.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUDIT_ACTIONS } from '../src';

const php = readFileSync(
  fileURLToPath(
    new URL('../../../apps/api/app/Modules/Audit/Enums/AuditAction.php', import.meta.url),
  ),
  'utf8',
);

describe('FR-035 audit actions', () => {
  it('FR-035 equal the backend AuditAction enum values, in order', () => {
    const backend = [...php.matchAll(/^\s*case \w+ = '([a-z_.]+)';/gm)].map((m) => m[1]);
    expect(backend.length).toBeGreaterThanOrEqual(13);
    expect([...AUDIT_ACTIONS]).toEqual(backend);
  });
});
