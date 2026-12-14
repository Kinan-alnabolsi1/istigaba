import { describe, expect, it, vi } from 'vitest';
import {
  createChannelAuthorizer,
  createRealtimeLifecycle,
  interopDefault,
  reverbConnection,
  startRealtimeClient,
  type EchoLike,
  type EchoOptions,
  type RealtimeClientOptions,
} from '../src';

type ConnectionStatus = Parameters<Parameters<EchoLike['connector']['onConnectionChange']>[0]>[0];

/** A stand-in for laravel-echo: records subscriptions and lets a test push events and statuses. */
function fakeEcho() {
  const listeners = new Map<string, (data: unknown) => void>();
  const statusListeners = new Set<(status: ConnectionStatus) => void>();
  const subscribed: string[] = [];
  let options: EchoOptions | null = null;
  const echo: EchoLike = {
    private(name) {
      subscribed.push(name);
      const channel = {
        listen(event: string, callback: (data: unknown) => void) {
          listeners.set(`${name}:${event}`, callback);
          return channel;
        },
      };
      return channel;
    },
    disconnect: vi.fn(),
    connector: {
      onConnectionChange(callback) {
        statusListeners.add(callback);
        return () => statusListeners.delete(callback);
      },
    },
  };
  return {
    echo,
    subscribed,
    create: (o: EchoOptions) => {
      options = o;
      return echo;
    },
    options: () => options,
    emit: (channel: string, event: string, data: unknown) =>
      listeners.get(`${channel}:.${event}`)?.(data),
    status: (status: ConnectionStatus) => statusListeners.forEach((l) => l(status)),
  };
}

const connection = reverbConnection({
  appKey: 'key',
  host: '10.0.2.2',
  port: '8080',
  scheme: 'http',
})!;

const envelope = (event: string, eventId: string, data: unknown = { report_id: 'r-1' }) => ({
  event,
  event_id: eventId,
  occurred_at: '2026-12-13T10:00:00Z',
  data,
});

function start(overrides: Partial<RealtimeClientOptions> = {}) {
  const fake = fakeEcho();
  const onEvent = vi.fn();
  const onConnected = vi.fn();
  const onStatus = vi.fn();
  const authorize = vi.fn(async () => ({ auth: 'key:signature' }));
  const client = startRealtimeClient({
    connection,
    authorize,
    subscriptions: [
      { channel: 'user.u-1', events: ['notification.created', 'report.status_changed'] },
    ],
    onEvent,
    onConnected,
    onStatus,
    createEcho: fake.create,
    ...overrides,
  });
  return { fake, client, onEvent, onConnected, onStatus, authorize };
}

describe('reverb connection settings', () => {
  it('NFR-002 builds the emulator connection from EXPO_PUBLIC_REVERB_* values', () => {
    expect(connection).toEqual({
      key: 'key',
      wsHost: '10.0.2.2',
      wsPort: 8080,
      wssPort: 8080,
      forceTLS: false,
    });
  });

  it('NFR-002 is null without a key or host, so the app stays on REST refetch only', () => {
    expect(reverbConnection({ host: '10.0.2.2' })).toBeNull();
    expect(reverbConnection({ appKey: 'key' })).toBeNull();
    expect(reverbConnection({ appKey: ' ', host: ' ' })).toBeNull();
  });

  it('NFR-002 defaults to wss on 443 in production', () => {
    expect(reverbConnection({ appKey: 'key', host: 'api.example.com' })).toMatchObject({
      wsPort: 443,
      forceTLS: true,
    });
  });
});

