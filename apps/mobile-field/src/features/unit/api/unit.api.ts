// The representative's own unit (openapi.yaml, FR-021; x-required-roles Field Unit Representative,
// x-required-permissions field_unit.update_own, x-ownership: only the caller's unit):
// getMyFieldUnit (GET, S7-G1) reads its current availability and location; updateMyFieldUnit (PATCH)
// changes them. A representative not linked to a unit gets 403 `forbidden` on both.
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type FieldUnit = Schema<'FieldUnit'>;
export type UnitAvailability = Schema<'UnitAvailability'>;
export type UpdateFieldUnitRequest = Schema<'UpdateFieldUnitRequest'>;

export const unitApi = {
  /** GET /field/unit: the unit's current availability, location and `location_updated_at`. */
  get(): Promise<FieldUnit> {
    return api.request('get', '/field/unit');
  },
  /**
   * PATCH /field/unit with `availability` and/or `location` only (minProperties 1,
   * additionalProperties false). Availability and location are sent as separate calls by this app:
   * the contract does not tie them together (D-21: no automatic availability).
   */
  update(body: UpdateFieldUnitRequest): Promise<FieldUnit> {
    return api.request('patch', '/field/unit', { body });
  },
};
