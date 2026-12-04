// Zod schemas mirroring the contract (docs/api/openapi.yaml). Messages come from the injected
// translator and use the shared i18n `validation` / `password` namespaces (Track A), so mobile and
// web show the same wording. Field rules (E.164 phone, D-06 password minimum and the 128 maximum for
// new passwords, lengths) come from @istigaba/config, which is pinned to openapi.yaml by Track A's tests.
import {
  EMAIL_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  isE164Phone,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PHONE_MAX_LENGTH,
} from '@istigaba/config';
import { z } from 'zod';
import type { Translate } from './types';

// Empty input reports "required" only, not also a format error.
const isEmail = (value: string) => value === '' || z.email().safeParse(value).success;
const isPhone = (value: string) => value === '' || isE164Phone(value);

function requiredText(t: Translate, max: number) {
  return z
    .string()
    .trim()
    .min(1, { error: t('validation:required') })
    .max(max, { error: t('validation:tooLong') });
}

function email(t: Translate) {
  return requiredText(t, EMAIL_MAX_LENGTH).refine(isEmail, { error: t('validation:email') });
}

// Register and change password only. Login has no maximum (S2 Q18): the server answers 401 for a
// longer password, so the client never blocks sign-in on length.
function newPassword(t: Translate) {
  return z
    .string()
    .min(1, { error: t('validation:required') })
    .min(PASSWORD_MIN_LENGTH, { error: t('validation:passwordMin') })
    .max(PASSWORD_MAX_LENGTH, { error: t('validation:passwordMax') });
}

export function createLoginSchema(t: Translate) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, { error: t('validation:required') })
      .refine(isEmail, { error: t('validation:email') }),
    password: z.string().min(1, { error: t('validation:required') }),
  });
}

export function createRegisterSchema(t: Translate) {
  return z
    .object({
      full_name: requiredText(t, FULL_NAME_MAX_LENGTH),
      email: email(t),
      phone: requiredText(t, PHONE_MAX_LENGTH).refine(isPhone, { error: t('validation:phone') }),
      password: newPassword(t),
      password_confirmation: z.string(),
    })
    .refine((v) => v.password === v.password_confirmation, {
      error: t('password:mismatch'),
      path: ['password_confirmation'],
    });
}

export function createProfileSchema(t: Translate) {
  return z.object({
    full_name: requiredText(t, FULL_NAME_MAX_LENGTH),
    email: email(t),
    // Optional: an empty phone removes it (sent as null).
    phone: z
      .string()
      .trim()
      .max(PHONE_MAX_LENGTH, { error: t('validation:tooLong') })
      .refine(isPhone, { error: t('validation:phone') })
      .transform((v) => (v === '' ? null : v)),
  });
}

export function createChangePasswordSchema(t: Translate) {
  return z
    .object({
      current_password: z.string().min(1, { error: t('validation:required') }),
      new_password: newPassword(t),
      new_password_confirmation: z.string(),
    })
    .refine((v) => v.new_password === v.new_password_confirmation, {
      error: t('password:mismatch'),
      path: ['new_password_confirmation'],
    });
}

export type LoginForm = z.input<ReturnType<typeof createLoginSchema>>;
export type RegisterForm = z.input<ReturnType<typeof createRegisterSchema>>;
export type ProfileForm = z.input<ReturnType<typeof createProfileSchema>>;
/** Parsed profile values: an empty phone becomes `null` (UpdateProfileRequest.phone is nullable). */
export type ProfileFormOutput = z.output<ReturnType<typeof createProfileSchema>>;
export type ChangePasswordForm = z.input<ReturnType<typeof createChangePasswordSchema>>;
