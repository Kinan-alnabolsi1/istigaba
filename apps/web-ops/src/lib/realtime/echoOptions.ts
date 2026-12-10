// Reverb connection options for laravel-echo + pusher-js (S6, owner decision 2026-12-11). Pure, so it is
// unit-tested without a socket. Channel subscriptions are signed through @istigaba/api-client
// (`POST /broadcasting/auth`), never through an ad-hoc request.

export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface ReverbEnv {
  VITE_REVERB_APP_KEY?: string;
  VITE_REVERB_HOST?: string;
  VITE_REVERB_PORT?: string;
  VITE_REVERB_SCHEME?: string;
}

export interface ReverbConnection {
  key: string;
  wsHost: string;
  wsPort: number;
  wssPort: number;
  forceTLS: boolean;
}

/** Null when realtime is not configured (e.g. the Prism mock): the console then works from REST only. */
export function reverbConnection(env: ReverbEnv): ReverbConnection | null {
  const key = env.VITE_REVERB_APP_KEY?.trim();
  const host = env.VITE_REVERB_HOST?.trim();
  if (!key || !host) return null;
  const forceTLS = (env.VITE_REVERB_SCHEME ?? 'https') === 'https';
  const port = Number(env.VITE_REVERB_PORT?.trim() || (forceTLS ? 443 : 80));
  return { key, wsHost: host, wsPort: port, wssPort: port, forceTLS };
}

/**
 * Echo's connection status → the console's indicator state. `disconnected` after having been connected is
 * a retry in progress; `failed` means pusher-js gave up for now (it keeps retrying in the background).
 */
export function toRealtimeStatus(
  status: 'connected' | 'disconnected' | 'connecting' | 'reconnecting' | 'failed',
  wasConnected: boolean,
): RealtimeStatus {
  switch (status) {
    case 'connected':
      return 'connected';
    case 'failed':
      return 'offline';
    case 'connecting':
    case 'reconnecting':
    case 'disconnected':
      return wasConnected ? 'reconnecting' : 'connecting';
  }
}
