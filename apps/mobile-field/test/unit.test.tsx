// S7 P5a + TB-S7-2 (P5b): Unit screen, availability and unit location (FR-021, NFR-013, NFR-022;
// design 09; D-21, D-32; owner Q10), against a mocked API client in the contract shape:
// getMyFieldUnit (GET /field/unit → 200 FieldUnit, 403 forbidden for a representative without a
// unit) and updateMyFieldUnit (PATCH /field/unit, UpdateFieldUnitRequest {availability?, location?},
// minProperties 1, no other field) → 200 FieldUnit. The mocked server keeps one unit: a PATCH changes
// it and the next read returns it. expo-location is mocked in test/setup.ts.
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import type * as ReactModule from 'react';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import UnitRoute from '../app/(tabs)/unit';
import { AppProviders } from '../src/components/AppProviders';
import { useMissionTransition } from '../src/features/missions/hooks/useMissionTransition';
import { UnitLocationUpdates } from '../src/features/unit';
import { api } from '../src/lib/api';
import {
  createForegroundUpdates,
  getCurrentPosition,
  LocationError,
  UNIT_LOCATION_INTERVAL_MS,
  type GeoPoint,
} from '../src/services/location';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { LRI, PDI, apiError, countOf, isolated, renderApp, resetAll, signInAs } from './fixtures';

// The last focus callback each screen registered; calling it again simulates a return to the tab.
const mockFocusEffects: (() => void | (() => void))[] = [];
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof ReactModule>('react');
  return {
    useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (effect: () => void | (() => void)) => {
      if (!mockFocusEffects.includes(effect)) mockFocusEffects.push(effect);
      useEffect(() => effect(), [effect]);
    },
  };
});

jest.mock('expo-linking', () => ({
  openURL: jest.fn(async () => true),
  openSettings: jest.fn(async () => undefined),
}));

type FieldUnit = Schema<'FieldUnit'>;
type UpdateRequest = Schema<'UpdateFieldUnitRequest'>;
type Availability = Schema<'UnitAvailability'>;

const ar = resources.ar.mobile.unit;
const en = resources.en.mobile.unit;
const errAr = resources.ar.errors;
const light = colorsFor('light', 'field');
const dark = colorsFor('dark', 'field');

const DAMASCUS: GeoPoint = { latitude: 33.5138, longitude: 36.2765 };
const SERVER_POINT: GeoPoint = { latitude: 33.50312, longitude: 36.25019 };
const UNIT_PATH = '/field/unit';

const today = (h: number, m: number) => {
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toISOString();
};

const unitFromServer = (extra: Partial<FieldUnit> = {}): FieldUnit => ({
  id: 3,
  name: 'إطفاء المزة 3',
  unit_type: 'الدفاع المدني',
  availability: 'busy',
  location: null,
  location_updated_at: null,
  ...extra,
});

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

type Call = [string, string, { body?: UpdateRequest } | undefined];
let request: jest.Mock;
/** The unit as the mocked server holds it: what GET /field/unit returns. Starts offline, no fix. */
let serverUnit: FieldUnit;
/** The server's answer to each GET /field/unit; the default returns `serverUnit`. */
let read: () => Promise<FieldUnit>;
/** The server's answer to each PATCH /field/unit; the default applies the request to `serverUnit`. */
let patch: (body: UpdateRequest) => Promise<FieldUnit>;

function mockApi() {
  serverUnit = unitFromServer({ availability: 'offline' });
  read = async () => serverUnit;
  patch = async (body) => {
    serverUnit = unitFromServer({
      ...serverUnit,
      ...(body.availability ? { availability: body.availability } : {}),
      ...(body.location ? { location: SERVER_POINT, location_updated_at: today(22, 58) } : {}),
    });
    return serverUnit;
  };
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === UNIT_PATH) return read();
    if (method === 'patch' && path === UNIT_PATH) return patch(options?.body ?? {});
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

/** PATCH /field/unit calls only (the reads are counted by `readCalls`). */
const unitCalls = () =>
  request.mock.calls.filter((c: Call) => c[0] === 'patch' && c[1] === UNIT_PATH);
const readCalls = () =>
  request.mock.calls.filter((c: Call) => c[0] === 'get' && c[1] === UNIT_PATH);
