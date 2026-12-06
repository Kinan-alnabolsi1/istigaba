import { useQuery } from '@tanstack/react-query';
import { sosApi } from '../api/sos.api';

export const PUBLIC_SETTINGS_QUERY_KEY = ['public-settings'] as const;

/** `GET /settings/public` (server state). The SOS countdown reads it but never waits for it (Q2). */
export function usePublicSettings() {
  return useQuery({
    queryKey: PUBLIC_SETTINGS_QUERY_KEY,
    queryFn: () => sosApi.getPublicSettings(),
    staleTime: 5 * 60_000,
  });
}
