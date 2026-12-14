// Shared realtime client for both mobile apps (S6 P4/P5, S7 P7; plan S6-mobile §6.C and §14).
// laravel-echo + pusher-js against Reverb (Pusher protocol v7). Private channels only, signed through
// the injected authorizer (`authorizeChannel` from @istigaba/api-client: Bearer token and refresh come
// from the API client's interceptors). Events are hints: only the event name leaves this module, never
// the payload (H1, NFR-013), so apps can only invalidate queries and refetch over REST.
import type { ApiClient } from '@istigaba/api-client';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';

/** `EXPO_PUBLIC_REVERB_*` values, read statically by each app so Expo inlines them. */
export interface ReverbEnv {
  appKey?: string | undefined;
  host?: string | undefined;
  port?: string | undefined;
  scheme?: string | undefined;
}

export interface ReverbConnection {
  key: string;
  wsHost: string;
  wsPort: number;
  wssPort: number;
  forceTLS: boolean;
}

/** Null when realtime is not configured (e.g. Prism mock): the app then works from REST refetch only. */
export function reverbConnection(env: ReverbEnv): ReverbConnection | null {
  const key = env.appKey?.trim();
  const host = env.host?.trim();
  if (!key || !host) return null;
  const forceTLS = (env.scheme?.trim() || 'https') === 'https';
  const port = Number(env.port?.trim() || (forceTLS ? 443 : 80));
  return { key, wsHost: host, wsPort: port, wssPort: port, forceTLS };
}

type ConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'reconnecting' | 'failed';

/** The part of laravel-echo this module uses; tests inject a fake. */
export interface EchoLike {
  private(channel: string): {
    listen(event: string, callback: (data: unknown) => void): unknown;
  };
  disconnect(): void;
  connector: { onConnectionChange(callback: (status: ConnectionStatus) => void): () => void };
}

type AuthCallback = (error: Error | null, authorization: { auth: string } | null) => void;

export interface EchoOptions extends ReverbConnection {
  broadcaster: 'reverb';
  enabledTransports: ['ws', 'wss'];
  channelAuthorization: {
    endpoint: string;
    transport: 'ajax';
    customHandler(params: { socketId: string; channelName: string }, callback: AuthCallback): void;
  };
}

/** A private channel name without the `private-` prefix (Echo adds it), and the events to listen to. */
export interface RealtimeSubscription {
  channel: string;
  events: readonly string[];
}

export interface RealtimeClientOptions {
  connection: ReverbConnection;
  authorize(params: { socketId: string; channelName: string }): Promise<{ auth: string }>;
  subscriptions: readonly RealtimeSubscription[];
  /** Called once per new `event_id` with the event name only. */
  onEvent(event: string): void;
  /** Every connect and reconnect: resync over REST, since events may have been missed. */
  onConnected(): void;
  onStatus?(status: RealtimeStatus): void;
  createEcho?(options: EchoOptions): EchoLike;
}

export interface RealtimeClient {
  stop(): void;
}

/**
 * Signs a private channel subscription at `POST <API origin>/broadcasting/auth` through the app's API
 * client http instance (its interceptors add the Bearer token and refresh it). Same request as
 * `authorizeChannel` from @istigaba/api-client, whose `broadcastingAuthUrl()` reads
 * `window.location.href` when `window` exists: React Native has `window` without `location`, so it
 * throws there (reported to Track A). This builds the URL from the absolute API base URL only.
 */
export function createChannelAuthorizer(
  http: Pick<ApiClient['http'], 'defaults' | 'post'>,
): RealtimeClientOptions['authorize'] {
  return async ({ socketId, channelName }) => {
    const url = new URL(http.defaults.baseURL ?? '');
    const path = url.pathname.replace(/\/+$/, '').replace(/\/api\/v\d+$/, '');
    const response = await http.post<{ auth: string }>(
      `${url.origin}${path}/broadcasting/auth`,
      { socket_id: socketId, channel_name: channelName },
      { baseURL: '' },
    );
    return response.data;
  };
}

