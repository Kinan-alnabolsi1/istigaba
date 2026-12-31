// Live updates (S6-D1, NFR-002, NFR-004): `private-operations` for report changes and the dispatcher's own
// `private-user.{id}` for notifications, through laravel-echo. Events only invalidate TanStack Query caches;
// REST stays the source of truth, so a missed event is repaired by the refetch after reconnecting.
import {
  type ChatMessageCreatedEvent,
  type FieldActionCreatedEvent,
  REALTIME_CHANNELS,
  REALTIME_EVENTS,
} from '@istigaba/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { startRealtime, type RealtimeEcho } from '../../../lib/realtime';
import { useRealtimeStore } from '../../../stores/realtime.store';
import { fieldActionsKey } from '../../dispatch';
import { NOTIFICATIONS_KEY } from '../../notifications';

/** Query keys the events refresh (kept in sync with the reports and map features). */
export const LIVE_REPORT_KEYS = [
  ['operations', 'reports'],
  ['operations', 'map'],
  ['operations', 'statistics'],
  ['operations', 'dispatch'],
  ['field-units'],
] as const;

// Share the session connection even if the detail panel mounts before its parent effect.
let active: RealtimeEcho | null = null;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(echo: RealtimeEcho | null) {
  active = echo;
  listeners.forEach((listener) => listener());
}
export function useChatRealtime(reportId: string | null, refresh: () => void) {
  const echo = useSyncExternalStore(subscribe, () => active);
  const catchUp = useEffectEvent(refresh);
  useEffect(() => {
    if (!echo || !reportId) return;
    const channel = REALTIME_CHANNELS.reportChat(reportId);
    const seen = new Set<string>();
    let live = true;
    echo
      .private(channel)
      .listen(`.${REALTIME_EVENTS.chatMessageCreated}`, (event: ChatMessageCreatedEvent) => {
        if (
          !live ||
          event?.data?.report_id !== reportId ||
          event.event !== REALTIME_EVENTS.chatMessageCreated ||
          !event.event_id ||
          seen.has(event.event_id)
        )
          return;
        if (seen.size >= 256) seen.clear();
        seen.add(event.event_id);
        catchUp();
      })
      .subscribed(() => {
        if (live) catchUp();
      })
      .error(() => {
        if (live) catchUp();
      });
    return () => {
      live = false;
      echo.leave(channel);
    };
  }, [echo, reportId]);
}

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
    publish(echo);
    const touch = () => useRealtimeStore.getState().touch();
    const seenActions = new Set<string>();
    let live = true;
    const refreshFieldActions = (event: FieldActionCreatedEvent) => {
      const id = event?.data?.report_id;
      if (
        !live ||
        typeof id !== 'string' ||
        !id ||
        event.event !== REALTIME_EVENTS.fieldActionCreated ||
        !event.event_id ||
        seenActions.has(event.event_id)
      )
        return;
      if (seenActions.size >= 256) seenActions.clear();
      seenActions.add(event.event_id);
      touch();
      void queryClient.invalidateQueries({ queryKey: fieldActionsKey(id), exact: true });
    };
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
      .listen(`.${REALTIME_EVENTS.alertCreated}`, () => {
        void queryClient.invalidateQueries({ queryKey: ['operations', 'alerts'] });
      })
      .listen(`.${REALTIME_EVENTS.reportCreated}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.reportStatusChanged}`, refreshReports)
      // S7: assignments and unit availability/location (NFR-002, NFR-004).
      .listen(`.${REALTIME_EVENTS.assignmentCreated}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.assignmentReassigned}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.assignmentStatusChanged}`, refreshReports)
      .listen(`.${REALTIME_EVENTS.fieldActionCreated}`, refreshFieldActions)
      .listen(`.${REALTIME_EVENTS.fieldUnitUpdated}`, refreshReports);
    echo
      .private(REALTIME_CHANNELS.user(userId))
      .listen(`.${REALTIME_EVENTS.notificationCreated}`, refreshNotifications);

    // After a (re)connection, refetch what may have been missed while offline.
    const offStatus = useRealtimeStore.subscribe((state, previous) => {
      if (state.status === 'connected' && previous.status !== 'connected') {
        void queryClient.invalidateQueries({ queryKey: ['operations', 'alerts'] });
        for (const key of LIVE_REPORT_KEYS) void queryClient.invalidateQueries({ queryKey: key });
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      }
    });

    return () => {
      live = false;
      publish(null);
      offStatus();
      echo.leave(REALTIME_CHANNELS.operations);
      echo.leave(REALTIME_CHANNELS.user(userId));
      realtime.stop();
    };
  }, [queryClient, userId]);
}
