import { describe, expect, it, vi } from 'vitest';
import { PusherClient, type RealtimeStatus, reverbUrl } from '../src/lib/realtime/pusherClient';

class FakeSocket {
  readyState = 1;
  sent: unknown[] = [];
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  receive(frame: unknown) {
    this.onmessage?.({ data: JSON.stringify(frame) } as MessageEvent);
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const statuses: RealtimeStatus[] = [];
  const authorize = vi.fn(
    async (socketId: string, channel: string) => `sig:${socketId}:${channel}`,
  );
  const onEvent = vi.fn();
  const client = new PusherClient({
    url: 'ws://reverb.test/app/key',
    authorize,
    onStatus: (s) => statuses.push(s),
    onEvent,
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length - 1;
    },
    clearTimer: () => undefined,
  });
  return { client, sockets, timers, statuses, authorize, onEvent };
}

const established = (id: string) => ({
  event: 'pusher:connection_established',
  data: JSON.stringify({ socket_id: id, activity_timeout: 30 }),
});

describe('NFR-002 NFR-004 Reverb client', () => {
  it('NFR-007 authorizes and subscribes private channels after the connection is established', async () => {
    const { client, sockets, authorize, statuses } = setup();
    client.subscribe('operations', () => undefined);
    client.connect();
    sockets[0]!.receive(established('1.1'));
    await vi.waitFor(() => expect(sockets[0]!.sent).toHaveLength(1));

    expect(authorize).toHaveBeenCalledWith('1.1', 'private-operations');
    expect(sockets[0]!.sent[0]).toEqual({
      event: 'pusher:subscribe',
      data: { channel: 'private-operations', auth: 'sig:1.1:private-operations' },
    });
    expect(statuses).toEqual(['connecting', 'connected']);
  });

  it('NFR-002 delivers channel events with their parsed envelope and answers pings', () => {
    const { client, sockets, onEvent } = setup();
    const handler = vi.fn();
    client.subscribe('operations', handler);
    client.connect();
    sockets[0]!.receive(established('1.1'));
    const envelope = {
      event: 'report.created',
      event_id: 'e',
      occurred_at: 't',
      data: { id: 'r' },
    };
    sockets[0]!.receive({
      event: 'report.created',
      channel: 'private-operations',
      data: JSON.stringify(envelope),
    });
    sockets[0]!.receive({ event: 'report.created', channel: 'private-other', data: '{}' });
    sockets[0]!.receive({ event: 'pusher:ping', data: {} });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('report.created', envelope);
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(sockets[0]!.sent).toContainEqual({ event: 'pusher:pong', data: {} });
  });

  it('NFR-004 reconnects with backoff, re-authorizes with the new socket id and goes offline after retries', async () => {
    const { client, sockets, timers, statuses, authorize } = setup();
    client.subscribe('operations', () => undefined);
    client.connect();
    sockets[0]!.receive(established('1.1'));
    sockets[0]!.close();
    expect(statuses.at(-1)).toBe('reconnecting');
    timers.at(-1)!.fn();
    sockets[1]!.receive(established('2.2'));
    await vi.waitFor(() => expect(authorize).toHaveBeenCalledWith('2.2', 'private-operations'));

    for (let i = 0; i < 6; i += 1) {
      sockets.at(-1)!.close();
      timers.at(-1)!.fn();
    }
    expect(statuses).toContain('offline');
  });

  it('NFR-007 a refused channel stays silent and the other channels still work', async () => {
    const { client, sockets, authorize } = setup();
    authorize.mockImplementation(async (_s, channel) => {
      if (channel === 'private-user.x') throw new Error('403');
      return 'ok';
    });
    client.subscribe('operations', () => undefined);
    client.subscribe('user.x', () => undefined);
    client.connect();
    sockets[0]!.receive(established('1.1'));
    await vi.waitFor(() => expect(sockets[0]!.sent).toHaveLength(1));
    expect(sockets[0]!.sent[0]).toMatchObject({ data: { channel: 'private-operations' } });
  });

  it('S6-D23 the test environment never connects to a real Reverb', () => {
    expect(reverbUrl(import.meta.env)).toBeNull();
  });

  it('S6-D23 builds the Reverb URL only when the key and host are configured', () => {
    expect(reverbUrl({})).toBeNull();
    expect(
      reverbUrl({
        VITE_REVERB_APP_KEY: 'k',
        VITE_REVERB_HOST: '127.0.0.1',
        VITE_REVERB_PORT: '8080',
        VITE_REVERB_SCHEME: 'http',
      }),
    ).toBe('ws://127.0.0.1:8080/app/k?protocol=7&client=istigaba-web&version=1.0&flash=false');
    expect(reverbUrl({ VITE_REVERB_APP_KEY: 'k', VITE_REVERB_HOST: 'ws.example.org' })).toMatch(
      /^wss:\/\/ws\.example\.org:443\//,
    );
  });
});
