// The app's single realtime connection (S6): created after sign-in, closed on sign-out.
import { authorizeChannel } from '@istigaba/api-client';
import { useRealtimeStore } from '../../stores/realtime.store';
import { api } from '../api';
import { PusherClient, reverbUrl } from './pusherClient';

export type { ChannelHandler, RealtimeStatus } from './pusherClient';

let client: PusherClient | null = null;

/** Null when VITE_REVERB_* is not set (mock mode): the console then works from REST only. */
export function realtimeClient(): PusherClient | null {
  if (client) return client;
  const url = reverbUrl(import.meta.env);
  if (!url) return null;
  client = new PusherClient({
    url,
    authorize: async (socketId, channelName) =>
      (await authorizeChannel(api.http, { socketId, channelName })).auth,
    onStatus: (status) => useRealtimeStore.getState().setStatus(status),
    onEvent: () => useRealtimeStore.getState().touch(),
  });
  return client;
}
