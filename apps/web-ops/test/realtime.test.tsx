import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type * as ApiClient from '@istigaba/api-client';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reverbConnection, toRealtimeStatus } from '../src/lib/realtime/echoOptions';
import { useRealtimeStore } from '../src/stores/realtime.store';

// A fake Echo: records the options, the private channels and their listeners.
const echoState = vi.hoisted(() => ({
  options: null as Record<string, unknown> | null,
  listeners: new Map<string, Map<string, (payload: unknown) => void>>(),
  left: [] as string[],
  disconnected: 0,
  statusCallback: null as ((s: string) => void) | null,
}));

vi.mock('laravel-echo', () => ({
  default: class {
    connector = {
      onConnectionChange: (cb: (s: string) => void) => {
        echoState.statusCallback = cb;
        return () => (echoState.statusCallback = null);
      },
    };
    constructor(options: Record<string, unknown>) {
      echoState.options = options;
    }
    private(name: string) {
      const map = new Map<string, (payload: unknown) => void>();
      echoState.listeners.set(name, map);
      const channel = {
        subscribed: (cb: () => void) => {
          map.set('subscribed', cb);
          return channel;
        },
        error: (cb: () => void) => {
          map.set('error', cb);
          return channel;
        },
        listen: (event: string, cb: (payload: unknown) => void) => {
          map.set(event, cb);
          return channel;
        },
      };
      return channel;
    }
    leave(name: string) {
      echoState.left.push(name);
    }
    disconnect() {
      echoState.disconnected += 1;
    }
  },
}));

const authorize = vi.hoisted(() => vi.fn());
vi.mock('@istigaba/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  authorizeChannel: authorize,
}));

function Probe({ userId }: { userId: string }) {
  useOperationsRealtimeRef.current!(userId);
  return null;
}
const useOperationsRealtimeRef: {
  current: ((id: string | undefined) => void) | null;
} = { current: null };

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('NFR-002 NFR-004 Reverb connection options', () => {
  it('S6 builds the Reverb options only when the key and host are configured', () => {
    expect(reverbConnection({})).toBeNull();
    expect(
      reverbConnection({
        VITE_REVERB_APP_KEY: 'k',
        VITE_REVERB_HOST: '127.0.0.1',
        VITE_REVERB_PORT: '8080',
        VITE_REVERB_SCHEME: 'http',
      }),
    ).toEqual({ key: 'k', wsHost: '127.0.0.1', wsPort: 8080, wssPort: 8080, forceTLS: false });
    expect(
      reverbConnection({ VITE_REVERB_APP_KEY: 'k', VITE_REVERB_HOST: 'ws.example.org' }),
    ).toMatchObject({
      forceTLS: true,
      wsPort: 443,
    });
  });

  it('S6 the test environment never connects to a real Reverb', () => {
    expect(reverbConnection(import.meta.env)).toBeNull();
  });

  it('NFR-004 maps Echo connection states to the live indicator', () => {
    expect(toRealtimeStatus('connected', false)).toBe('connected');
    expect(toRealtimeStatus('connecting', false)).toBe('connecting');
    expect(toRealtimeStatus('disconnected', true)).toBe('reconnecting');
    expect(toRealtimeStatus('failed', true)).toBe('offline');
  });
});

