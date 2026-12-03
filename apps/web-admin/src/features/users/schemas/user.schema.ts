// Create / edit user form rules, mirroring CreateUserRequest / UpdateUserRequest (the API stays the
// authority). Password: length only, 8..128 (D-06, Q18), same constants as every other client.
// Messages are i18n keys, resolved at render.
import {
  EMAIL_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isE164Phone,
} from '@istigaba/config';
import { z } from 'zod';
import { FIELD_UNIT_ROLE, ROLE_ORDER, type RoleName } from '../../../lib/roles';

const base = {
  role: z.enum(ROLE_ORDER as [RoleName, ...RoleName[]]),
  fieldUnitId: z.string(),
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
};

function requireUnitForRepresentative(
  values: { role: RoleName; fieldUnitId: string },
  ctx: z.RefinementCtx,
): void {
  if (values.role === FIELD_UNIT_ROLE && values.fieldUnitId === '') {
    ctx.addIssue({ code: 'custom', path: ['fieldUnitId'], message: 'validation:required' });
  }
}

export const createUserSchema = z
  .object({
    ...base,
    // Never trimmed: passwords are stored exactly as typed.
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, 'validation:passwordMin')
      .max(PASSWORD_MAX_LENGTH, 'validation:passwordMax'),
  })
  .superRefine(requireUnitForRepresentative);

export const editUserSchema = z.object(base).superRefine(requireUnitForRepresentative);

export type CreateUserValues = z.infer<typeof createUserSchema>;
export type EditUserValues = z.infer<typeof editUserSchema>;
