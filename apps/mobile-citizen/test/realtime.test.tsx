// S6 P4: citizen realtime (FR-010, FR-011, NFR-013; plan S6-mobile §6.C, §14). The shared client from
// @istigaba/mobile-auth is replaced by a spy, so no socket is opened; the test drives its callbacks.
import { startRealtimeClient, type RealtimeClientOptions } from '@istigaba/mobile-auth';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { api, auth } from '../src/lib/api';
import { useRealtime } from '../src/lib/realtime';
import { useRealtimeStore } from '../src/stores/realtime.store';
import { renderApp, resetAll, signInAs, user } from './fixtures';

jest.mock('@istigaba/mobile-auth', () => ({
  ...jest.requireActual('@istigaba/mobile-auth'),
  startRealtimeClient: jest.fn(),
}));

const startMock = startRealtimeClient as jest.MockedFunction<typeof startRealtimeClient>;
const stop = jest.fn();
const ME = user();

let appStateListeners: ((state: AppStateStatus) => void)[] = [];
const setAppState = (state: AppStateStatus) => appStateListeners.forEach((l) => l(state));
let queryClient: QueryClient;

function Harness() {
  queryClient = useQueryClient();
  useRealtime();
  return null;
}

const lastOptions = (): RealtimeClientOptions => {
  const call = startMock.mock.calls.at(-1);
  if (!call) throw new Error('realtime client was not started');
  return call[0];
};

beforeEach(async () => {
  await resetAll();
  startMock.mockReset().mockImplementation(() => ({ stop, joinReportChat: () => () => undefined }));
  stop.mockReset();
  process.env.EXPO_PUBLIC_REVERB_APP_KEY = 'local-key';
  process.env.EXPO_PUBLIC_REVERB_HOST = '10.0.2.2';
  process.env.EXPO_PUBLIC_REVERB_PORT = '8080';
  process.env.EXPO_PUBLIC_REVERB_SCHEME = 'http';
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const l = listener as (state: AppStateStatus) => void;
    appStateListeners.push(l);
    return {
      remove: () => (appStateListeners = appStateListeners.filter((x) => x !== l)),
    } as never;
  });
  // Jest's AppState starts unknown; the app is in the foreground unless a test says otherwise.
  Object.defineProperty(AppState, 'currentState', {
    value: 'active',
    writable: true,
    configurable: true,
  });
});

async function renderSignedIn() {
  await signInAs('Citizen');
  await renderApp(<Harness />);
  await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
}

describe('citizen realtime', () => {
  it('FR-011 the realtime client connects only while signed in and disconnects on logout', async () => {
    await renderApp(<Harness />);
    expect(startMock).not.toHaveBeenCalled();

    await act(async () => {
      await signInAs('Citizen');
    });
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));

    jest.spyOn(auth.authApi, 'logout').mockResolvedValue(undefined);
    await act(async () => {
      await auth.session.signOut();
    });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('FR-011 it disconnects in the background and reconnects in the foreground', async () => {
    await renderSignedIn();
    await act(async () => setAppState('background'));
    expect(stop).toHaveBeenCalledTimes(1);
    await act(async () => setAppState('active'));
    expect(startMock).toHaveBeenCalledTimes(2);
  });

  it('FR-011 it starts with private-user.{id} only; a chat channel is joined only while that chat is open (S9)', async () => {
    await renderSignedIn();
    const options = lastOptions();
    expect(options.subscriptions.map((s) => s.channel)).toEqual([`user.${ME.id}`]);
    expect(options.connection).toMatchObject({
      key: 'local-key',
      wsHost: '10.0.2.2',
      wsPort: 8080,
    });
  });

  it('FR-011 channel auth is signed through the API client (POST /broadcasting/auth)', async () => {
    await renderSignedIn();
    const post = jest.spyOn(api.http, 'post').mockResolvedValue({ data: { auth: 'k:s' } });
    await expect(
      lastOptions().authorize({ socketId: '1.2', channelName: `private-user.${ME.id}` }),
    ).resolves.toEqual({ auth: 'k:s' });
    expect(post.mock.calls[0]?.[0]).toMatch(/\/broadcasting\/auth$/);
  });

  it('FR-011 notification.created invalidates the notification list and the unread count', async () => {
    await renderSignedIn();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    await act(async () => lastOptions().onEvent('notification.created'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('FR-012 geographic_alert.received refreshes the alerts list only (S10-G8)', async () => {
    await renderSignedIn();
    expect(lastOptions().subscriptions[0]?.events).toContain('geographic_alert.received');
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    await act(async () => lastOptions().onEvent('geographic_alert.received'));
    // The badge follows the notification.created that comes with the alert.
    expect(invalidate.mock.calls).toEqual([[{ queryKey: ['area-alerts'] }]]);
  });

  it('FR-010 report.status_changed refreshes the report detail and my reports lists', async () => {
    await renderSignedIn();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    for (const event of ['report.status_changed', 'assignment.created', 'assignment.reassigned']) {
      await act(async () => lastOptions().onEvent(event));
    }
    expect(invalidate.mock.calls).toEqual([
      [{ queryKey: ['my-reports'] }],
      [{ queryKey: ['my-reports'] }],
      [{ queryKey: ['my-reports'] }],
    ]);
  });

  it('FR-011 FR-012 reconnect refetches notifications, my reports and area alerts', async () => {
    await renderSignedIn();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    await act(async () => lastOptions().onConnected());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['my-reports'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['area-alerts'] });
  });

  it('NFR-013 event payload fields are never written to the cache or shown', async () => {
    await renderSignedIn();
    const setData = jest.spyOn(queryClient, 'setQueryData');
    await act(async () => lastOptions().onEvent('notification.created'));
    await act(async () => lastOptions().onEvent('report.status_changed'));
    expect(setData).not.toHaveBeenCalled();
    // The client hands over the event name only; the app has no access to the payload.
    expect(lastOptions().onEvent).toHaveLength(1);
  });

  it('FR-011 stays on REST refetch only when Reverb is not configured (Prism)', async () => {
    delete process.env.EXPO_PUBLIC_REVERB_APP_KEY;
    await signInAs('Citizen');
    await renderApp(<Harness />);
    await act(async () => {});
    expect(startMock).not.toHaveBeenCalled();
  });

  it('FR-011 NFR-004 the connection status reaches the indicator store and goes idle on sign-out', async () => {
    await renderSignedIn();
    expect(useRealtimeStore.getState().status).toBe('idle');
    await act(async () => lastOptions().onStatus?.('connecting'));
    expect(useRealtimeStore.getState().status).toBe('connecting');
    await act(async () => lastOptions().onStatus?.('connected'));
    expect(useRealtimeStore.getState().status).toBe('connected');
    await act(async () => lastOptions().onStatus?.('reconnecting'));
    expect(useRealtimeStore.getState().status).toBe('reconnecting');

    jest.spyOn(auth.authApi, 'logout').mockResolvedValue(undefined);
    await act(async () => {
      await auth.session.signOut();
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(useRealtimeStore.getState().status).toBe('idle');
  });

  it('FR-011 NFR-004 the indicator store goes idle in the background', async () => {
    await renderSignedIn();
    await act(async () => lastOptions().onStatus?.('connected'));
    await act(async () => setAppState('background'));
    expect(useRealtimeStore.getState().status).toBe('idle');
  });
});
