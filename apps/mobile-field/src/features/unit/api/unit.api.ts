// The representative's own unit (openapi.yaml: updateMyFieldUnit, FR-021; x-required-roles Field Unit
// Representative, x-required-permissions field_unit.update_own, x-ownership: only the caller's unit).
// The contract has no field-audience read of the unit (S7-G1): the only source of its state in this
// app is the 200 FieldUnit of this PATCH. Nothing here may read the state any other way.
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type FieldUnit = Schema<'FieldUnit'>;
export type UnitAvailability = Schema<'UnitAvailability'>;
export type UpdateFieldUnitRequest = Schema<'UpdateFieldUnitRequest'>;

export const unitApi = {
  /**
   * PATCH /field/unit with `availability` and/or `location` only (minProperties 1,
   * additionalProperties false). Availability and location are sent as separate calls by this app:
   * the contract does not tie them together (D-21: no automatic availability).
   */
  update(body: UpdateFieldUnitRequest): Promise<FieldUnit> {
    return api.request('patch', '/field/unit', { body });
  },
};
