// S3 P5 (T8): foreground periodic location sending (PUT /me/location, FR-027, D-15, D-32).
// The service runs on fake timers; the hook is driven through the real session and `me` query with
// the API spied on. AppState is replaced so the test can move the app to the background and back.
import { act, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState, type AppStateStatus, Text } from 'react-native';
import { ForegroundLocationUpdates } from '../src/features/profile';
import { auth } from '../src/lib/api';
import {
  createForegroundUpdates,
  LOCATION_UPDATE_INTERVAL_MS,
  type GeoPoint,
} from '../src/services/location';
import { apiError, renderApp, resetAll, signInAs, user } from './fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const DAMASCUS: GeoPoint = { latitude: 33.5138, longitude: 36.2765 };

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

let appStateListener: ((state: AppStateStatus) => void) | null = null;

function setAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}

async function moveAppTo(state: AppStateStatus) {
  setAppState(state);
  await act(async () => appStateListener?.(state));
}

/**
 * Flushes pending work without moving the clock: query results, re-renders, effects and the
 * permission → fix → request chain each need their own round.
 */
async function flush() {
  for (let round = 0; round < 5; round += 1) {
    await act(() => jest.advanceTimersByTimeAsync(0));
  }
}
const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/**
 * App-level flush: a zero-delay timer set during a React commit fires only after the fake clock
 * moves 1 ms, so the clock moves 1 ms between two flushes (far below the 60 s interval).
 */
async function settle() {
  await flush();
  await advance(1);
  await flush();
}

beforeEach(async () => {
  await resetAll();
  jest.useFakeTimers();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockClear();
  jest.mocked(Location.getCurrentPositionAsync).mockClear();
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({
    coords: { ...DAMASCUS, accuracy: 10 },
    timestamp: 0,
  } as never);
  setAppState('active');
  appStateListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (state: AppStateStatus) => void;
    return { remove: () => (appStateListener = null) } as never;
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('FR-027 foreground location updates (service)', () => {
  it('FR-027 sends the current point at once, then every 60 seconds', async () => {
    const send = jest.fn<Promise<void>, [GeoPoint]>().mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });

    updates.start();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith(DAMASCUS);

    await advance(LOCATION_UPDATE_INTERVAL_MS - 1);
    expect(send).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(send).toHaveBeenCalledTimes(2);
    await advance(LOCATION_UPDATE_INTERVAL_MS);
    expect(send).toHaveBeenCalledTimes(3);
    expect(LOCATION_UPDATE_INTERVAL_MS).toBe(60_000);
    updates.stop();
  });

  it('FR-027 D-32 a periodic fix never opens the system location settings dialog', async () => {
    const send = jest.fn<Promise<void>, [GeoPoint]>().mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });

    updates.start();
    await flush();
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: false,
    });
    updates.stop();
  });

  it('FR-027 without OS permission the tick is skipped and the permission is never requested', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('denied'));
    const send = jest.fn<Promise<void>, [GeoPoint]>().mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });

    updates.start();
    await flush();
    await advance(LOCATION_UPDATE_INTERVAL_MS);
    expect(send).not.toHaveBeenCalled();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

    // Granted later in the device settings: the next tick sends.
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    await advance(LOCATION_UPDATE_INTERVAL_MS);
    expect(send).toHaveBeenCalledTimes(1);
    updates.stop();
  });

  it('FR-027 a failed fix or a failed request (429, offline) skips only that tick', async () => {
    // Neither the balanced fix nor GPS.
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockRejectedValueOnce(new Error('no provider'))
      .mockRejectedValueOnce(new Error('no provider'));
    const send = jest
      .fn<Promise<void>, [GeoPoint]>()
      .mockRejectedValueOnce(apiError(429, 'rate_limited'))
      .mockRejectedValueOnce(apiError(0, 'network_error'))
      .mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });

    updates.start();
    await flush(); // no fix: nothing sent
    expect(send).not.toHaveBeenCalled();
    await advance(LOCATION_UPDATE_INTERVAL_MS); // 429
    await advance(LOCATION_UPDATE_INTERVAL_MS); // offline
    await advance(LOCATION_UPDATE_INTERVAL_MS); // sent
    expect(send).toHaveBeenCalledTimes(3);
    expect(updates.running).toBe(true);
    updates.stop();
  });

  it('FR-027 stop cancels the next tick and drops a fix that is still in progress', async () => {
    let resolveFix: (value: unknown) => void = () => {};
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockReturnValueOnce(new Promise((resolve) => (resolveFix = resolve)) as never);
    const send = jest.fn<Promise<void>, [GeoPoint]>().mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });

    updates.start();
    await flush();
    updates.stop();
    resolveFix({ coords: { ...DAMASCUS, accuracy: 10 }, timestamp: 0 });
    await flush();
    await advance(LOCATION_UPDATE_INTERVAL_MS * 3);

    expect(send).not.toHaveBeenCalled();
    expect(updates.running).toBe(false);
  });

  it('FR-027 a restart within 60 seconds waits for the rest of the interval (no burst)', async () => {
    const send = jest.fn<Promise<void>, [GeoPoint]>().mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });

    updates.start();
    await flush();
    await advance(20_000);
    updates.stop();
    updates.start();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    await advance(40_000);
    expect(send).toHaveBeenCalledTimes(2);
    updates.stop();
  });
});

