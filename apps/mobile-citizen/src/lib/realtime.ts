// Citizen realtime (S6 P4: FR-010, FR-011; plan S6-mobile §6.C, §14). One connection per signed-in
// session, only while the app is in the foreground (D-32: no background delivery). Subscribes to the
// citizen's own `private-user.{id}`; the open chat joins `private-report-chat.{id}` on the same
// connection through `useRealtimeClient` (S9 P4-RT). Events are hints: they only invalidate TanStack
// Query caches, and the screens refetch over REST.
import { REALTIME_CHANNELS, REALTIME_EVENTS } from '@istigaba/api-client';
import {
  createChannelAuthorizer,
  createRealtimeLifecycle,
  reverbConnection,
  startRealtimeClient,
  type RealtimeClient,
  type ReverbConnection,
} from '@istigaba/mobile-auth';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useRealtimeStore } from '../stores/realtime.store';
import { api, auth } from './api';

const NOTIFICATIONS = ['notifications'] as const;
const MY_REPORTS = ['my-reports'] as const;
const AREA_ALERTS = ['area-alerts'] as const;

const CITIZEN_EVENTS = [
  REALTIME_EVENTS.notificationCreated,
  REALTIME_EVENTS.geographicAlertReceived,
  REALTIME_EVENTS.reportStatusChanged,
  REALTIME_EVENTS.assignmentCreated,
  REALTIME_EVENTS.assignmentReassigned,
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

function queryKeyFor(event: string): readonly string[] {
  // notification.created carries the stored Arabic text: refetch the list instead of rendering it.
  if (event === REALTIME_EVENTS.notificationCreated) return NOTIFICATIONS;
  // S10-G8: an alert also sends notification.created, which refreshes the badge. Only the alerts list
  // is left to this event, so the badge is not read twice.
  if (event === REALTIME_EVENTS.geographicAlertReceived) return AREA_ALERTS;
  return MY_REPORTS;
}

function invalidateFor(queryClient: QueryClient, event: string): void {
  void queryClient.invalidateQueries({ queryKey: queryKeyFor(event) });
}

function useAppState(): AppStateStatus {
  const [state, setState] = useState<AppStateStatus>(AppState.currentState);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setState);
    return () => subscription.remove();
  }, []);
  return state;
}

// The running client, for screens that join a channel of their own. Not in a store: it is a connection,
// not state. Null while signed out, in the background or without Reverb.
let runningClient: RealtimeClient | null = null;
const clientListeners = new Set<() => void>();

function publishClient(client: RealtimeClient | null): void {
  runningClient = client;
  for (const listener of [...clientListeners]) listener();
}

function subscribeToClient(listener: () => void): () => void {
  clientListeners.add(listener);
  return () => clientListeners.delete(listener);
}

/** The app's one realtime client, or null. A new one after each return to the foreground. */
export function useRealtimeClient(): RealtimeClient | null {
  return useSyncExternalStore(subscribeToClient, () => runningClient);
}

/** Mounted once inside the signed-in tree's parent (AuthGate). */
export function useRealtime(): void {
  const queryClient = useQueryClient();
  const signedIn = auth.useSession((s) => s.status === 'signedIn');
  const userId = auth.useMe().data?.id;
  const foreground = useAppState() === 'active';
  const reverb = connection();
  const channel =
    signedIn && foreground && userId && reverb ? REALTIME_CHANNELS.user(userId) : null;

  const lifecycle = useRef<ReturnType<typeof createRealtimeLifecycle> | null>(null);
  const settings = useRef({ reverb, channel });
  settings.current = { reverb, channel };

  useEffect(() => {
    const current = createRealtimeLifecycle(() => {
      const { reverb: conn, channel: name } = settings.current;
      if (!conn || !name) return null;
      const client = startRealtimeClient({
        connection: conn,
        // Signed through the API client's http instance (Bearer + refresh), RN-safe URL (mobile-auth).
        authorize: createChannelAuthorizer(api.http),
        subscriptions: [{ channel: name, events: CITIZEN_EVENTS }],
        onEvent: (event) => invalidateFor(queryClient, event),
        onStatus: (status) => useRealtimeStore.getState().setStatus(status),
        onConnected: () => {
          void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS });
          void queryClient.invalidateQueries({ queryKey: MY_REPORTS });
          void queryClient.invalidateQueries({ queryKey: AREA_ALERTS });
        },
      });
      publishClient(client);
      return {
        ...client,
        stop: () => {
          publishClient(null);
          client.stop();
        },
      };
    });
    lifecycle.current = current;
    return () => {
      current.dispose();
      useRealtimeStore.getState().setStatus('idle');
    };
  }, [queryClient]);

  useEffect(() => {
    lifecycle.current?.update(channel);
    // Signed out, in the background or without Reverb: nothing to show.
    if (channel === null) useRealtimeStore.getState().setStatus('idle');
  }, [channel]);
}
