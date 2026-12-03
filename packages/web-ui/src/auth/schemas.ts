// Client-side rules mirror the contract (openapi.yaml): messages are i18n keys, resolved at render.
// The values come from @istigaba/config (shared with the mobile apps, checked against openapi.yaml).
import {
  EMAIL_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isE164Phone,
} from '@istigaba/config';
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'validation:required').email('validation:email'),
  password: z.string().min(1, 'validation:required'),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(1, 'validation:required')
    .max(FULL_NAME_MAX_LENGTH, 'validation:tooLong'),
  email: z
    .string()
    .trim()
    .min(1, 'validation:required')
    .max(EMAIL_MAX_LENGTH, 'validation:tooLong')
    .email('validation:email'),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || isE164Phone(v), 'validation:phone'),
});
export type ProfileFormValues = z.infer<typeof profileSchema>;
export interface ProfileValues {
  full_name: string;
  email: string;
  phone: string | null;
}

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'validation:required'),
    new_password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, 'validation:passwordMin')
      .max(PASSWORD_MAX_LENGTH, 'validation:passwordMax'),
    confirm: z.string().min(1, 'validation:required'),
  })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'password:mismatch' });
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export interface ChangePasswordValues {
  current_password: string;
  new_password: string;
}
