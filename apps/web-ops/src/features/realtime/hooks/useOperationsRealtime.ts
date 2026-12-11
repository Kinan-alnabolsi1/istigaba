// Live updates (S6-D1, NFR-002, NFR-004): `private-operations` for report changes and the dispatcher's own
// `private-user.{id}` for notifications, through laravel-echo. Events only invalidate TanStack Query caches;
// REST stays the source of truth, so a missed event is repaired by the refetch after reconnecting.
import { REALTIME_CHANNELS, REALTIME_EVENTS } from '@istigaba/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { startRealtime } from '../../../lib/realtime';
import { useRealtimeStore } from '../../../stores/realtime.store';
import { NOTIFICATIONS_KEY } from '../../notifications';

/** Query keys the events refresh (kept in sync with the reports and map features). */
export const LIVE_REPORT_KEYS = [
  ['operations', 'reports'],
  ['operations', 'map'],
  ['operations', 'dispatch'],
  ['field-units'],
] as const;

export function useOperationsRealtime(userId: string | undefined): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const realtime = startRealtime();
    if (!realtime) {
      useRealtimeStore.getState().setStatus('idle');
      return;
    }
    const { echo } = realtime;
    const touch = () => useRealtimeStore.getState().touch();
    const refreshReports = () => {
      touch();
      for (const key of LIVE_REPORT_KEYS) void queryClient.invalidateQueries({ queryKey: key });
    };
    const refreshNotifications = () => {
      touch();
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
    };

    echo
      .private(REALTIME_CHANNELS.operations)
      .listen(`.${REALTIME_EVENTS.reportCreated}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.reportStatusChanged}`, refreshReports)
      // S7: assignments and unit availability/location (NFR-002, NFR-004).
      .listen(`.${REALTIME_EVENTS.assignmentCreated}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.assignmentReassigned}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.assignmentStatusChanged}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.fieldUnitUpdated}`, refreshReports);
    echo
      .private(REALTIME_CHANNELS.user(userId))
      .listen(`.${REALTIME_EVENTS.notificationCreated}`, refreshNotifications);

    // After a (re)connection, refetch what may have been missed while offline.
    const offStatus = useRealtimeStore.subscribe((state, previous) => {
      if (state.status === 'connected' && previous.status !== 'connected') {
        for (const key of LIVE_REPORT_KEYS) void queryClient.invalidateQueries({ queryKey: key });
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      }
    });

    return () => {
      offStatus();
      echo.leave(REALTIME_CHANNELS.operations);
      echo.leave(REALTIME_CHANNELS.user(userId));
      realtime.stop();
    };
  }, [queryClient, userId]);
}
