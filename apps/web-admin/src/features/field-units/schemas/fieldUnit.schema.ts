// Field unit form rules, mirroring CreateFieldUnitRequest / UpdateFieldUnitAdminRequest (name 150,
// unit_type 50, GeoPoint ranges). Latitude and longitude are both given or both empty.
import { z } from 'zod';

const coordinate = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (!Number.isNaN(Number(v)) && Number(v) >= min && Number(v) <= max), {
      message: 'web:admin.fieldUnits.coordinateRange',
    });

export const fieldUnitSchema = z
  .object({
    name: z.string().trim().min(1, 'validation:required').max(150, 'validation:tooLong'),
    unit_type: z.string().trim().min(1, 'validation:required').max(50, 'validation:tooLong'),
    availability: z.enum(['available', 'busy', 'offline']),
    latitude: coordinate(-90, 90),
    longitude: coordinate(-180, 180),
  })
  .superRefine((v, ctx) => {
    if ((v.latitude === '') !== (v.longitude === '')) {
      ctx.addIssue({
        code: 'custom',
        path: [v.latitude === '' ? 'latitude' : 'longitude'],
        message: 'web:admin.fieldUnits.bothOrNeither',
      });
    }
  });

export type FieldUnitValues = z.infer<typeof fieldUnitSchema>;

export function toLocation(
  v: FieldUnitValues,
): { latitude: number; longitude: number } | undefined {
  return v.latitude === ''
    ? undefined
    : { latitude: Number(v.latitude), longitude: Number(v.longitude) };
}
