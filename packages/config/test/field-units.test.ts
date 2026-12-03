// FIELD_UNIT_TYPES are the four unit types from the DBML note on field_units.unit_type (S2 Q13).
// The API accepts any contract-valid unit_type; clients offer these four. The Laravel DemoSeeder test
// (apps/api/tests/Database/SeedersTest.php) holds the same four strings.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FIELD_UNIT_TYPES } from '../src';

const dbml = readFileSync(
  fileURLToPath(new URL('../../../docs/erd_v1.1.dbml', import.meta.url)),
  'utf8',
);

describe('FR-021 field unit types', () => {
  it('FR-021 equal the four values in the DBML note on field_units.unit_type, in order', () => {
    const note = /unit_type varchar\(50\) \[not null, note: '([^']+)'\]/.exec(dbml)?.[1];
    expect(note).toBeDefined();
    expect(FIELD_UNIT_TYPES).toEqual((note ?? '').split('|').map((v) => v.trim()));
  });

  it('FR-021 each fits the contract maxLength 50', () => {
    expect(FIELD_UNIT_TYPES).toHaveLength(4);
    for (const type of FIELD_UNIT_TYPES) expect(type.length).toBeLessThanOrEqual(50);
  });
});
