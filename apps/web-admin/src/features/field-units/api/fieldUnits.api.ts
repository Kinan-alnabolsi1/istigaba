// Field units (FR-021 read, D-37 writes) as server state.
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type FieldUnit = Schema<'FieldUnit'>;
export type UnitAvailability = Schema<'UnitAvailability'>;
export type CreateFieldUnitBody = Schema<'CreateFieldUnitRequest'>;
export type UpdateFieldUnitBody = Schema<'UpdateFieldUnitAdminRequest'>;

export const FIELD_UNITS_KEY = ['admin', 'field-units'] as const;

export interface FieldUnitFilters {
  availability: UnitAvailability | '';
  unitType: string;
}

export function useFieldUnits(filters: FieldUnitFilters = { availability: '', unitType: '' }) {
  return useQuery({
    queryKey: [...FIELD_UNITS_KEY, filters],
    queryFn: async () =>
      (
        await api.request('get', '/field-units', {
          query: {
            ...(filters.availability ? { availability: filters.availability } : {}),
            ...(filters.unitType ? { unit_type: filters.unitType } : {}),
          },
        })
      ).data,
  });
}

export function useCreateFieldUnit() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFieldUnitBody) => api.request('post', '/admin/field-units', { body }),
    onSuccess: () => client.invalidateQueries({ queryKey: FIELD_UNITS_KEY }),
  });
}

export function useUpdateFieldUnit() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: UpdateFieldUnitBody }) =>
      api.request('patch', '/admin/field-units/{fieldUnitId}', { path: { fieldUnitId: id }, body }),
    onSuccess: () => client.invalidateQueries({ queryKey: FIELD_UNITS_KEY }),
  });
}
