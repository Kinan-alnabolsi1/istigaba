// Home card badge (FR-005, design 01; owner Q2): the number of unread `geographic_alert`
// notifications, read from `meta.total` of a one-row filtered page. Alerts have no read state of
// their own (S10-G4). The app never guesses: no number while loading, after a failure or when
// `total` is not a non-negative integer.
import { useQuery } from '@tanstack/react-query';
import { areaAlertsApi } from '../api/areaAlerts.api';
import { areaAlertsKeys } from './areaAlertsKeys';

export function useAreaAlertsBadgeQuery() {
  return useQuery({
    queryKey: areaAlertsKeys.badge,
    queryFn: () => areaAlertsApi.unreadAlertNotifications(1),
    select: (page) => page.meta?.total,
  });
}

/** The unread count, or `undefined` when it is not known. */
export function useAreaAlertsBadge(): number | undefined {
  const query = useAreaAlertsBadgeQuery();
  if (query.isError) return undefined;
  const total = query.data;
  return typeof total === 'number' && Number.isInteger(total) && total >= 0 ? total : undefined;
}
