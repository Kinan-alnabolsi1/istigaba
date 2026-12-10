// Defensive row guard for `AreaAlert` (openapi.yaml): six required fields, no nullable one. A row that
// breaks the contract is dropped, never shown half-filled (plan §5.5). Parsing also strips any field
// the contract does not list (e.g. an unexpected sender), so it can never reach the UI (NFR-012).
import { z } from 'zod';
import type { AreaAlert } from '../api/areaAlerts.api';

const nonEmpty = z.string().refine((text) => text.trim().length > 0);

export const areaAlertSchema = z.object({
  // Hex 8-4-4-4-12 (any version), like `format: uuid`.
  id: z.guid(),
  title: nonEmpty,
  hazard_description: nonEmpty,
  center: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  radius_m: z.number().int(),
  created_at: z.string().refine((value) => Number.isFinite(Date.parse(value))),
});

/** The row as the contract defines it, or null when it breaks the contract. */
export function parseAreaAlert(value: unknown): AreaAlert | null {
  const result = areaAlertSchema.safeParse(value);
  return result.success ? result.data : null;
}
