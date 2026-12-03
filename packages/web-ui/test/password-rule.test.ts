// D-06 / Q18: passwords are length-only (8..128) on create/change; login accepts any length (the server
// answers 401 for an over-long one). No character-class rules.
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@istigaba/config';
import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema } from '../src/auth/schemas';

function changeIssues(newPassword: string): string[] {
  const result = changePasswordSchema.safeParse({
    current_password: 'current-pass',
    new_password: newPassword,
    confirm: newPassword,
  });
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe('NFR-006 password rule (length only)', () => {
  it('NFR-006 a simple 8-character password passes (no digit, symbol or upper case required)', () => {
    expect(changeIssues('a'.repeat(PASSWORD_MIN_LENGTH))).toEqual([]);
  });

  it('NFR-006 7 characters fails with validation:passwordMin', () => {
    expect(changeIssues('a'.repeat(PASSWORD_MIN_LENGTH - 1))).toEqual(['validation:passwordMin']);
  });

  it('NFR-006 the maximum passes and one more fails with validation:passwordMax', () => {
    expect(changeIssues('a'.repeat(PASSWORD_MAX_LENGTH))).toEqual([]);
    expect(changeIssues('a'.repeat(PASSWORD_MAX_LENGTH + 1))).toEqual(['validation:passwordMax']);
  });

  it('NFR-006 leading and trailing spaces are kept as typed', () => {
    const result = changePasswordSchema.parse({
      current_password: ' current ',
      new_password: '  spaced pass  ',
      confirm: '  spaced pass  ',
    });
    expect(result.new_password).toBe('  spaced pass  ');
  });

  it('FR-002 login sets no maximum length', () => {
    const long = 'a'.repeat(PASSWORD_MAX_LENGTH + 50);
    expect(loginSchema.safeParse({ email: 'a@example.com', password: long }).success).toBe(true);
  });
});
