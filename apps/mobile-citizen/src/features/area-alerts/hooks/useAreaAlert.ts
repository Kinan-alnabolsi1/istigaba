// One area alert for the detail screen. The contract has no single-alert read (S10-G3), so the alert
// comes from the loaded list (no request at all); when it is not there (e.g. opened from a
// notification) page 1 is fetched once with per_page 100 (owner Q5), then the alert is "no longer
// available". The lookup has its own key so it never changes the list's pages or paging.
import { useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { AreaAlert, AreaAlertsPage } from '../api/areaAlerts.api';
import { findAlert, mergeAlertPages } from '../format';
import { areaAlertsKeys } from './areaAlertsKeys';
import { fetchAlertsPage } from './useAreaAlerts';

export const LOOKUP_PAGE_SIZE = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AreaAlertStatus = 'found' | 'loading' | 'not_found' | 'error';

export interface AreaAlertResult {
  alert: AreaAlert | undefined;
  status: AreaAlertStatus;
  error: unknown;
  retry: () => void;
}

export function useAreaAlert(alertId: string | undefined): AreaAlertResult {
  const queryClient = useQueryClient();
  const valid = typeof alertId === 'string' && UUID.test(alertId);
  const listed = valid
    ? findAlert(
        mergeAlertPages(
          queryClient.getQueryData<InfiniteData<AreaAlertsPage>>(areaAlertsKeys.list)?.pages ?? [],
        ),
        alertId,
      )
    : undefined;

  const lookup = useQuery({
    queryKey: areaAlertsKeys.lookup,
    queryFn: () => fetchAlertsPage(1, LOOKUP_PAGE_SIZE),
    enabled: valid && !listed,
  });
  const looked = useMemo(
    () => (valid && lookup.data ? findAlert(mergeAlertPages([lookup.data]), alertId) : undefined),
    [valid, lookup.data, alertId],
  );

  const retry = () => void lookup.refetch();
  if (!valid) return { alert: undefined, status: 'not_found', error: null, retry };
  const alert = listed ?? looked;
  if (alert) return { alert, status: 'found', error: null, retry };
  if (lookup.isError) return { alert: undefined, status: 'error', error: lookup.error, retry };
  if (lookup.isPending || lookup.isFetching) {
    return { alert: undefined, status: 'loading', error: null, retry };
  }
  return { alert: undefined, status: 'not_found', error: null, retry };
}
