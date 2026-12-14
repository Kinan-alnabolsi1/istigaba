// Field realtime (S6 P5: FR-011; S7 P7: FR-031, FR-032, NFR-002; plan S6-mobile §14.5, Track A
// TB-S7-1). One connection per signed-in session, only while the app is in the foreground (D-32).
// Channels: the rep's own `private-user.{id}` (notifications) and `private-field-unit.{unitId}` (mission
// events). Never chat or operations. Events are hints: they only invalidate TanStack Query caches; a
// mission cancelled or closed by an event shows its state from the refetched detail.
import { REALTIME_CHANNELS, REALTIME_EVENTS } from '@istigaba/api-client';
import {
  createChannelAuthorizer,
  createRealtimeLifecycle,
  reverbConnection,
  startRealtimeClient,
  type RealtimeSubscription,
  type ReverbConnection,
} from '@istigaba/mobile-auth';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useRealtimeStore } from '../stores/realtime.store';
import { api, auth } from './api';

const NOTIFICATIONS = ['notifications'] as const;
const MISSIONS = ['missions'] as const;

const UNIT_EVENTS = [
  REALTIME_EVENTS.assignmentCreated,
  REALTIME_EVENTS.assignmentReassigned,
  REALTIME_EVENTS.assignmentStatusChanged,
  REALTIME_EVENTS.reportStatusChanged,
] as const;

/** Static process.env reads so Expo inlines them; null (REST only) when Reverb is not configured. */
function connection(): ReverbConnection | null {
  return reverbConnection({
    appKey: process.env.EXPO_PUBLIC_REVERB_APP_KEY,
    host: process.env.EXPO_PUBLIC_REVERB_HOST,
    port: process.env.EXPO_PUBLIC_REVERB_PORT,
    scheme: process.env.EXPO_PUBLIC_REVERB_SCHEME,
  });
}

function subscriptions(userId: string, unitId: number | null): RealtimeSubscription[] {
  const list: RealtimeSubscription[] = [
    { channel: REALTIME_CHANNELS.user(userId), events: [REALTIME_EVENTS.notificationCreated] },
  ];
  if (unitId !== null)
    list.push({ channel: REALTIME_CHANNELS.fieldUnit(unitId), events: UNIT_EVENTS });
  return list;
}

function invalidateFor(queryClient: QueryClient, event: string): void {
  // notification.created carries the stored Arabic text: refetch the list instead of rendering it.
  const queryKey = event === REALTIME_EVENTS.notificationCreated ? NOTIFICATIONS : MISSIONS;
  void queryClient.invalidateQueries({ queryKey });
}

function useAppState(): AppStateStatus {
  const [state, setState] = useState<AppStateStatus>(AppState.currentState);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setState);
    return () => subscription.remove();
  }, []);
  return state;
}

/** Mounted once inside the signed-in tree's parent (AuthGate). */
export function useRealtime(): void {
  const queryClient = useQueryClient();
  const signedIn = auth.useSession((s) => s.status === 'signedIn');
  const me = auth.useMe().data;
  const foreground = useAppState() === 'active';
  const reverb = connection();
  const list =
    signedIn && foreground && me && reverb ? subscriptions(me.id, me.field_unit?.id ?? null) : null;
  // The lifecycle restarts the client only when this key changes (another user or unit).
  const key = list ? list.map((s) => s.channel).join('|') : null;

  const lifecycle = useRef<ReturnType<typeof createRealtimeLifecycle> | null>(null);
  const settings = useRef({ reverb, list });
  settings.current = { reverb, list };

  useEffect(() => {
    const current = createRealtimeLifecycle(() => {
      const { reverb: conn, list: subs } = settings.current;
      if (!conn || !subs) return null;
      return startRealtimeClient({
        connection: conn,
        // Signed through the API client's http instance (Bearer + refresh), RN-safe URL (mobile-auth).
        authorize: createChannelAuthorizer(api.http),
        subscriptions: subs,
        onEvent: (event) => invalidateFor(queryClient, event),
        onStatus: (status) => useRealtimeStore.getState().setStatus(status),
        onConnected: () => {
          void queryClient.invalidateQueries({ queryKey: MISSIONS });
          void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS });
        },
      });
    });
    lifecycle.current = current;
    return () => {
      current.dispose();
      useRealtimeStore.getState().setStatus('idle');
    };
  }, [queryClient]);

  useEffect(() => {
    lifecycle.current?.update(key);
    // Signed out, in the background or without Reverb: nothing to show.
    if (key === null) useRealtimeStore.getState().setStatus('idle');
  }, [key]);
}
