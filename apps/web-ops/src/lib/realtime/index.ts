// The app's realtime connection (S6): laravel-echo + pusher-js against Reverb, created after sign-in and
// closed on sign-out. Private channels only; events only invalidate TanStack Query caches.
import { authorizeChannel } from '@istigaba/api-client';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { useRealtimeStore } from '../../stores/realtime.store';
import { api } from '../api';
import { reverbConnection, toRealtimeStatus } from './echoOptions';

export type { RealtimeStatus } from './echoOptions';

export type RealtimeEcho = Echo<'reverb'>;

/** A connected Echo, or null when VITE_REVERB_* is not set. Call `stop()` to disconnect. */
export function startRealtime(): { echo: RealtimeEcho; stop: () => void } | null {
  const connection = reverbConnection(import.meta.env);
  if (!connection) return null;

  const echo = new Echo({
    broadcaster: 'reverb',
    ...connection,
    enabledTransports: ['ws', 'wss'],
    Pusher,
    channelAuthorization: {
      endpoint: '',
      transport: 'ajax',
      customHandler: ({ socketId, channelName }, callback) => {
        authorizeChannel(api.http, { socketId, channelName }).then(
          (auth) => callback(null, auth),
          (error: unknown) => callback(error instanceof Error ? error : new Error('refused'), null),
        );
      },
    },
  });

  let wasConnected = false;
  const store = useRealtimeStore.getState();
  store.setStatus('connecting');
  const offStatus = echo.connector.onConnectionChange((status) => {
    const next = toRealtimeStatus(status, wasConnected);
    if (next === 'connected') wasConnected = true;
    useRealtimeStore.getState().setStatus(next);
  });

  return {
    echo,
    stop: () => {
      offStatus();
      echo.disconnect();
      useRealtimeStore.getState().setStatus('idle');
    },
  };
}
