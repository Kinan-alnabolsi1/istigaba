// Map reads (FR-019, FR-021): reporter-free report points and field units (S2 `listFieldUnits`).
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import { commaParams } from '../../../lib/query';

export const MAP_KEY = ['operations', 'map'] as const;

export function useMapPoints() {
  return useQuery({
    queryKey: [...MAP_KEY, 'points'],
    queryFn: async () =>
      (
        await api.request('get', '/operations/reports/map', {
          query: { status: ['open'] },
          config: commaParams,
        })
      ).data,
  });
}

/** Units need `field_unit.view`; without it the layer stays hidden (the API would return 403). */
export function useFieldUnits(enabled: boolean) {
  return useQuery({
    queryKey: ['field-units', 'map'],
    enabled,
    queryFn: async () => (await api.request('get', '/field-units')).data,
  });
}
