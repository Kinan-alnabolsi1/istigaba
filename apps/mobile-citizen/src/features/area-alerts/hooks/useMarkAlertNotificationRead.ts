// Owner Q3: opening an alert's detail marks its unread `geographic_alert` notification read. There is
// no `alert_id` filter (S10-G4), so up to 100 unread alert notifications are read and the one whose
// `alert_id` matches is marked. Fire and forget: the result is never shown, a failure shows nothing
// and never blocks the detail, and the screen does not re-render for it (no mutation state). After a
// mark, everything under ['notifications'] (the bell count, the list, the alerts badge) refetches.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { areaAlertsApi } from '../api/areaAlerts.api';

export const MARK_SCAN_SIZE = 100;

/** Resolves true when a notification was marked, false when none matched. */
export async function markAlertNotificationRead(alertId: string): Promise<boolean> {
  const page = await areaAlertsApi.unreadAlertNotifications(MARK_SCAN_SIZE);
  const rows: unknown = page?.data;
  if (!Array.isArray(rows)) return false;
  const match = page.data.find(
    (n) => n.type === 'geographic_alert' && n.alert_id === alertId && !n.is_read,
  );
  if (!match) return false;
  await areaAlertsApi.markNotificationRead(match.id);
  return true;
}

/** A stable callback; its promise never rejects (false on failure). */
export function useMarkAlertNotificationRead(): (alertId: string) => Promise<boolean> {
  const queryClient = useQueryClient();
  return useCallback(
    async (alertId: string) => {
      try {
        const marked = await markAlertNotificationRead(alertId);
        if (marked) void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        return marked;
      } catch {
        return false;
      }
    },
    [queryClient],
  );
}
