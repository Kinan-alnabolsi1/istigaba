import { PASSWORD_MAX_LENGTH, PHONE_E164_PATTERN } from '@istigaba/config';
import { describe, expect, it } from 'vitest';
import {
  createChangePasswordSchema,
  createLoginSchema,
  createProfileSchema,
  createRegisterSchema,
} from '../src';

// Echo translator: the message is the key itself, so tests can assert on keys.
const t = (key: string) => key;

function issues(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries((result.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]));
}

const validRegister = {
  full_name: 'Sara Ahmad',
  email: 'sara@example.com',
  phone: '+963933123456',
  password: 'secret-123',
  password_confirmation: 'secret-123',
};

describe('auth schemas', () => {
  it('FR-002 login requires a valid email and a password', () => {
    const schema = createLoginSchema(t);
    expect(schema.safeParse({ email: 'sara@example.com', password: 'x' }).success).toBe(true);
    expect(issues(schema.safeParse({ email: '', password: '' }))).toEqual({
      email: 'validation:required',
      password: 'validation:required',
    });
    expect(issues(schema.safeParse({ email: 'not-an-email', password: 'x' }))).toEqual({
      email: 'validation:email',
    });
  });

  it('FR-001 register accepts a valid citizen and trims text', () => {
    const parsed = createRegisterSchema(t).parse({ ...validRegister, full_name: '  Sara Ahmad ' });
    expect(parsed.full_name).toBe('Sara Ahmad');
  });

  it('FR-001 phone must be E.164 (contract note 8)', () => {
    for (const ok of ['+963933123456', '+12025550123', '+4420711138']) {
      expect(PHONE_E164_PATTERN.test(ok)).toBe(true);
    }
    for (const bad of [
      '0933123456',
      '963933123456',
      '+0933123456',
      '+96393312345678901',
      '+963 933',
    ]) {
      expect(PHONE_E164_PATTERN.test(bad)).toBe(false);
      expect(issues(createRegisterSchema(t).safeParse({ ...validRegister, phone: bad }))).toEqual({
        phone: 'validation:phone',
      });
    }
    expect(issues(createRegisterSchema(t).safeParse({ ...validRegister, phone: ' ' }))).toEqual({
      phone: 'validation:required',
    });
  });

  it('FR-001 register requires a password of at least 8 characters', () => {
    const result = createRegisterSchema(t).safeParse({
      ...validRegister,
      password: 'short',
      password_confirmation: 'short',
    });
    expect(issues(result).password).toBe('validation:passwordMin');
  });

  it('FR-001 register rejects a password confirmation mismatch', () => {
    const result = createRegisterSchema(t).safeParse({
      ...validRegister,
      password_confirmation: 'different-1',
    });
    expect(issues(result)).toEqual({ password_confirmation: 'password:mismatch' });
  });

  it('FR-001 register enforces contract lengths', () => {
    const result = createRegisterSchema(t).safeParse({
      ...validRegister,
      full_name: 'a'.repeat(151),
      email: `${'a'.repeat(250)}@x.com`,
    });
    expect(issues(result)).toEqual({
      full_name: 'validation:tooLong',
      email: 'validation:tooLong',
    });
  });

  it('FR-002 profile phone is optional (empty is sent as null) but must be E.164 when set', () => {
    const schema = createProfileSchema(t);
    const base = { full_name: 'Sara', email: 'sara@example.com' };
    expect(schema.parse({ ...base, phone: '  ' }).phone).toBeNull();
    expect(schema.parse({ ...base, phone: '+963933123456' }).phone).toBe('+963933123456');
    expect(issues(schema.safeParse({ ...base, phone: '0933123456' }))).toEqual({
      phone: 'validation:phone',
    });
  });

  it('NFR-006 change password needs the current password and a confirmed new one', () => {
    const schema = createChangePasswordSchema(t);
    expect(
      issues(
        schema.safeParse({
          current_password: '',
          new_password: 'short',
          new_password_confirmation: 'other',
        }),
      ),
    ).toEqual({
      current_password: 'validation:required',
      new_password: 'validation:passwordMin',
      new_password_confirmation: 'password:mismatch',
    });
  });

  // S2 Q18 (CONTRACT_NOTES_TRACK_B "S2 A0"): maxLength 128 on RegisterRequest.password and
  // ChangePasswordRequest.new_password only. Login has no maximum: the server answers 401.
  it('FR-001 NFR-006 new passwords are capped at PASSWORD_MAX_LENGTH on register and change password, not on login', () => {
    expect(PASSWORD_MAX_LENGTH).toBe(128);
    const atMax = 'p'.repeat(PASSWORD_MAX_LENGTH);
    const overMax = 'p'.repeat(PASSWORD_MAX_LENGTH + 1);

    const register = createRegisterSchema(t);
    expect(
      register.safeParse({ ...validRegister, password: atMax, password_confirmation: atMax })
        .success,
    ).toBe(true);
    expect(
      issues(
        register.safeParse({ ...validRegister, password: overMax, password_confirmation: overMax }),
      ),
    ).toEqual({ password: 'validation:passwordMax' });

    const change = createChangePasswordSchema(t);
    const current = 'p'.repeat(PASSWORD_MAX_LENGTH + 20);
    expect(
      change.safeParse({
        current_password: current,
        new_password: atMax,
        new_password_confirmation: atMax,
      }).success,
    ).toBe(true);
    expect(
      issues(
        change.safeParse({
          current_password: current,
          new_password: overMax,
          new_password_confirmation: overMax,
        }),
      ),
    ).toEqual({ new_password: 'validation:passwordMax' });

    expect(
      createLoginSchema(t).safeParse({ email: 'sara@example.com', password: overMax }).success,
    ).toBe(true);
  });
});