describe('NFR-002 NFR-004 FR-011 live subscriptions', () => {
  beforeEach(async () => {
    vi.stubEnv('VITE_REVERB_APP_KEY', 'test-key');
    vi.stubEnv('VITE_REVERB_HOST', '127.0.0.1');
    vi.stubEnv('VITE_REVERB_PORT', '8080');
    vi.stubEnv('VITE_REVERB_SCHEME', 'http');
    echoState.listeners.clear();
    echoState.left = [];
    echoState.disconnected = 0;
    const mod = await import('../src/features/realtime/hooks/useOperationsRealtime');
    useOperationsRealtimeRef.current = mod.useOperationsRealtime;
  });
  afterEach(() => vi.unstubAllEnvs());

  it('FR-025 uses the same connection, catches up on subscribe, ignores other reports and leaves', async () => {
    const { useChatRealtime } = await import('../src/features/realtime');
    const refresh = vi.fn();
    function Thread({ id }: { id: string }) {
      useOperationsRealtimeRef.current!('u-1');
      useChatRealtime(id, refresh);
      return null;
    }
    const view = render(<Thread id="r1" />, { wrapper: wrapper(new QueryClient()) });
    const first = echoState.listeners.get('report-chat.r1')!;
    expect(first).toBeDefined();
    act(() => first.get('subscribed')!({}));
    const fire = first.get('.chat.message.created')!;
    const event = {
      event: 'chat.message.created',
      event_id: 'e1',
      data: { report_id: 'r1', id: 41 },
    };
    act(() => {
      fire({ ...event, data: { report_id: 'other', id: 3 } });
      fire(event);
      fire(event);
    });
    expect(refresh).toHaveBeenCalledTimes(2);
    act(() => first.get('subscribed')!({}));
    expect(refresh).toHaveBeenCalledTimes(3);
    view.rerender(<Thread id="r2" />);
    expect(echoState.left).toContain('report-chat.r1');
    expect(echoState.disconnected).toBe(0);
    view.unmount();
    expect(echoState.left).toContain('report-chat.r2');
    expect(echoState.disconnected).toBe(1);
  });

  it('FR-033 refreshes just the affected report actions once per event without a status change', () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const view = render(<Probe userId="u-1" />, { wrapper: wrapper(client) });
    const receive = echoState.listeners.get('operations')!.get('.field_action.created')!;
    const event = { event: 'field_action.created', event_id: '1', data: { report_id: 'r1' } };
    act(() => {
      receive({ ...event, data: {} });
      receive(event);
      receive(event);
    });
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['operations', 'dispatch', 'r1', 'field-actions'],
      exact: true,
    });
    view.unmount();
    receive({ ...event, event_id: '2' });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('NFR-002 subscribes to operations and the own user channel and refreshes queries on events', async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const view = render(<Probe userId="u-1" />, { wrapper: wrapper(client) });

    expect(echoState.options).toMatchObject({
      broadcaster: 'reverb',
      key: 'test-key',
      wsHost: '127.0.0.1',
      forceTLS: false,
    });
    expect([...echoState.listeners.keys()]).toEqual(['operations', 'user.u-1']);
    expect([...echoState.listeners.get('operations')!.keys()]).toEqual([
      '.alert.created',
      '.report.created',
      '.report.status_changed',
      '.assignment.created',
      '.assignment.reassigned',
      '.assignment.status_changed',
      '.field_action.created',
      '.field_unit.updated',
    ]);

    act(() =>
      echoState.listeners.get('operations')!.get('.report.created')!({ event: 'report.created' }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['operations', 'reports'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['operations', 'statistics'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['operations', 'map'] });

    act(() =>
      echoState.listeners.get('operations')!.get('.alert.created')!({ event: 'alert.created' }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['operations', 'alerts'] });

    // S7 (FR-021, FR-026): assignment and unit events refresh the dispatch and field unit queries too.
    invalidate.mockClear();
    act(() => echoState.listeners.get('operations')!.get('.field_unit.updated')!({}));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['field-units'] });
    act(() => echoState.listeners.get('operations')!.get('.assignment.status_changed')!({}));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['operations', 'dispatch'] });

    act(() => echoState.listeners.get('user.u-1')!.get('.notification.created')!({}));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['me', 'notifications'] });
    expect(useRealtimeStore.getState().lastUpdatedAt).not.toBeNull();

    act(() => echoState.statusCallback!('connected'));
    expect(useRealtimeStore.getState().status).toBe('connected');

    view.unmount();
    expect(echoState.left).toEqual(['operations', 'user.u-1']);
    expect(echoState.disconnected).toBe(1);
    expect(useRealtimeStore.getState().status).toBe('idle');
  });

  it('NFR-007 signs channel subscriptions through @istigaba/api-client', async () => {
    authorize.mockResolvedValue({ auth: 'key:sig' });
    render(<Probe userId="u-1" />, { wrapper: wrapper(new QueryClient()) });
    const handler = (
      echoState.options!.channelAuthorization as {
        customHandler: (
          p: { socketId: string; channelName: string },
          cb: (e: unknown, d: unknown) => void,
        ) => void;
      }
    ).customHandler;
    const callback = vi.fn();

    handler({ socketId: '1.2', channelName: 'private-operations' }, callback);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null, { auth: 'key:sig' }));
    expect(authorize).toHaveBeenCalledWith(expect.anything(), {
      socketId: '1.2',
      channelName: 'private-operations',
    });

    authorize.mockRejectedValue(new Error('403'));
    const refused = vi.fn();
    handler({ socketId: '1.2', channelName: 'private-user.x' }, refused);
    await vi.waitFor(() => expect(refused).toHaveBeenCalledWith(expect.any(Error), null));
  });
});
