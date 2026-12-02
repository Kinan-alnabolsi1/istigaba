// Zod schemas mirroring the contract (docs/api/openapi.yaml). Messages come from the injected
// translator and use the shared i18n `validation` / `password` namespaces (Track A), so mobile and
// web show the same wording. Lengths follow RegisterRequest / UpdateProfileRequest.
import { z } from 'zod';
import type { Translate } from './types';

export const PASSWORD_MIN = 8; // D-06
const FULL_NAME_MAX = 150;
const EMAIL_MAX = 255;
const PHONE_MAX = 30;
/** E.164, approved in docs/plans/S1.md (contract note 8), e.g. +963933123456. */
export const PHONE_PATTERN = /^\+[1-9][0-9]{7,14}$/;

// Empty input reports "required" only, not also a format error.
const isEmail = (value: string) => value === '' || z.email().safeParse(value).success;
const isPhone = (value: string) => value === '' || PHONE_PATTERN.test(value);

function requiredText(t: Translate, max: number) {
  return z
    .string()
    .trim()
    .min(1, { error: t('validation:required') })
    .max(max, { error: t('validation:tooLong') });
}

function email(t: Translate) {
  return requiredText(t, EMAIL_MAX).refine(isEmail, { error: t('validation:email') });
}

function newPassword(t: Translate) {
  return z
    .string()
    .min(1, { error: t('validation:required') })
    .min(PASSWORD_MIN, { error: t('validation:passwordMin') });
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
      full_name: requiredText(t, FULL_NAME_MAX),
      email: email(t),
      phone: requiredText(t, PHONE_MAX).refine(isPhone, { error: t('validation:phone') }),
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
    full_name: requiredText(t, FULL_NAME_MAX),
    email: email(t),
    // Optional: an empty phone removes it (sent as null).
    phone: z
      .string()
      .trim()
      .max(PHONE_MAX, { error: t('validation:tooLong') })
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
