// Report type form rules, mirroring CreateReportTypeRequest (category 50, name 100, authority 100). The
// API also collapses inner whitespace and rejects duplicates / the reserved SOS name (409).
import { z } from 'zod';

export const reportTypeSchema = z.object({
  category: z.string().trim().min(1, 'validation:required').max(50, 'validation:tooLong'),
  name: z.string().trim().min(1, 'validation:required').max(100, 'validation:tooLong'),
  responsible_authority: z
    .string()
    .trim()
    .min(1, 'validation:required')
    .max(100, 'validation:tooLong'),
});

export type ReportTypeValues = z.infer<typeof reportTypeSchema>;

/** The category <select> value that switches to a free-text category (S2 Q15). */
export const NEW_CATEGORY = '__new__';
