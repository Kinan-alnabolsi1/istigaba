// The shared field rules must equal the constraints written in docs/api/openapi.yaml.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AI_DRAFT_DESCRIPTION_MAX_LENGTH,
  AI_DRAFT_LOCATION_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PHONE_E164_PATTERN,
  PHONE_MAX_LENGTH,
  isE164Phone,
} from '../src';

const openapi = readFileSync(
  fileURLToPath(new URL('../../../docs/api/openapi.yaml', import.meta.url)),
  'utf8',
).split(/\r?\n/);

const indent = (line: string) => line.length - line.trimStart().length;

/** Direct `key: value` children of every schema property named `name` (property lines have no value). */
function propertyRules(name: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  openapi.forEach((line, i) => {
    if (line.trim() !== `${name}:`) return;
    const base = indent(line);
    const rules: Record<string, string> = {};
    for (let j = i + 1; j < openapi.length; j++) {
      const child = openapi[j] ?? '';
      if (child.trim() === '') continue;
      if (indent(child) <= base) break;
      const m = /^(\w+):\s*(.+)$/.exec(child.trim());
      if (m && indent(child) === base + 2)
        rules[m[1] as string] = (m[2] as string).replace(/^'|'$/g, '');
    }
    out.push(rules);
  });
  return out;
}

/** Values of `rule` across all properties named in `names` that declare it. */
function declared(names: string[], rule: string): string[] {
  return names.flatMap((n) => propertyRules(n).flatMap((r) => (r[rule] ? [r[rule]] : [])));
}

describe('NFR-022 shared field rules match openapi.yaml', () => {
  it('FR-016 bounds the editable AI fields without capping source text', () => {
    expect(new Set(declared(['extracted_description'], 'maxLength'))).toEqual(
      new Set([String(AI_DRAFT_DESCRIPTION_MAX_LENGTH)]),
    );
    expect(new Set(declared(['extracted_location_text'], 'maxLength'))).toEqual(
      new Set([String(AI_DRAFT_LOCATION_MAX_LENGTH)]),
    );
    expect(declared(['input_text'], 'maxLength')).toEqual([]);
  });

  it('NFR-022 phone: E.164 pattern and max length on every writable phone', () => {
    const patterns = declared(['phone'], 'pattern');
    expect(patterns.length).toBeGreaterThanOrEqual(4);
    expect(new Set(patterns)).toEqual(new Set([PHONE_E164_PATTERN.source]));
    expect(new Set(declared(['phone'], 'maxLength'))).toEqual(new Set([String(PHONE_MAX_LENGTH)]));
  });

  it('NFR-022 password: minimum length on password and new_password', () => {
    const mins = declared(['password', 'new_password'], 'minLength');
    expect(mins.length).toBeGreaterThanOrEqual(3);
    expect(new Set(mins)).toEqual(new Set([String(PASSWORD_MIN_LENGTH)]));
  });

  it('NFR-006 password: maximum length on every create/change password, none on login', () => {
    // RegisterRequest.password, CreateUserRequest.password, ChangePasswordRequest.new_password carry
    // maxLength; LoginRequest.password deliberately does not (the login action refuses > max with 401).
    const all = [...propertyRules('password'), ...propertyRules('new_password')].filter(
      (r) => r.format === 'password',
    );
    const withMax = all.filter((r) => r.maxLength !== undefined);
    expect(withMax.length).toBe(3);
    expect(new Set(withMax.map((r) => r.maxLength))).toEqual(
      new Set([String(PASSWORD_MAX_LENGTH)]),
    );
    expect(all.length - withMax.length).toBe(1);
    expect(PASSWORD_MAX_LENGTH).toBeGreaterThan(PASSWORD_MIN_LENGTH);
  });

  it('NFR-022 full_name and email: maximum lengths', () => {
    const name = declared(['full_name'], 'maxLength');
    const email = declared(['email'], 'maxLength');
    expect(name.length).toBeGreaterThanOrEqual(4);
    expect(email.length).toBeGreaterThanOrEqual(4);
    expect(new Set(name)).toEqual(new Set([String(FULL_NAME_MAX_LENGTH)]));
    expect(new Set(email)).toEqual(new Set([String(EMAIL_MAX_LENGTH)]));
  });

  it('NFR-022 isE164Phone accepts E.164 numbers only', () => {
    expect(isE164Phone('+963933123456')).toBe(true);
    expect(isE164Phone('+12345678')).toBe(true);
    for (const bad of [
      '0933123456',
      '+0933123456',
      '+1234567',
      '+1234567890123456',
      ' +963933123456',
    ]) {
      expect(isE164Phone(bad), bad).toBe(false);
    }
  });
});
