// S6 P5 + S7 P7: field realtime (FR-011, FR-031, FR-032, NFR-002, NFR-013; plan S6-mobile §14.5,
// S7-mobile P7, Track A TB-S7-1). The shared client from @istigaba/mobile-auth is replaced by a spy,
// so no socket is opened; the test drives its callbacks.
import { startRealtimeClient, type RealtimeClientOptions } from '@istigaba/mobile-auth';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { missionsKeys } from '../src/features/missions/hooks/useMissions';
import { auth } from '../src/lib/api';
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
  await signInAs();
  await renderApp(<Harness />);
  await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
}

describe('field realtime', () => {
  it('FR-031 subscribes to its own user channel and its unit channel only (no chat, no operations)', async () => {
    await renderSignedIn();
    const options = lastOptions();
    expect(options.subscriptions.map((s) => s.channel)).toEqual([
      `user.${ME.id}`,
      `field-unit.${ME.field_unit?.id}`,
    ]);
    expect(options.subscriptions[1]?.events).toEqual([
      'assignment.created',
      'assignment.reassigned',
      'assignment.status_changed',
      'report.status_changed',
    ]);
  });

  it('FR-011 without a unit it subscribes to its user channel only', async () => {
    await signInAs('Field Unit Representative', { field_unit: null });
    await renderApp(<Harness />);
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
    expect(lastOptions().subscriptions.map((s) => s.channel)).toEqual([`user.${ME.id}`]);
  });

  it('FR-031 a new, reassigned or changed mission invalidates the missions list and the open detail', async () => {
    await renderSignedIn();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    for (const event of [
      'assignment.created',
      'assignment.reassigned',
      'assignment.status_changed',
      'report.status_changed',
    ]) {
      await act(async () => lastOptions().onEvent(event));
    }
    expect(invalidate.mock.calls).toEqual(Array(4).fill([{ queryKey: ['missions'] }]));
  });

  it('FR-031 TB-S7-3 an event marks both the Active and the History lists stale (prefix match)', async () => {
    await renderSignedIn();
    const page = {
      pages: [{ data: [], meta: { page: 1, per_page: 20, total: 0 } }],
      pageParams: [1],
    };
    queryClient.setQueryData(missionsKeys.active, page);
    queryClient.setQueryData(missionsKeys.history, page);
    expect(missionsKeys.history).toEqual(['missions', 'list', { active: false }]);
    await act(async () => lastOptions().onEvent('assignment.reassigned'));
    expect(queryClient.getQueryState(missionsKeys.active)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(missionsKeys.history)?.isInvalidated).toBe(true);
  });

  it('FR-011 notification.created refetches the notification list and unread count', async () => {
    await renderSignedIn();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    await act(async () => lastOptions().onEvent('notification.created'));
    expect(invalidate.mock.calls).toEqual([[{ queryKey: ['notifications'] }]]);
  });

  it('NFR-002 reconnect resyncs missions and notifications over REST', async () => {
    await renderSignedIn();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    await act(async () => lastOptions().onConnected());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['missions'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] });
  });

  it('FR-032 sign-out tears the connection down', async () => {
    await renderSignedIn();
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

  it('NFR-013 event payloads never reach the cache', async () => {
    await renderSignedIn();
    const setData = jest.spyOn(queryClient, 'setQueryData');
    await act(async () => lastOptions().onEvent('assignment.created'));
    expect(setData).not.toHaveBeenCalled();
    expect(lastOptions().onEvent).toHaveLength(1);
  });

  it('FR-031 NFR-004 the connection status reaches the indicator store and goes idle on sign-out', async () => {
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

  it('FR-031 NFR-004 the indicator store goes idle in the background', async () => {
    await renderSignedIn();
    await act(async () => lastOptions().onStatus?.('connected'));
    await act(async () => setAppState('background'));
    expect(useRealtimeStore.getState().status).toBe('idle');
  });
});
