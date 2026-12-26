import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';
export type AlertBody = Schema<'CreateGeographicAlertRequest'>;
export type GeographicAlert = Schema<'GeographicAlert'>;
const key = ['operations', 'alerts'] as const;
export const pageSize = 10;
export function useAlerts(page: number) {
  return useQuery({
    queryKey: [...key, 'history', page],
    queryFn: () =>
      api.request('get', '/operations/alerts', { query: { page, per_page: pageSize } }),
    retry: false,
  });
}
export function useAlert(alertId: string) {
  return useQuery({
    queryKey: [...key, 'detail', alertId],
    queryFn: () => api.request('get', '/operations/alerts/{alertId}', { path: { alertId } }),
    enabled: !!alertId,
    retry: false,
  });
}
export function useSendAlert() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: AlertBody) => api.request('post', '/operations/alerts', { body }),
    retry: false,
    gcTime: 0,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: key });
    },
  });
}
