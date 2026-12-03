// System settings (FR-036) as server state.
import type { Schema } from '@istigaba/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';

export type Setting = Schema<'Setting'>;

export const SETTINGS_KEY = ['admin', 'settings'] as const;

/**
 * Client copy of the per-key ranges (owner, S2 Q10), for immediate feedback only; the API validates
 * every value (SettingKey::min()/max()). Order = display order.
 */
export const SETTING_RANGES = {
  sos_cancel_timeout_seconds: { min: 3, max: 30 },
  location_freshness_minutes: { min: 1, max: 1440 },
  alert_max_radius_m: { min: 100, max: 50000 },
} as const;

export type SettingKey = keyof typeof SETTING_RANGES;

export function isSettingKey(key: string): key is SettingKey {
  return key in SETTING_RANGES;
}

export function useSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: async () => (await api.request('get', '/admin/settings')).data,
  });
}

export function useUpdateSetting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      api.request('put', '/admin/settings/{key}', { path: { key }, body: { value } }),
    onSuccess: () => client.invalidateQueries({ queryKey: SETTINGS_KEY }),
  });
}