describe('realtime client', () => {
  it('FR-011 subscribes to the given private channels with Reverb options', () => {
    const { fake } = start();
    expect(fake.subscribed).toEqual(['user.u-1']);
    expect(fake.options()).toMatchObject({ broadcaster: 'reverb', key: 'key', wsPort: 8080 });
  });

  it('FR-011 it never subscribes to a chat or operations channel', () => {
    for (const channel of ['report-chat.r-1', 'operations']) {
      expect(() => start({ subscriptions: [{ channel, events: ['x'] }] })).toThrow(/not allowed/);
    }
  });

  it('FR-011 channel auth goes through the injected authorizer (api-client), not a direct request', async () => {
    const { fake, authorize } = start();
    const callback = vi.fn();
    fake
      .options()!
      .channelAuthorization.customHandler(
        { socketId: '1.2', channelName: 'private-user.u-1' },
        callback,
      );
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null, { auth: 'key:signature' }));
    expect(authorize).toHaveBeenCalledWith({ socketId: '1.2', channelName: 'private-user.u-1' });
  });

  it('FR-011 channel auth failure is reported once, without a retry loop', async () => {
    const authorize = vi.fn(async () => {
      throw new Error('403');
    });
    const { fake } = start({ authorize });
    const callback = vi.fn();
    fake
      .options()!
      .channelAuthorization.customHandler(
        { socketId: '1.2', channelName: 'private-user.u-1' },
        callback,
      );
    await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
    expect(callback.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(authorize).toHaveBeenCalledTimes(1);
  });

  it('FR-011 passes only the event name on, never the payload (NFR-013, H1)', () => {
    const { fake, onEvent } = start();
    fake.emit('user.u-1', 'report.status_changed', envelope('report.status_changed', 'e-1'));
    expect(onEvent).toHaveBeenCalledWith('report.status_changed');
    expect(onEvent.mock.calls[0]).toHaveLength(1);
  });

  it('FR-011 duplicate event_id is handled once', () => {
    const { fake, onEvent } = start();
    fake.emit('user.u-1', 'notification.created', envelope('notification.created', 'e-1'));
    fake.emit('user.u-1', 'notification.created', envelope('notification.created', 'e-1'));
    fake.emit('user.u-1', 'notification.created', envelope('notification.created', 'e-2'));
    expect(onEvent).toHaveBeenCalledTimes(2);
  });

  it('NFR-013 ignores a message that is not an envelope', () => {
    const { fake, onEvent } = start();
    fake.emit('user.u-1', 'notification.created', { title: 'no envelope' });
    fake.emit('user.u-1', 'notification.created', null);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('FR-011 every connect and reconnect triggers a REST resync', () => {
    const { fake, onConnected, onStatus } = start();
    fake.status('connected');
    fake.status('disconnected');
    fake.status('connected');
    expect(onConnected).toHaveBeenCalledTimes(2);
    expect(onStatus.mock.calls.map((c) => c[0])).toEqual([
      'connecting',
      'connected',
      'reconnecting',
      'connected',
    ]);
  });

  it('FR-011 stop disconnects and reports idle', () => {
    const { fake, client, onStatus } = start();
    client.stop();
    expect(fake.echo.disconnect).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenLastCalledWith('idle');
    fake.status('connected');
    expect(onStatus).toHaveBeenLastCalledWith('idle');
  });
});

describe('module interop', () => {
  it('FR-011 takes the constructor whether a bundler gives the class or { default: class }', () => {
    class Fake {}
    expect(interopDefault(Fake)).toBe(Fake);
    expect(interopDefault({ default: Fake })).toBe(Fake);
    // pusher-js's React Native build: `module.exports.Pusher = Pusher`, no default export.
    expect(interopDefault({ Pusher: Fake }, 'Pusher')).toBe(Fake);
    expect(interopDefault(Fake, 'Pusher')).toBe(Fake);
  });
});

describe('channel authorizer', () => {
  it('FR-011 signs through the API client http instance at <origin>/broadcasting/auth, even where window has no location (React Native)', async () => {
    const post = vi.fn(async () => ({ data: { auth: 'key:signature' } }));
    const http = { defaults: { baseURL: 'http://10.0.2.2:8000/api/v1' }, post };
    const g = globalThis as { window?: unknown };
    const previous = g.window;
    g.window = {};
    try {
      const authorize = createChannelAuthorizer(http as never);
      await expect(
        authorize({ socketId: '1.2', channelName: 'private-user.u-1' }),
      ).resolves.toEqual({
        auth: 'key:signature',
      });
    } finally {
      g.window = previous;
    }
    expect(post).toHaveBeenCalledWith(
      'http://10.0.2.2:8000/broadcasting/auth',
      { socket_id: '1.2', channel_name: 'private-user.u-1' },
      { baseURL: '' },
    );
  });

  it('FR-011 keeps a path prefix and drops only the /api/vN suffix', async () => {
    const post = vi.fn<
      (url: string, body?: unknown, config?: unknown) => Promise<{ data: { auth: string } }>
    >(async () => ({ data: { auth: 'a' } }));
    const authorize = createChannelAuthorizer({
      defaults: { baseURL: 'https://example.com/backend/api/v1/' },
      post,
    } as never);
    await authorize({ socketId: '1', channelName: 'private-user.u' });
    expect(post.mock.calls[0]?.[0]).toBe('https://example.com/backend/broadcasting/auth');
  });
});

describe('realtime lifecycle', () => {
  it('FR-011 connects only while active and disconnects when inactive (background, sign-out)', () => {
    const stop = vi.fn();
    const startFn = vi.fn(() => ({ stop }));
    const lifecycle = createRealtimeLifecycle(startFn);

    lifecycle.update(null);
    expect(startFn).not.toHaveBeenCalled();

    lifecycle.update('user.u-1');
    lifecycle.update('user.u-1');
    expect(startFn).toHaveBeenCalledTimes(1);

    lifecycle.update(null);
    expect(stop).toHaveBeenCalledTimes(1);

    lifecycle.update('user.u-1');
    expect(startFn).toHaveBeenCalledTimes(2);
  });

  it('FR-011 restarts when the subscription set changes (another user or unit)', () => {
    const stop = vi.fn();
    const startFn = vi.fn(() => ({ stop }));
    const lifecycle = createRealtimeLifecycle(startFn);
    lifecycle.update('user.u-1');
    lifecycle.update('user.u-2');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(startFn).toHaveBeenCalledTimes(2);
    lifecycle.dispose();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('FR-011 stays on REST when start returns null (no Reverb configured)', () => {
    const lifecycle = createRealtimeLifecycle(() => null);
    expect(() => lifecycle.update('user.u-1')).not.toThrow();
    expect(() => lifecycle.dispose()).not.toThrow();
  });
});
