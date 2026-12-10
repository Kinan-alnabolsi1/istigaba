// Live updates (S6-D1, NFR-002, NFR-004): `private-operations` for report changes and the dispatcher's own
// `private-user.{id}` for notifications. Events only invalidate TanStack Query caches; REST stays the source
// of truth, so a missed event is repaired by the refetch after reconnecting.
import { REALTIME_CHANNELS, REALTIME_EVENTS } from '@istigaba/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { realtimeClient } from '../../../lib/realtime';
import { NOTIFICATIONS_KEY } from '../../notifications';
import { useRealtimeStore } from '../../../stores/realtime.store';

/** Query keys the events refresh (kept in sync with the reports, map and notifications features). */
export const LIVE_REPORT_KEYS = [
  ['operations', 'reports'],
  ['operations', 'map'],
] as const;

const REPORT_EVENTS: readonly string[] = [
  REALTIME_EVENTS.reportCreated,
  REALTIME_EVENTS.reportStatusChanged,
];

export function useOperationsRealtime(userId: string | undefined): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const client = realtimeClient();
    if (!client || !userId) {
      useRealtimeStore.getState().setStatus('idle');
      return;
    }
    const refreshReports = () => {
      for (const key of LIVE_REPORT_KEYS) void queryClient.invalidateQueries({ queryKey: key });
    };
    const offOperations = client.subscribe(REALTIME_CHANNELS.operations, (event) => {
      if (REPORT_EVENTS.includes(event)) refreshReports();
    });
    const offUser = client.subscribe(REALTIME_CHANNELS.user(userId), (event) => {
      if (event === REALTIME_EVENTS.notificationCreated) {
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      }
    });
    // After a (re)connection, refetch what may have been missed while offline.
    const offStatus = useRealtimeStore.subscribe((state, previous) => {
      if (state.status === 'connected' && previous.status !== 'connected') {
        refreshReports();
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      }
    });
    const online = () => client.retryNow();
    window.addEventListener('online', online);
    client.connect();
    return () => {
      window.removeEventListener('online', online);
      offStatus();
      offOperations();
      offUser();
      client.disconnect();
    };
  }, [queryClient, userId]);
}
