// S10 P1: refreshing area alerts without a timer (FR-012, FR-005; owner Q9, S6 Q4, S9 Q1). Real
// screens on the in-memory stack of ./chat-router, AppState replaced so the app can go to the
// background and back. Proves: one list request on open; one more per tab re-focus, foreground and
// pull; none in the background; triggers at the same time share one request; the home badge
// refetches on home focus and foreground; no interval in the feature or at runtime.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import {
  alertsPage,
  deferred,
  FIRE,
  GAS,
  mockAlertsApi,
  settleInAct,
  type AlertsMock,
} from './area-alerts-fixtures';
import { AlertsFlowScreens } from './area-alerts-harness';
import { captureAppState, emitAppState, isPullRefreshing, pullToRefresh } from './chat-harness';
import { router, startAt } from './chat-router';
import { renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

// The app's tsconfig has no Node types (same pattern as chat-refresh.test.tsx).
declare const __dirname: string;
const fs = jest.requireActual<{
  readdirSync: (path: string) => string[];
  readFileSync: (path: string, encoding: 'utf8') => string;
  statSync: (path: string) => { isDirectory: () => boolean };
}>('fs');

const FIRST = { page: 1, per_page: 20 };
let mock: AlertsMock;

async function openAlerts() {
  startAt('/alerts');
  const view = await renderApp(<AlertsFlowScreens />);
  await screen.findByText(GAS.title);
  return view;
}

/** The detail opens over the list, then Back returns to it (the tab loses and regains focus). */
async function leaveAndReturn() {
  await fireEvent.press(screen.getByTestId(`area-alert-${GAS.id}`));
  await screen.findByTestId('area-alert-detail');
  await act(async () => router.back());
  await screen.findByTestId('area-alerts-list');
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen', { location_consent: true });
  captureAppState();
  mock = mockAlertsApi();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'granted',
    granted: true,
    canAskAgain: true,
    expires: 'never',
  } as never);
});

describe('FR-012 Q9 refresh triggers', () => {
  afterEach(settleInAct);

  it('FR-012 opening the tab sends exactly one list request', async () => {
    await openAlerts();
    await settleInAct();
    expect(mock.alertQueries()).toEqual([FIRST]);
  });

  it('FR-012 the tab regaining focus refetches once and shows a new alert', async () => {
    await openAlerts();
    mock.server.alerts = async () => alertsPage([FIRE, GAS]);

    await leaveAndReturn();

    await screen.findByTestId(`area-alert-${FIRE.id}`);
    expect(mock.alertQueries()).toEqual([FIRST, FIRST]);
  });

  it('FR-012 background fetches nothing; foreground refetches once', async () => {
    await openAlerts();

    await act(async () => emitAppState('background'));
    await settleInAct();
    expect(mock.alertQueries()).toHaveLength(1);

    mock.server.alerts = async () => alertsPage([FIRE, GAS]);
    await act(async () => emitAppState('active'));

    await screen.findByTestId(`area-alert-${FIRE.id}`);
    expect(mock.alertQueries()).toEqual([FIRST, FIRST]);
  });

  it('FR-012 pull to refresh refetches once with its own spinner', async () => {
    await openAlerts();
    await pullToRefresh();
    await waitFor(() => expect(isPullRefreshing()).toBe(false));
    expect(mock.alertQueries()).toEqual([FIRST, FIRST]);
  });

  it('FR-012 focus and foreground at the same time share one request', async () => {
    await openAlerts();
    const page = deferred<unknown>();
    mock.server.alerts = () => page.promise;

    await leaveAndReturn();
    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));
    await pullToRefresh();

    expect(mock.alertQueries()).toEqual([FIRST, FIRST]);
    await act(async () => page.resolve(alertsPage([GAS])));
  });

  it('FR-012 nothing is fetched after leaving the tab for good', async () => {
    const view = await openAlerts();
    await view.unmount();
    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));
    expect(mock.alertQueries()).toHaveLength(1);
  });
});

describe('FR-005 Q9 home badge refresh', () => {
  afterEach(settleInAct);

  it('FR-005 the badge refetches when home regains focus and on foreground, never in the background', async () => {
    startAt('/notifications');
    router.dismissTo('/');
    await renderApp(<AlertsFlowScreens withHome />);
    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(1));

    await act(async () => router.push('/alerts'));
    await screen.findByTestId('area-alerts-list');
    await act(async () => router.back());
    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(2));

    await act(async () => emitAppState('background'));
    await settleInAct();
    expect(mock.badgeQueries()).toHaveLength(2);
    await act(async () => emitAppState('active'));
    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(3));
  });
});

describe('FR-012 Q9 no timer', () => {
  function sources(dir: string): string[] {
    return fs.readdirSync(dir).flatMap((name) => {
      const path = `${dir}/${name}`;
      return fs.statSync(path).isDirectory() ? sources(path) : [path];
    });
  }

  it('FR-012 the area alerts feature has no setInterval, refetchInterval or polling option', () => {
    const files = sources(`${__dirname}/../src/features/area-alerts`);
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf8');
      // Code use only (a call or an option), so comments that explain the rule do not count.
      expect([
        file,
        /\bsetInterval\s*\(|\bsetTimeout\s*\(|refetchInterval(InBackground)?\s*:/.test(code),
      ]).toEqual([file, false]);
    }
  });

  it('FR-012 an open Alerts tab starts no interval in app code or TanStack Query', async () => {
    const realSetInterval = globalThis.setInterval;
    const stacks: string[] = [];
    const spy = jest.spyOn(globalThis, 'setInterval').mockImplementation(((
      ...args: Parameters<typeof setInterval>
    ) => {
      stacks.push(new Error().stack ?? '');
      return realSetInterval(...args);
    }) as typeof setInterval);
    await openAlerts();
    await pullToRefresh();
    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));
    await settleInAct();

    // RNTL's own waitFor polls with setInterval; no interval may come from the app or TanStack.
    const fromApp = stacks.filter((stack) => /mobile-citizen[\\/]src[\\/]|@tanstack/.test(stack));
    expect(fromApp).toEqual([]);
    spy.mockRestore();
  });
});
