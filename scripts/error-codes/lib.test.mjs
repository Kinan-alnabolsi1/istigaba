import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONTRACT_ERROR_CODES,
  STATE_TRANSITION_ERROR_CODES,
} from '../../packages/api-client/src/error-codes.ts';
import { documentedCodes, laravelLangKeys, missing } from './lib.mjs';

const read = (rel) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), 'utf8');

describe('error codes: parsing', () => {
  it('reads codes from response examples and status-prefixed prose', () => {
    const yaml = [
      '          example:',
      '            code: invalid_credentials',
      '            message: x',
      '        Rejected with 409 `location_consent_required` while consent is off.',
      '        code:',
      '          type: string',
      '          example: report.assign',
      '        Returns 200 `ok_value` and has field `reporter_id`.',
    ].join('\n');
    expect([...documentedCodes(yaml)].sort()).toEqual([
      'invalid_credentials',
      'location_consent_required',
    ]);
  });

  it('reads codes from Markdown table columns headed "<status> `code`" only', () => {
    const md = [
      '| Operation | 404 | 409 `code` | 422 |',
      '|---|---|---|---|',
      '| `assignReport` | unknown | `invalid_state_transition`, `same_unit` | missing `field_unit_id` |',
      '',
      '| Field | Note |',
      '|---|---|',
      '| `mission_status` | `en_route` |',
    ].join('\n');
    expect([...documentedCodes(md)].sort()).toEqual(['invalid_state_transition', 'same_unit']);
  });

  it('reads Laravel lang keys', () => {
    const php = "<?php\nreturn [\n    'not_found' => 'x',\n    'email_taken' => 'y',\n];\n";
    expect([...laravelLangKeys(php)]).toEqual(['not_found', 'email_taken']);
  });
});

describe('error codes: catalog matches the docs and the backend', () => {
  const openapi = documentedCodes(read('docs/api/openapi.yaml'));
  const transitions = documentedCodes(read('docs/api/STATE_TRANSITIONS.md'));
  const contract = new Set(CONTRACT_ERROR_CODES);
  const stateOnly = new Set(STATE_TRANSITION_ERROR_CODES);

  it('every code in openapi.yaml is in CONTRACT_ERROR_CODES, and nothing else is', () => {
    expect(missing(openapi, contract), 'documented but not catalogued').toEqual([]);
    expect(missing(contract, openapi), 'catalogued but not in openapi.yaml').toEqual([]);
  });

  it('codes only in STATE_TRANSITIONS.md are exactly STATE_TRANSITION_ERROR_CODES', () => {
    const documentedOnlyThere = new Set(missing(transitions, openapi));
    expect(missing(documentedOnlyThere, stateOnly), 'documented but not catalogued').toEqual([]);
    expect(missing(stateOnly, documentedOnlyThere), 'catalogued but not documented').toEqual([]);
  });

  it('every code the backend can render (apps/api/lang/*/errors.php) is catalogued', () => {
    const server = new Set([...contract, ...stateOnly]);
    for (const lang of ['ar', 'en']) {
      const keys = laravelLangKeys(read(`apps/api/lang/${lang}/errors.php`));
      expect(keys.size, `${lang} keys`).toBeGreaterThan(0);
      expect(missing(keys, server), `apps/api/lang/${lang}/errors.php`).toEqual([]);
    }
  });
});