describe('FR-027 foreground location updates (app)', () => {
  function spyUpdateLocation() {
    return jest.spyOn(auth.api, 'request').mockImplementation(async (method, path) => {
      if (method === 'put' && path === '/me/location') return undefined as never;
      throw new Error(`unexpected request ${method} ${path}`);
    });
  }

  async function renderUpdater() {
    await renderApp(
      <>
        <ForegroundLocationUpdates />
        <Text>ready</Text>
      </>,
    );
    await screen.findByText('ready');
    await settle();
  }

  const locationCalls = (request: jest.SpyInstance) =>
    request.mock.calls.filter(([method, path]) => method === 'put' && path === '/me/location');

  it('FR-027 nothing is sent without location consent', async () => {
    await signInAs('Citizen', { location_consent: false });
    const request = spyUpdateLocation();
    await renderUpdater();
    await advance(LOCATION_UPDATE_INTERVAL_MS * 2);

    expect(locationCalls(request)).toHaveLength(0);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('FR-027 nothing is sent when signed out', async () => {
    const request = spyUpdateLocation();
    await renderUpdater();
    await advance(LOCATION_UPDATE_INTERVAL_MS * 2);

    expect(locationCalls(request)).toHaveLength(0);
  });

  it('FR-027 with consent and the app active it sends PUT /me/location every 60 seconds', async () => {
    await signInAs('Citizen', { location_consent: true });
    const request = spyUpdateLocation();
    await renderUpdater();

    expect(locationCalls(request)).toHaveLength(1);
    expect(request).toHaveBeenCalledWith('put', '/me/location', { body: { location: DAMASCUS } });
    await advance(LOCATION_UPDATE_INTERVAL_MS);
    expect(locationCalls(request)).toHaveLength(2);
  });

  it('FR-027 it stops when the app goes to the background and resumes when it is active again', async () => {
    await signInAs('Citizen', { location_consent: true });
    const request = spyUpdateLocation();
    await renderUpdater();
    expect(locationCalls(request)).toHaveLength(1);

    await moveAppTo('background');
    await advance(LOCATION_UPDATE_INTERVAL_MS * 3);
    expect(locationCalls(request)).toHaveLength(1);

    await moveAppTo('active');
    await settle();
    expect(locationCalls(request)).toHaveLength(2);
  });

  it('FR-027 D-15 it stops as soon as consent is revoked', async () => {
    await signInAs('Citizen', { location_consent: true });
    const request = spyUpdateLocation();
    jest.spyOn(auth.authApi, 'setLocationConsent').mockResolvedValue(undefined);
    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user('Citizen', { location_consent: true }));

    function Revoke() {
      const consent = auth.useLocationConsent();
      return (
        <Text accessibilityRole="button" onPress={() => consent.mutate(false)}>
          revoke
        </Text>
      );
    }
    await renderApp(
      <>
        <ForegroundLocationUpdates />
        <Revoke />
      </>,
    );
    await screen.findByText('revoke');
    await settle();
    expect(locationCalls(request)).toHaveLength(1);

    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user('Citizen', { location_consent: false }));
    await act(async () => {
      screen.getByText('revoke').props.onPress();
    });
    await settle();
    await advance(LOCATION_UPDATE_INTERVAL_MS * 3);

    expect(auth.authApi.setLocationConsent).toHaveBeenCalledWith(false);
    expect(locationCalls(request)).toHaveLength(1);
  });

  it('FR-027 a 409 location_consent_required stops the updates and refetches /me', async () => {
    await signInAs('Citizen', { location_consent: true });
    const request = jest
      .spyOn(auth.api, 'request')
      .mockRejectedValue(apiError(409, 'location_consent_required'));
    await renderUpdater();
    expect(locationCalls(request)).toHaveLength(1);

    // The refetch never answers here, so only the immediate stop can keep later ticks from sending.
    const me = jest.spyOn(auth.authApi, 'me').mockReturnValue(new Promise(() => {}));
    await settle();
    expect(me).toHaveBeenCalled();

    await advance(LOCATION_UPDATE_INTERVAL_MS * 3);
    expect(locationCalls(request)).toHaveLength(1);
  });

  it('FR-027 it stops on logout', async () => {
    await signInAs('Citizen', { location_consent: true });
    const request = spyUpdateLocation();
    await renderUpdater();
    expect(locationCalls(request)).toHaveLength(1);

    await act(async () => {
      auth.session.store.setState({ status: 'signedOut', reason: null });
    });
    await advance(LOCATION_UPDATE_INTERVAL_MS * 3);
    expect(locationCalls(request)).toHaveLength(1);
  });

  it('FR-027 D-32 H6 it never asks for permission and never logs coordinates', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('undetermined'));
    await signInAs('Citizen', { location_consent: true });
    const request = spyUpdateLocation();
    await renderUpdater();
    await advance(LOCATION_UPDATE_INTERVAL_MS);

    expect(locationCalls(request)).toHaveLength(0);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    const logged = JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
    expect(logged).not.toContain(String(DAMASCUS.latitude));
  });
});