const bodies = () => unitCalls().map((c: Call) => c[2]?.body);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The radio's accessible name is "<label>, <description>"; match the label at the start only. */
const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name},`) });
const isChecked = (name: string) => radio(name).props.accessibilityState?.checked === true;
const checkedRadios = () =>
  screen.queryAllByRole('radio').filter((r) => r.props.accessibilityState?.checked === true);

/** Opens the Unit tab and waits until the first read of the unit has been answered. */
async function openUnit() {
  const view = await renderApp(<UnitRoute />);
  await screen.findByText('إطفاء المزة 3');
  await act(async () => undefined);
  return view;
}

/** The availability chip (unit card on 09, Missions header on 02) is found by its accessible name. */
const chip = (level: string) => screen.queryByLabelText(ar.chipLabel.replace('{{level}}', level));

let appStateListeners: Set<(state: AppStateStatus) => void>;
function setAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}
async function moveAppTo(state: AppStateStatus) {
  setAppState(state);
  await act(async () => {
    for (const listener of appStateListeners) listener(state);
  });
}

beforeEach(async () => {
  await resetAll();
  mockFocusEffects.length = 0;
  setAppState('active');
  appStateListeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.add(fn);
    return { remove: () => appStateListeners.delete(fn) } as never;
  });
  // Stateful like the OS: undetermined until asked; a granted request is what later checks return.
  // A test that overrides one answer (mockResolvedValueOnce / mockResolvedValue) bypasses this state.
  let osPermission = permission('undetermined');
  jest.mocked(Location.getForegroundPermissionsAsync).mockReset();
  jest.mocked(Location.getForegroundPermissionsAsync).mockImplementation(async () => osPermission);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockReset();
  jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(async () => {
    osPermission = permission('granted');
    return osPermission;
  });
  jest.mocked(Location.getCurrentPositionAsync).mockReset();
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({
    coords: { ...DAMASCUS, accuracy: 10 },
    timestamp: 0,
  } as never);
  jest.mocked(Linking.openSettings).mockClear();
  await signInAs('Field Unit Representative', {
    field_unit: { id: 3, name: 'إطفاء المزة 3', unit_type: 'الدفاع المدني' },
  });
  mockApi();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('FR-021 foreground location service', () => {
  it('FR-021 returns one WGS-84 point when the permission is already granted', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    await expect(getCurrentPosition()).resolves.toEqual(DAMASCUS);
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Balanced,
    });
  });

  it('FR-021 falls back to GPS, without system UI, when there is no balanced fix', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockRejectedValueOnce(new Error('Current location is unavailable'));
    await expect(getCurrentPosition({ silent: true })).resolves.toEqual(DAMASCUS);
    expect(jest.mocked(Location.getCurrentPositionAsync).mock.calls).toEqual([
      [{ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false }],
      [{ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }],
    ]);
  });

  it('FR-021 asks GPS after 5 seconds when the balanced fix never comes (Location Accuracy off)', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(new Promise(() => {}));
    const result = getCurrentPosition({ silent: true });
    await jest.advanceTimersByTimeAsync(4_999);
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual(DAMASCUS);
    expect(Location.getCurrentPositionAsync).toHaveBeenLastCalledWith({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: false,
    });
  });

  it('FR-021 never asks for the permission itself and fails as denied without it', async () => {
    await expect(getCurrentPosition()).rejects.toEqual(new LocationError('denied'));
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('FR-021 a failed fix is unavailable; an invalid point is never returned', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    // Neither the balanced fix nor GPS.
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockRejectedValueOnce(new Error('no fix'))
      .mockRejectedValueOnce(new Error('no fix'));
    await expect(getCurrentPosition()).rejects.toEqual(new LocationError('unavailable'));
    for (const coords of [
      { latitude: Number.NaN, longitude: 36.2 },
      { latitude: 91, longitude: 36.2 },
      { latitude: 33.5, longitude: -181 },
    ]) {
      jest
        .mocked(Location.getCurrentPositionAsync)
        .mockResolvedValueOnce({ coords: { ...coords, accuracy: 5 }, timestamp: 0 } as never);
      await expect(getCurrentPosition()).rejects.toEqual(new LocationError('unavailable'));
    }
  });

  it('FR-021 a fix that takes longer than 15 seconds times out', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockReturnValue(new Promise<never>(() => undefined));
    const result = getCurrentPosition().catch((error: unknown) => error);
    await act(() => jest.advanceTimersByTimeAsync(15_000));
    await expect(result).resolves.toEqual(new LocationError('timeout'));
  });

  it('FR-021 Q10 the periodic sender sends at once, then every 60 s, silently', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    const send = jest.fn<Promise<void>, [GeoPoint]>().mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });
    updates.start();
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith(DAMASCUS);
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: false,
    });
    await act(() => jest.advanceTimersByTimeAsync(UNIT_LOCATION_INTERVAL_MS - 1));
    expect(send).toHaveBeenCalledTimes(1);
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(send).toHaveBeenCalledTimes(2);
    expect(UNIT_LOCATION_INTERVAL_MS).toBe(60_000);
    updates.stop();
  });

  it('FR-021 a rejected send skips that tick only; stop drops a fix still in progress', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    const send = jest
      .fn<Promise<void>, [GeoPoint]>()
      .mockRejectedValueOnce(apiError(429, 'rate_limited'))
      .mockResolvedValue(undefined);
    const updates = createForegroundUpdates({ send });
    updates.start();
    await act(() => jest.advanceTimersByTimeAsync(0));
    await act(() => jest.advanceTimersByTimeAsync(UNIT_LOCATION_INTERVAL_MS));
    expect(send).toHaveBeenCalledTimes(2);

    const fix = deferred<never>();
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(fix.promise);
    await act(() => jest.advanceTimersByTimeAsync(UNIT_LOCATION_INTERVAL_MS));
    updates.stop();
    fix.resolve({ coords: { ...DAMASCUS, accuracy: 3 }, timestamp: 0 } as never);
    await act(() => jest.advanceTimersByTimeAsync(UNIT_LOCATION_INTERVAL_MS * 2));
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('FR-021 unit screen (design 09)', () => {
  it('FR-021 NFR-022 shows the unit card, the three availability cards and the map note in Arabic', async () => {
    await openUnit();
    expect(screen.getByRole('header', { name: ar.title })).toBeTruthy();
    expect(screen.getByText('الدفاع المدني')).toBeTruthy();
    expect(screen.getByText(ar.availabilityTitle)).toBeTruthy();
    // The chip repeats the current label, so the cards are read inside the radio group.
    const group = within(screen.getByLabelText(ar.availabilityTitle));
    for (const level of ['available', 'busy', 'offline'] as const) {
      // Never colour alone: each card carries its label and description.
      expect(group.getByText(ar.availability[level])).toBeTruthy();
      expect(group.getByText(ar.availabilityHint[level])).toBeTruthy();
    }
    expect(screen.getByLabelText(ar.availabilityTitle).props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByRole('button', { name: ar.updateLocation })).toBeTruthy();
    expect(screen.getByText(ar.mapNote)).toBeTruthy();
    expect(screen.queryByText(resources.ar.mobile.unit.notYet)).toBeNull();
  });

  it('NFR-022 shows the English copy when the language is English', async () => {
    useLanguageStore.getState().setLanguage('en');
    await openUnit();
    expect(screen.getByRole('header', { name: en.title })).toBeTruthy();
    const group = within(screen.getByLabelText(en.availabilityTitle));
    for (const level of ['available', 'busy', 'offline'] as const) {
      expect(group.getByText(en.availability[level])).toBeTruthy();
      expect(group.getByText(en.availabilityHint[level])).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: en.updateLocation })).toBeTruthy();
    expect(screen.getByText(en.mapNote)).toBeTruthy();
  });
});

describe('FR-021 TB-S7-2 unit read (getMyFieldUnit)', () => {
  it('FR-021 opening the screen reads GET /field/unit once and preselects the server availability', async () => {
    serverUnit = unitFromServer({ availability: 'busy' });
    await openUnit();
    expect(readCalls()).toHaveLength(1);
    expect(readCalls()[0]?.slice(0, 2)).toEqual(['get', UNIT_PATH]);
    expect(unitCalls()).toHaveLength(0);
    expect(isChecked(ar.availability.busy)).toBe(true);
    expect(checkedRadios()).toHaveLength(1);
    // The S7-G1 notice is gone for good.
    expect(screen.queryByText(ar.availabilityUnknown)).toBeNull();
  });

  it('FR-021 the unit card carries the availability chip with a label (design 09, never colour alone)', async () => {
    serverUnit = unitFromServer({ availability: 'busy' });
    await openUnit();
    const busy = chip(ar.availability.busy);
    expect(busy).toBeTruthy();
    expect(within(busy!).getByText(ar.availability.busy)).toBeTruthy();
    expect(busy).toHaveStyle({ backgroundColor: light['avail-busy-bg'] });
    expect(within(busy!).getByText(ar.availability.busy)).toHaveStyle({
      color: light['avail-busy-fg'],
    });
  });

  it('FR-021 the location card shows the server location and time on first render', async () => {
    serverUnit = unitFromServer({ location: SERVER_POINT, location_updated_at: today(22, 58) });
    await openUnit();
    const card = screen.getByTestId('unit-location-card');
    expect(within(card).getByText(ar.locationUpdated.replace('{{time}}', '22:58'))).toBeTruthy();
    expect(within(card).getByText(isolated('33.5031, 36.2502'))).toBeTruthy();
    expect(within(card).queryByText(ar.locationNever)).toBeNull();
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('FR-021 a unit without a fix says "never"', async () => {
    await openUnit();
    const card = screen.getByTestId('unit-location-card');
    expect(within(card).getByText(ar.locationTitle)).toBeTruthy();
    expect(within(card).getByText(ar.locationNever)).toBeTruthy();
  });

  it('FR-021 while the first read is pending nothing is checked and every card is locked', async () => {
    const answer = deferred<FieldUnit>();
    read = () => answer.promise;
    await renderApp(<UnitRoute />);
    expect(await screen.findByText(ar.loading)).toBeTruthy();
    expect(checkedRadios()).toHaveLength(0);
    for (const r of screen.getAllByRole('radio')) {
      expect(r.props.accessibilityState?.disabled).toBe(true);
    }
    expect(chip(ar.availability.busy)).toBeNull();
    await act(async () => answer.resolve(unitFromServer({ availability: 'available' })));
    await waitFor(() => expect(isChecked(ar.availability.available)).toBe(true));
    expect(screen.queryByText(ar.loading)).toBeNull();
  });

  it('FR-021 a 403 (no unit) shows the notice, no picker, no chip, no location card, and is not retried', async () => {
    read = async () => {
      throw apiError(403, 'forbidden');
    };
    await renderApp(<UnitRoute />);
    expect(await screen.findByText(ar.noUnit)).toBeTruthy();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByTestId('unit-location-card')).toBeNull();
    for (const level of ['available', 'busy', 'offline'] as const) {
      expect(chip(ar.availability[level])).toBeNull();
    }
    await act(async () => undefined);
    expect(readCalls()).toHaveLength(1);
  });

  it('FR-021 a failed read shows the error and Retry, never a guessed availability', async () => {
    let fail = true;
    read = async () => {
      if (fail) throw apiError(0, 'network_error');
      return unitFromServer({ availability: 'busy' });
    };
    await renderApp(<UnitRoute />);
    expect(await screen.findByText(ar.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(errAr.network_error)).toBeTruthy();
    expect(checkedRadios()).toHaveLength(0);
    expect(chip(ar.availability.busy)).toBeNull();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));
    expect(screen.queryByText(ar.loadError)).toBeNull();
  });

  it('FR-021 a change made in another session shows after the app returns to the foreground', async () => {
    serverUnit = unitFromServer({ availability: 'busy' });
    await openUnit();
    serverUnit = unitFromServer({ availability: 'available' });
    await moveAppTo('background');
    expect(readCalls()).toHaveLength(1);
    await moveAppTo('active');
    await waitFor(() => expect(isChecked(ar.availability.available)).toBe(true));
    expect(readCalls()).toHaveLength(2);
    expect(chip(ar.availability.available)).toBeTruthy();
  });

  it('FR-021 a change made in another session shows when the Unit tab is focused again', async () => {
    serverUnit = unitFromServer({ availability: 'busy' });
    await openUnit();
    serverUnit = unitFromServer({ availability: 'offline' });
    await act(async () => {
      for (const effect of mockFocusEffects) effect();
    });
    await waitFor(() => expect(isChecked(ar.availability.offline)).toBe(true));
    expect(readCalls()).toHaveLength(2);
  });

  it('FR-021 pull-to-refresh reads the unit again', async () => {
    await openUnit();
    serverUnit = unitFromServer({ availability: 'available' });
    // The RN mock of RefreshControl keeps no props: the pull is driven through the ScrollView's control.
    const scroll = screen.getByTestId('unit-scroll');
    await act(async () => {
      (scroll.props.refreshControl as { props: { onRefresh: () => void } }).props.onRefresh();
    });
    await waitFor(() => expect(isChecked(ar.availability.available)).toBe(true));
    expect(readCalls()).toHaveLength(2);
  });

  it('FR-021 a PATCH 200 is written into the same cache entry: radio and chip follow, no extra read', async () => {
    await openUnit();
    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));
    expect(chip(ar.availability.busy)).toBeTruthy();
    expect(chip(ar.availability.offline)).toBeNull();
    expect(readCalls()).toHaveLength(1);
  });

  it('FR-021 a read still in flight when a PATCH answers never overwrites the newer answer', async () => {
    serverUnit = unitFromServer({ availability: 'busy' });
    await openUnit();
    const stale = deferred<FieldUnit>();
    read = () => stale.promise;
    await moveAppTo('background');
    await moveAppTo('active');
    await waitFor(() => expect(readCalls()).toHaveLength(2));

    await fireEvent.press(radio(ar.availability.offline));
    await waitFor(() => expect(isChecked(ar.availability.offline)).toBe(true));
    await act(async () => stale.resolve(unitFromServer({ availability: 'busy' })));
    await act(async () => undefined);
    expect(isChecked(ar.availability.offline)).toBe(true);
    expect(chip(ar.availability.offline)).toBeTruthy();
  });

  it('FR-021 NFR-022 the unit read strings exist in ar and en and differ', () => {
    for (const key of ['chipLabel', 'loading', 'loadError', 'noUnit', 'locationNever'] as const) {
      expect(ar[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect(ar[key]).not.toBe(en[key]);
    }
  });

  it('NFR-022 the chip reads in English and uses the dark tokens in dark mode', async () => {
    useLanguageStore.getState().setLanguage('en');
    useThemeStore.setState({ preference: 'dark' });
    serverUnit = unitFromServer({ availability: 'available' });
    await openUnit();
    const available = screen.getByLabelText(
      en.chipLabel.replace('{{level}}', en.availability.available),
    );
    expect(available).toHaveStyle({ backgroundColor: dark['avail-available-bg'] });
    expect(within(available).getByText('Available')).toBeTruthy();
  });
});

describe('FR-021 unit availability (updateMyFieldUnit)', () => {
  it('FR-021 sends exactly {availability} and selects the card only after the server confirms', async () => {
    const answer = deferred<FieldUnit>();
    patch = () => answer.promise;
    await openUnit();

    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    expect(unitCalls()[0]).toEqual(['patch', UNIT_PATH, { body: { availability: 'busy' } }]);
    // Pending: the pressed card is not shown as confirmed (the read value stays) and every card is
    // locked.
    expect(isChecked(ar.availability.busy)).toBe(false);
    await waitFor(() => expect(screen.getByText(ar.saving)).toBeTruthy());
    for (const r of screen.getAllByRole('radio')) {
      expect(r.props.accessibilityState?.disabled).toBe(true);
    }
    expect(isChecked(ar.availability.offline)).toBe(true);

    await act(async () => answer.resolve(unitFromServer({ availability: 'busy' })));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));
    expect(checkedRadios()).toHaveLength(1);
  });

  it("FR-021 the selected card is the server's answer, not the pressed one", async () => {
    patch = async () => unitFromServer({ availability: 'available' });
    await openUnit();
    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(isChecked(ar.availability.available)).toBe(true));
    expect(isChecked(ar.availability.busy)).toBe(false);
  });

  it('FR-021 a second press while a change is pending sends nothing', async () => {
    const answer = deferred<FieldUnit>();
    patch = () => answer.promise;
    await openUnit();
    await fireEvent.press(radio(ar.availability.busy));
    await fireEvent.press(radio(ar.availability.offline));
    await fireEvent.press(radio(ar.availability.busy));
    await act(async () => answer.resolve(unitFromServer({ availability: 'busy' })));
    expect(unitCalls()).toHaveLength(1);
  });

  it('FR-021 pressing the confirmed availability again sends nothing', async () => {
    await openUnit();
    // The read value (offline) is already confirmed.
    await fireEvent.press(radio(ar.availability.offline));
    await act(async () => undefined);
    expect(unitCalls()).toHaveLength(0);
    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));
    await fireEvent.press(radio(ar.availability.busy));
    await act(async () => undefined);
    expect(unitCalls()).toHaveLength(1);
  });

  it('FR-021 a network failure keeps the read availability, shows the cause and is not retried', async () => {
    patch = async () => {
      throw apiError(0, 'network_error');
    };
    await openUnit();
    await fireEvent.press(radio(ar.availability.available));
    expect(await screen.findByText(ar.availabilityFailed)).toBeTruthy();
    expect(screen.getByText(errAr.network_error)).toBeTruthy();
    expect(isChecked(ar.availability.offline)).toBe(true);
    expect(isChecked(ar.availability.available)).toBe(false);
    await act(async () => undefined);
    expect(unitCalls()).toHaveLength(1);
  });

  it('FR-021 a rejected change rolls back to the last confirmed availability', async () => {
    await openUnit();
    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));

    patch = async () => {
      throw apiError(403, 'forbidden');
    };
    await fireEvent.press(radio(ar.availability.offline));
    expect(await screen.findByText(errAr.forbidden)).toBeTruthy();
    expect(isChecked(ar.availability.busy)).toBe(true);
    expect(isChecked(ar.availability.offline)).toBe(false);
  });

  it.each([
    [422, 'validation_failed'],
    [500, 'internal_error'],
  ] as const)('FR-021 a %i answer shows its localized message', async (status, code) => {
    patch = async () => {
      throw apiError(status, code);
    };
    await openUnit();
    await fireEvent.press(radio(ar.availability.busy));
    expect(await screen.findByText(errAr[code])).toBeTruthy();
    expect(isChecked(ar.availability.offline)).toBe(true);
    expect(checkedRadios()).toHaveLength(1);
  });

  it('FR-021 a later success clears the failure message', async () => {
    patch = async () => {
      throw apiError(0, 'network_error');
    };
    await openUnit();
    await fireEvent.press(radio(ar.availability.busy));
    await screen.findByText(ar.availabilityFailed);
    mockApi();
    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));
    expect(screen.queryByText(ar.availabilityFailed)).toBeNull();
  });

  it.each([
    ['light', light],
    ['dark', dark],
  ] as const)(
    'NFR-022 availability dots use the semantic tokens in %s mode',
    async (scheme, colors) => {
      useThemeStore.setState({ preference: scheme });
      await openUnit();
      for (const level of ['available', 'busy', 'offline'] as const) {
        const dot = screen.getByTestId(`availability-dot-${level}`);
        expect(dot.props.style).toEqual(
          expect.objectContaining({ backgroundColor: colors[`avail-${level}-solid`] }),
        );
      }
    },
  );
});

describe('FR-021 update location now', () => {
  it('FR-021 asks for the permission, takes one fix and sends exactly {location}', async () => {
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(unitCalls()[0]).toEqual(['patch', UNIT_PATH, { body: { location: DAMASCUS } }]);
  });

  it("FR-021 shows the server's location and time only after the 200", async () => {
    const answer = deferred<FieldUnit>();
    patch = () => answer.promise;
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    expect(screen.getByText(ar.sendingLocation)).toBeTruthy();
    expect(screen.queryByText(isolated('33.5138, 36.2765'))).toBeNull();
    expect(screen.queryByText(/22:58/)).toBeNull();

    await act(async () =>
      answer.resolve(
        unitFromServer({ location: SERVER_POINT, location_updated_at: today(22, 58) }),
      ),
    );
    expect(await screen.findByText(ar.locationUpdated.replace('{{time}}', '22:58'))).toBeTruthy();
    expect(screen.getByText(isolated('33.5031, 36.2502'))).toBeTruthy();
    expect(screen.queryByText(ar.locationNever)).toBeNull();
  });

  it('FR-021 a second press while locating or sending does nothing', async () => {
    const answer = deferred<FieldUnit>();
    patch = () => answer.promise;
    await openUnit();
    const button = screen.getByRole('button', { name: ar.updateLocation });
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await act(async () => answer.resolve(unitFromServer({ location: SERVER_POINT })));
    expect(unitCalls()).toHaveLength(1);
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  });

  it('FR-021 Q10 denied permission shows a message and a retry; nothing is sent', async () => {
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockResolvedValueOnce(permission('denied'));
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    expect(await screen.findByText(ar.locationDenied)).toBeTruthy();
    expect(unitCalls()).toHaveLength(0);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByText(ar.locationDenied)).toBeNull());
  });

  it('FR-021 a permission the OS will not ask again points to the settings', async () => {
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockResolvedValueOnce(permission('denied', false));
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    expect(await screen.findByText(ar.locationBlocked)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: resources.ar.mobile.permissions.openSettings }),
    );
    expect(Linking.openSettings).toHaveBeenCalledTimes(1);
    expect(unitCalls()).toHaveLength(0);
  });

  it('FR-021 an already granted permission is not asked again', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-021 no fix: a localized message and nothing is sent', async () => {
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockRejectedValueOnce(new Error('off'))
      .mockRejectedValueOnce(new Error('off'));
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    expect(await screen.findByText(ar.locationUnavailable)).toBeTruthy();
    expect(unitCalls()).toHaveLength(0);
  });

  it('FR-021 a fix that times out shows its message and nothing is sent', async () => {
    jest.useFakeTimers();
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockReturnValue(new Promise<never>(() => undefined));
    await renderApp(<UnitRoute />);
    await act(() => jest.advanceTimersByTimeAsync(0));
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await act(() => jest.advanceTimersByTimeAsync(15_000));
    expect(screen.getByText(ar.locationTimeout)).toBeTruthy();
    expect(unitCalls()).toHaveLength(0);
  });

  it('FR-021 a fix that the server rejects is not shown as sent', async () => {
    patch = async () => {
      throw apiError(0, 'network_error');
    };
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    expect(await screen.findByText(ar.locationFailed)).toBeTruthy();
    expect(screen.getByText(errAr.network_error)).toBeTruthy();
    expect(screen.queryByText(isolated('33.5138, 36.2765'))).toBeNull();
    expect(screen.queryByText(/22:58/)).toBeNull();
    expect(screen.getByText(ar.locationNever)).toBeTruthy();
    await act(async () => undefined);
    expect(unitCalls()).toHaveLength(1);
  });

  it("FR-021 the location answer carries the server's availability, which becomes the last known state", async () => {
    patch = async () =>
      unitFromServer({
        availability: 'available',
        location: SERVER_POINT,
        location_updated_at: today(22, 58),
      });
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await waitFor(() => expect(isChecked(ar.availability.available)).toBe(true));
  });

  it('NFR-013 coordinates are never logged nor written to AsyncStorage', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      jest.spyOn(console, level).mockImplementation(() => undefined),
    );
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    await openUnit();
    await fireEvent.press(screen.getByRole('button', { name: ar.updateLocation }));
    await screen.findByText(isolated('33.5031, 36.2502'));
    await fireEvent.press(radio(ar.availability.busy));
    await waitFor(() => expect(isChecked(ar.availability.busy)).toBe(true));
    const logged = JSON.stringify(logs.flatMap((spy) => spy.mock.calls));
    expect(logged).not.toMatch(/33\.5|36\.2/);
    const stored = JSON.stringify(setItem.mock.calls);
    expect(stored).not.toMatch(/33\.5|36\.2|latitude|availability/);
  });
});

describe('FR-021 Q10 periodic unit location', () => {
  /** Flushes queries, effects and the permission → fix → request chain without moving the clock. */
  async function flush() {
    for (let round = 0; round < 6; round += 1) {
      await act(() => jest.advanceTimersByTimeAsync(0));
    }
  }
  const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  const locationBodies = () => bodies().filter((b) => b && 'location' in b);

  async function mountApp() {
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    const view = await renderApp(
      <>
        <UnitLocationUpdates />
        <UnitRoute />
      </>,
    );
    await flush();
    return view;
  }

  async function choose(level: Availability) {
    await fireEvent.press(radio(ar.availability[level]));
    await flush();
    await advance(1);
    await flush();
  }

  it('FR-021 D-21 sends nothing while the read says offline', async () => {
    await mountApp();
    expect(readCalls()).toHaveLength(1);
    await advance(UNIT_LOCATION_INTERVAL_MS * 3);
    expect(unitCalls()).toHaveLength(0);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it.each(['busy', 'available'] as const)(
    'FR-021 TB-S7-2 a read of %s means on duty: sends at once without touching the picker',
    async (level) => {
      serverUnit = unitFromServer({ availability: level });
      await mountApp();
      await advance(1);
      await flush();
      expect(locationBodies()).toEqual([{ location: DAMASCUS }]);
    },
  );

  it('FR-021 the sender also runs from the read alone, without the Unit screen', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    serverUnit = unitFromServer({ availability: 'busy' });
    await renderApp(<UnitLocationUpdates />);
    await flush();
    await advance(1);
    await flush();
    expect(readCalls()).toHaveLength(1);
    expect(locationBodies()).toHaveLength(1);
  });

  it('FR-021 D-21 an unknown availability (read pending, failed or 403) never starts the sender', async () => {
    const pending = deferred<FieldUnit>();
    read = () => pending.promise;
    await mountApp();
    await advance(UNIT_LOCATION_INTERVAL_MS * 2);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
    await act(async () => pending.reject(apiError(403, 'forbidden')));
    await flush();
    await advance(UNIT_LOCATION_INTERVAL_MS * 2);
    expect(unitCalls()).toHaveLength(0);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('FR-021 a read that turns offline (changed elsewhere) stops the sender', async () => {
    serverUnit = unitFromServer({ availability: 'busy' });
    await mountApp();
    await advance(1);
    await flush();
    expect(locationBodies()).toHaveLength(1);
    serverUnit = unitFromServer({ availability: 'offline' });
    await act(async () => {
      for (const effect of mockFocusEffects) effect();
    });
    await flush();
    expect(isChecked(ar.availability.offline)).toBe(true);
    await advance(UNIT_LOCATION_INTERVAL_MS * 3);
    expect(locationBodies()).toHaveLength(1);
  });

  it('FR-021 once the server confirms an on-duty availability, sends at once and every 60 s', async () => {
    await mountApp();
    await choose('busy');
    expect(locationBodies()).toEqual([{ location: DAMASCUS }]);
    await advance(UNIT_LOCATION_INTERVAL_MS);
    await flush();
    expect(locationBodies()).toHaveLength(2);
    await advance(UNIT_LOCATION_INTERVAL_MS);
    await flush();
    expect(locationBodies()).toHaveLength(3);
  });

  it('FR-021 a failed availability change does not start the sender', async () => {
    patch = async (body) => {
      if (body.availability) throw apiError(0, 'network_error');
      return unitFromServer();
    };
    await mountApp();
    await choose('available');
    await advance(UNIT_LOCATION_INTERVAL_MS * 2);
    expect(locationBodies()).toHaveLength(0);
  });

  it('FR-021 D-32 stops in the background and resumes in the foreground', async () => {
    await mountApp();
    await choose('available');
    expect(locationBodies()).toHaveLength(1);
    await moveAppTo('background');
    await advance(UNIT_LOCATION_INTERVAL_MS * 3);
    expect(locationBodies()).toHaveLength(1);
    await moveAppTo('active');
    await flush();
    await advance(1);
    await flush();
    expect(locationBodies()).toHaveLength(2);
  });

  it('FR-021 offline stops the sender', async () => {
    await mountApp();
    await choose('busy');
    expect(locationBodies()).toHaveLength(1);
    await choose('offline');
    await advance(UNIT_LOCATION_INTERVAL_MS * 3);
    expect(locationBodies()).toHaveLength(1);
  });

  it('FR-021 Q10 without the OS permission nothing is sent and the permission is never asked', async () => {
    await mountApp();
    await choose('busy');
    const before = locationBodies().length;
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('denied'));
    await advance(UNIT_LOCATION_INTERVAL_MS * 2);
    await flush();
    expect(locationBodies()).toHaveLength(before);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-021 Q10 a 429 tick is skipped silently and the next tick sends again', async () => {
    let calls = 0;
    patch = async (body) => {
      if (body.location) {
        calls += 1;
        if (calls === 2) throw apiError(429, 'rate_limited');
        return unitFromServer({ availability: 'busy', location: SERVER_POINT });
      }
      return unitFromServer({ availability: body.availability ?? 'busy' });
    };
    await mountApp();
    await choose('busy');
    await advance(UNIT_LOCATION_INTERVAL_MS);
    await flush();
    expect(screen.queryByText(errAr.rate_limited)).toBeNull();
    expect(screen.queryByText(ar.locationFailed)).toBeNull();
    await advance(UNIT_LOCATION_INTERVAL_MS);
    await flush();
    expect(calls).toBe(3);
  });

  it('FR-021 an older tick answer never overrides a newer availability', async () => {
    const tick = deferred<FieldUnit>();
    let locationCalls = 0;
    patch = async (body) => {
      if (body.location) {
        locationCalls += 1;
        if (locationCalls === 2) return tick.promise;
        return unitFromServer({ availability: 'busy', location: SERVER_POINT });
      }
      return unitFromServer({ availability: body.availability ?? 'busy' });
    };
    await mountApp();
    await choose('busy');
    await advance(UNIT_LOCATION_INTERVAL_MS);
    await flush();
    expect(locationCalls).toBe(2);
    await choose('offline');
    expect(isChecked(ar.availability.offline)).toBe(true);
    await act(async () =>
      tick.resolve(unitFromServer({ availability: 'busy', location: SERVER_POINT })),
    );
    await flush();
    expect(isChecked(ar.availability.offline)).toBe(true);
  });

  it('FR-021 sign-out (unmount) stops the sender and forgets the unit state', async () => {
    // One provider (one QueryClient) for the whole test, as in the app: only the signed-in tree
    // mounts and unmounts.
    jest.useFakeTimers();
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    const signedInTree = (signedIn: boolean) =>
      signedIn ? (
        <>
          <UnitLocationUpdates />
          <UnitRoute />
        </>
      ) : (
        <></>
      );
    const view = await renderApp(signedInTree(true));
    await flush();
    await choose('busy');
    expect(locationBodies()).toHaveLength(1);

    await view.rerender(<AppProviders>{signedInTree(false)}</AppProviders>);
    await flush();
    await advance(UNIT_LOCATION_INTERVAL_MS * 3);
    expect(locationBodies()).toHaveLength(1);

    // Signing in again reads the unit again: the server kept "busy" (as after an app restart), so it
    // is selected and the sender starts again.
    await view.rerender(<AppProviders>{signedInTree(true)}</AppProviders>);
    await flush();
    await advance(1);
    await flush();
    expect(readCalls()).toHaveLength(2);
    expect(isChecked(ar.availability.busy)).toBe(true);
    expect(locationBodies()).toHaveLength(2);
  });

  it('FR-021 sign-out forgets the unit: nothing is checked while signed out, and the read is not reused', async () => {
    jest.useFakeTimers();
    const view = await renderApp(
      <>
        <UnitLocationUpdates />
        <UnitRoute />
      </>,
    );
    await flush();
    await choose('busy');
    await view.rerender(<AppProviders>{<></>}</AppProviders>);
    await flush();
    // The next session waits for its own read before anything is checked.
    const next = deferred<FieldUnit>();
    read = () => next.promise;
    await view.rerender(
      <AppProviders>
        <UnitRoute />
      </AppProviders>,
    );
    await flush();
    expect(checkedRadios()).toHaveLength(0);
    await act(async () => next.resolve(unitFromServer({ availability: 'available' })));
    await flush();
    expect(isChecked(ar.availability.available)).toBe(true);
  });
});

describe('FR-021 FR-032 one location send after each successful transition', () => {
  const ID = 'a0000000-0000-4000-8000-00000000000a';

  async function hook() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return await renderHook(() => useMissionTransition(ID), { wrapper });
  }

  function mockTransition(result: () => Promise<unknown>) {
    request = jest.fn(async (...[method, path, options]: Call) => {
      if (method === 'patch' && path === UNIT_PATH) return patch(options?.body ?? {});
      if (method === 'post' && path === '/field/assignments/{assignmentId}/en-route')
        return result();
      if (method === 'get') return { data: [], meta: { page: 1, per_page: 20, total: 0 } };
      throw new Error(`unexpected ${method} ${path}`);
    });
    jest.spyOn(api, 'request').mockImplementation(request as never);
  }

  const success = async () => ({
    assignment: {
      id: ID,
      report_id: 'c41e77a2-2222-4000-8000-000000000002',
      mission_status: 'en_route',
      assigned_at: today(22, 52),
      report: {
        report_type: { id: 2, category: 'الطوارئ المدنية', name: 'تسرب غاز' },
        severity: 'high',
        status: 'en_route',
        location_text: null,
        location: null,
      },
    },
    report_status: 'en_route',
  });

  it('FR-021 sends {location} once after a confirmed transition when the permission is granted', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    mockTransition(success);
    const { result } = await hook();
    await act(() => result.current.run('markEnRoute'));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    expect(unitCalls()[0]).toEqual(['patch', UNIT_PATH, { body: { location: DAMASCUS } }]);
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: false,
    });
  });

  it('FR-021 without the permission nothing is sent and the permission is not asked', async () => {
    mockTransition(success);
    const { result } = await hook();
    await act(() => result.current.run('markEnRoute'));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    await act(async () => undefined);
    expect(unitCalls()).toHaveLength(0);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-021 a failed transition sends no location', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    mockTransition(async () => {
      throw apiError(409, 'invalid_state_transition');
    });
    const { result } = await hook();
    await act(() => result.current.run('markEnRoute'));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    await act(async () => undefined);
    expect(unitCalls()).toHaveLength(0);
  });

  it('FR-032 a failed location send leaves the confirmed transition as it is', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
    patch = async () => {
      throw apiError(0, 'network_error');
    };
    mockTransition(success);
    const { result } = await hook();
    await act(() => result.current.run('markEnRoute'));
    await waitFor(() => expect(unitCalls()).toHaveLength(1));
    await act(async () => undefined);
    expect(result.current.error).toBeNull();
  });
});

describe('FR-021 unit screen regions', () => {
  it('NFR-022 the location card groups its heading, coordinates and button', async () => {
    await openUnit();
    const card = screen.getByTestId('unit-location-card');
    expect(within(card).getByRole('button', { name: ar.updateLocation })).toBeTruthy();
    expect(within(card).getByText(ar.locationNever)).toBeTruthy();
  });

  it.each([
    ['ar', { latitude: 33.50312, longitude: 36.25019 }, '33.5031, 36.2502'],
    ['ar', { latitude: -33.86882, longitude: -70.64827 }, '-33.8688, -70.6483'],
    ['en', { latitude: -33.86882, longitude: 151.20929 }, '-33.8688, 151.2093'],
  ] as const)(
    'NFR-022 FR-021 (%s) the server point %j shows latitude, comma, longitude in one LTR isolate (P8a bidi)',
    async (language, location, plain) => {
      useLanguageStore.getState().setLanguage(language);
      patch = async () => unitFromServer({ location, location_updated_at: today(22, 58) });
      await openUnit();
      const card = screen.getByTestId('unit-location-card');
      const copy = language === 'ar' ? ar : en;
      await fireEvent.press(within(card).getByRole('button', { name: copy.updateLocation }));
      const coords = await within(card).findByText(isolated(plain));
      const text = String(coords.props.children);
      expect(text).toBe(`${LRI}${plain}${PDI}`);
      expect(countOf(text, LRI)).toBe(1);
      expect(countOf(text, PDI)).toBe(1);
      // The fix the device sent is the plain number pair; no isolate reaches the request.
      expect(JSON.stringify(unitCalls())).not.toMatch(/[\u2066\u2069]/);
    },
  );
});