/** Mobile apps may only use their own user channel and, for field reps, their unit channel. */
const ALLOWED_CHANNEL = /^(user\.[^.]+|field-unit\.\d+)$/;
const SEEN_LIMIT = 500;

/**
 * Returns the class whatever shape the bundler gives the default import: the class itself (Vite,
 * Vitest), its CommonJS module object `{ default: class }`, or a module that only has a named export
 * (`name`): pusher-js's React Native build sets `module.exports.Pusher` and no default, so under
 * Metro `import Pusher from 'pusher-js'` is `{ Pusher: class }`. Without this, `new` fails on device:
 * "Object cannot be used as a constructor".
 */
export function interopDefault<T>(mod: T | { default: T } | Record<string, T>, name?: string): T {
  if (typeof mod !== 'object' || mod === null) return mod as T;
  const record = mod as Record<string, T>;
  if (name !== undefined && name in record) return record[name] as T;
  if ('default' in record) return record.default as T;
  return mod as T;
}

function defaultCreateEcho(options: EchoOptions): EchoLike {
  const EchoClass = interopDefault(Echo);
  const PusherClass = interopDefault(Pusher, 'Pusher');
  return new EchoClass({ ...options, Pusher: PusherClass } as never) as unknown as EchoLike;
}

function eventIdOf(message: unknown): string | null {
  if (typeof message !== 'object' || message === null) return null;
  const id = (message as { event_id?: unknown }).event_id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

export function startRealtimeClient(options: RealtimeClientOptions): RealtimeClient {
  for (const { channel } of options.subscriptions) {
    if (!ALLOWED_CHANNEL.test(channel)) {
      throw new Error(`Realtime channel not allowed in the mobile apps: ${channel}`);
    }
  }

  let stopped = false;
  const report = (status: RealtimeStatus) => {
    if (!stopped) options.onStatus?.(status);
  };

  const echo = (options.createEcho ?? defaultCreateEcho)({
    broadcaster: 'reverb',
    ...options.connection,
    enabledTransports: ['ws', 'wss'],
    channelAuthorization: {
      endpoint: '',
      transport: 'ajax',
      customHandler: (params, callback) => {
        options.authorize(params).then(
          (authorization) => callback(null, authorization),
          (error: unknown) => callback(error instanceof Error ? error : new Error('refused'), null),
        );
      },
    },
  });

  // At-least-once delivery (a failed broadcast is retried with the same event_id): bounded memory.
  const seen = new Set<string>();
  const handle = (event: string) => (message: unknown) => {
    const id = eventIdOf(message);
    if (stopped || id === null || seen.has(id)) return;
    seen.add(id);
    if (seen.size > SEEN_LIMIT) seen.delete(seen.values().next().value as string);
    options.onEvent(event);
  };

  for (const { channel, events } of options.subscriptions) {
    const subscription = echo.private(channel);
    for (const event of events) subscription.listen(`.${event}`, handle(event));
  }

  let wasConnected = false;
  report('connecting');
  const offStatus = echo.connector.onConnectionChange((status) => {
    if (stopped) return;
    if (status === 'connected') {
      wasConnected = true;
      report('connected');
      options.onConnected();
    } else if (status === 'failed') {
      report('offline');
    } else {
      report(wasConnected ? 'reconnecting' : 'connecting');
    }
  });

  return {
    stop() {
      if (stopped) return;
      offStatus();
      echo.disconnect();
      options.onStatus?.('idle');
      stopped = true;
    },
  };
}

/**
 * Keeps at most one client running. `update(key)` with a key (e.g. the joined channel names) starts a
 * client when needed and restarts it when the key changes; `update(null)` stops it (background,
 * sign-out, no user yet).
 */
export function createRealtimeLifecycle(start: () => RealtimeClient | null) {
  let current: { key: string; client: RealtimeClient | null } | null = null;
  const stopCurrent = () => {
    current?.client?.stop();
    current = null;
  };
  return {
    update(key: string | null) {
      if (current?.key === key) return;
      stopCurrent();
      if (key !== null) current = { key, client: start() };
    },
    dispose: stopCurrent,
  };
}
