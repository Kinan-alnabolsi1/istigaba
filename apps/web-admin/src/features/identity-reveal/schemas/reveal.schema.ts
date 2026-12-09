// Reveal form rules, mirroring RevealIdentityRequest (FR-037, S4 Q3): a full report UUID, a reason that is
// non-blank after trimming and at most 1000 characters, and the responsibility statement ticked (UI only).
import { z } from 'zod';

export const REASON_MAX = 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const reportIdSchema = z
  .string()
  .trim()
  .regex(UUID, 'web:admin.identityReveal.request.reportIdInvalid');

export const confirmSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'web:admin.identityReveal.confirm.reasonRequired')
    .refine((v) => Array.from(v).length <= REASON_MAX, {
      message: 'web:admin.identityReveal.confirm.reasonTooLong',
    }),
  acknowledged: z.literal(true, {
    error: 'web:admin.identityReveal.confirm.acknowledgeRequired',
  }),
});

/** Characters as the server counts them (code points, after trimming). */
export function reasonLength(reason: string): number {
  return Array.from(reason.trim()).length;
}
