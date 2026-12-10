// S10 P2: privacy of area alerts (NFR-012, H6; root CLAUDE.md "never log coordinates", "no report
// data in AsyncStorage"). Spies over full flows (list, detail, mark read, errors, callouts): nothing
// about an alert (title, description, centre coordinates, radius) reaches the console, AsyncStorage
// or SecureStore; the list request carries only page / per_page; S10 sends no device location;
// unexpected identity fields in a response never reach the screen.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import {
  alertNotification,
  alertsPage,
  FIRE,
  GAS,
  mockAlertsApi,
  notificationsPage,
  settleInAct,
  type AlertsMock,
  type Call,
} from './area-alerts-fixtures';
import { AlertsFlowScreens } from './area-alerts-harness';
import { pullToRefresh } from './chat-harness';
import { router, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const SECRET = {
  title: 'تسرب غاز سري في المزة',
  description: 'وصف سري للخطر قرب ساحة المواساة',
  latitude: 33.123456,
  longitude: 36.654321,
  sender: 'Dispatcher Rami Khalil',
  phone: '+963911222333',
};
const LEAK = {
  ...GAS,
  title: SECRET.title,
  hazard_description: SECRET.description,
  center: { latitude: SECRET.latitude, longitude: SECRET.longitude },
  // Not in AreaAlert: must never be shown (H1 / D-20 style defence).
  created_by: { full_name: SECRET.sender, phone: SECRET.phone },
  reporter: { full_name: SECRET.sender },
};
const NEEDLES = [
  SECRET.title,
  SECRET.description,
  String(SECRET.latitude),
  String(SECRET.longitude),
  SECRET.sender,
  SECRET.phone,
];

let mock: AlertsMock;
let consoleCalls: unknown[][];

const contains = (value: unknown, needle: string): boolean => {
  try {
    return JSON.stringify(value)?.includes(needle) ?? false;
  } catch {
    return String(value).includes(needle);
  }
};

function leaked(calls: unknown[][]): string[] {
  return NEEDLES.filter((needle) => calls.some((args) => args.some((a) => contains(a, needle))));
}

/** List → pull (fails) → detail (marks read) → back → foreground, with errors on the way. */
async function fullFlow() {
  startAt('/alerts');
  await renderApp(<AlertsFlowScreens />);
  await screen.findByText(SECRET.title);
  mock.server.alerts = async () => {
    throw apiError(500, 'internal_error');
  };
  await pullToRefresh();
  await fireEvent.press(screen.getByTestId(`area-alert-${GAS.id}`));
  await screen.findByTestId('area-alert-detail');
  await waitFor(() => expect(mock.scanQueries()).toHaveLength(1));
  await act(async () => router.back());
  await screen.findByTestId('area-alerts-list');
  await settleInAct();
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen', { location_consent: false });
  mock = mockAlertsApi();
  mock.server.alerts = async () => alertsPage([LEAK, FIRE]);
  mock.server.unread = async (q) =>
    q.per_page === 100
      ? notificationsPage([alertNotification(1, GAS.id)])
      : notificationsPage([], 1, 1);
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'granted',
    granted: true,
    canAskAgain: true,
    expires: 'never',
  } as never);
  consoleCalls = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    // Pass calls through so act() warnings stay visible in the run.
    // eslint-disable-next-line no-console
    const real = console[level];
    jest.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      consoleCalls.push(args);
      real(...args);
    });
  }
});

describe('NFR-012 area alerts privacy', () => {
  afterEach(settleInAct);

  it('NFR-012 no alert text, coordinates or identity in console output over a full flow', async () => {
    await fullFlow();
    expect(leaked(consoleCalls)).toEqual([]);
  });

  it('NFR-012 nothing about alerts is written to AsyncStorage or SecureStore', async () => {
    const asyncSet = jest.spyOn(AsyncStorage, 'setItem');
    const asyncMulti = jest.spyOn(AsyncStorage, 'multiSet');
    const secureSet = jest.mocked(SecureStore.setItemAsync);
    secureSet.mockClear();

    await fullFlow();

    const writes = [
      ...asyncSet.mock.calls,
      ...asyncMulti.mock.calls,
      ...secureSet.mock.calls,
    ] as unknown[][];
    expect(leaked(writes)).toEqual([]);
    expect(writes.some((args) => args.some((a) => contains(a, GAS.id)))).toBe(false);
  });

  it('NFR-012 the list request carries only page and per_page: no body, no location', async () => {
    await fullFlow();
    const alertCalls = mock.calls('get', '/me/area-alerts');
    expect(alertCalls.length).toBeGreaterThan(0);
    for (const [, , options] of alertCalls) {
      expect(Object.keys(options ?? {})).toEqual(['query']);
      expect(Object.keys(options?.query ?? {}).sort()).toEqual(['page', 'per_page']);
    }
  });

  it('NFR-012 FR-027 S10 screens send no device location and nothing with coordinates', async () => {
    await fullFlow();
    expect(mock.calls('put', '/me/location')).toEqual([]);
    const sent = mock.request.mock.calls.map((c: Call) => c[2]);
    expect(sent.some((o) => contains(o, '33.5138') || contains(o, String(SECRET.latitude)))).toBe(
      false,
    );
    // The detail never reads a fix of its own.
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('NFR-012 H1 unexpected sender or reporter fields are never rendered (list or detail)', async () => {
    startAt('/alerts');
    await renderApp(<AlertsFlowScreens />);
    await screen.findByText(SECRET.title);
    expect(screen.queryByText(new RegExp(SECRET.sender))).toBeNull();
    expect(screen.queryByText(new RegExp(SECRET.phone.replace('+', '\\+')))).toBeNull();

    await fireEvent.press(screen.getByTestId(`area-alert-${GAS.id}`));
    await screen.findByTestId('area-alert-detail');
    expect(screen.queryByText(new RegExp(SECRET.sender))).toBeNull();
    expect(screen.queryByText(new RegExp(String(SECRET.latitude)))).toBeNull();
  });

  it('NFR-012 the mark read requests carry no alert content (only the filter and the notification id)', async () => {
    await fullFlow();
    const unread = mock.calls('get', '/me/notifications').map((c) => c[2]);
    for (const options of unread) {
      expect(Object.keys(options?.query ?? {}).sort()).toEqual(['is_read', 'per_page', 'type']);
    }
    for (const [, , options] of mock.calls('post', '/me/notifications/{notificationId}/read')) {
      expect(options).toEqual({ path: { notificationId: alertNotification(1, GAS.id).id } });
    }
  });
});
