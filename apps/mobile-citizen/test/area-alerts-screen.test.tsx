// S10 P1: the Alerts tab screen (FR-012, FR-027, NFR-022; no design, needs review) against the mocked
// shared client in the contract shape: cards, order, loading, empty, error + retry, rows kept on a
// failed refresh, next page and its failure, tap to detail, the location callouts (owner Q6),
// text direction and the dark theme.
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Linking } from 'react-native';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import {
  alertsPage,
  areaAlert,
  deferred,
  FIRE,
  FLOOD,
  GAS,
  mockAlertsApi,
  settleInAct,
  type AlertsMock,
} from './area-alerts-fixtures';
import { AlertsFlowScreens } from './area-alerts-harness';
import { isPullRefreshing, pullToRefresh } from './chat-harness';
import { currentRoute, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const ar = resources.ar.mobile.areaAlerts;
const en = resources.en.mobile.areaAlerts;
const HIDDEN = { includeHiddenElements: true };
const SLOW = { timeout: 5000 };

let mock: AlertsMock;

const permission = (status: 'granted' | 'undetermined' | 'denied', canAskAgain = true) => ({
  status,
  granted: status === 'granted',
  canAskAgain,
  expires: 'never' as const,
});

async function openAlerts() {
  startAt('/alerts');
  const view = await renderApp(<AlertsFlowScreens />);
  await screen.findByTestId('area-alerts-list');
  return view;
}

const card = (id: string) => screen.getByTestId(`area-alert-${id}`);
const cardIds = () =>
  screen
    .queryAllByTestId(/^area-alert-[0-9a-f-]{36}$/)
    .map((node) => String(node.props.testID).replace('area-alert-', ''));

/** Waits until the permission check has settled (the callout depends on it). */
async function settle() {
  await waitFor(() => expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled());
  await act(async () => undefined);
}

beforeEach(async () => {
  await resetAll();
  // Consent on and permission granted unless a test says otherwise: no callout.
  await signInAs('Citizen', { location_consent: true });
  mock = mockAlertsApi();
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockReset()
    .mockResolvedValue(permission('granted') as never);
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockReset()
    .mockResolvedValue(permission('granted') as never);
});

describe('FR-012 area alerts list', () => {
  afterEach(settleInAct);

  it('FR-012 shows the alerts newest first, as the server sends them, under the screen title (ar)', async () => {
    await openAlerts();
    await screen.findByText(GAS.title);
    await settle();

    expect(screen.getByRole('header', { name: ar.title })).toBeTruthy();
    expect(cardIds()).toEqual([GAS.id, FIRE.id, FLOOD.id]);
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 20 }]);
    // No callout when consent is on and the permission is granted.
    expect(screen.queryByTestId('readiness-consent-off')).toBeNull();
    expect(screen.queryByTestId('readiness-permission-needed')).toBeNull();
    expect(screen.queryByTestId('readiness-permission-blocked')).toBeNull();
  });

  it('FR-012 a card shows title, description and time, and is one button with a label and a hint', async () => {
    await openAlerts();
    await screen.findByText(GAS.title);

    const gas = card(GAS.id);
    expect(within(gas).getByText(GAS.title)).toBeTruthy();
    expect(within(gas).getByText(GAS.hazard_description)).toBeTruthy();
    const today = resources.ar.mobile.reports.list.today.replace('{{time}}', '20:10');
    expect(within(gas).getByText(today)).toBeTruthy();
    expect(gas.props.accessibilityRole).toBe('button');
    expect(gas.props.accessibilityLabel).toBe(
      ar.cardLabel.replace('{{title}}', GAS.title).replace('{{time}}', today),
    );
    expect(gas.props.accessibilityHint).toBe(ar.cardHint);
    // The triangle tile is decorative (hidden from screen readers).
    expect(within(gas).getByTestId('area-alert-icon', HIDDEN)).toBeTruthy();
    // Description is clipped to 3 lines, title to 2.
    expect(within(gas).getByText(GAS.hazard_description).props.numberOfLines).toBe(3);
    expect(within(gas).getByText(GAS.title).props.numberOfLines).toBe(2);
  });

  it('FR-012 NFR-022 each text keeps its own direction (English alert in the Arabic UI)', async () => {
    await openAlerts();
    await screen.findByText(FIRE.title);
    const style = (text: string) => {
      const raw = screen.getByText(text).props.style;
      return Object.assign({}, ...(Array.isArray(raw) ? raw.flat() : [raw]));
    };
    expect(style(FIRE.title).writingDirection).toBe('ltr');
    expect(style(GAS.title).writingDirection).toBe('rtl');
    expect(style(FLOOD.title).writingDirection).toBe('rtl');
    expect(style(FLOOD.hazard_description).writingDirection).toBe('ltr');
  });

  it('NFR-022 English UI: title, card label and hint in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    await openAlerts();
    await screen.findByText(GAS.title);

    expect(screen.getByRole('header', { name: en.title })).toBeTruthy();
    expect(card(FIRE.id).props.accessibilityLabel).toMatch(
      /^Area alert: Building fire near Baramkeh, /,
    );
    expect(card(FIRE.id).props.accessibilityHint).toBe(en.cardHint);
  });

  it('FR-012 loading state while the first page is pending', async () => {
    const page = deferred<unknown>();
    mock.server.alerts = () => page.promise;
    await openAlerts();

    expect(screen.getByTestId('area-alerts-loading')).toBeTruthy();
    expect(screen.getByText(ar.loading)).toBeTruthy();
    expect(screen.queryByTestId('area-alerts-empty')).toBeNull();

    await act(async () => page.resolve(alertsPage([GAS])));
    expect(await screen.findByText(GAS.title)).toBeTruthy();
    expect(screen.queryByTestId('area-alerts-loading')).toBeNull();
  });

  it('FR-012 empty state when the first page has no alerts', async () => {
    mock.server.alerts = async () => alertsPage([]);
    await openAlerts();

    expect(await screen.findByText(ar.emptyTitle)).toBeTruthy();
    expect(screen.getByText(ar.emptyBody)).toBeTruthy();
    expect(cardIds()).toEqual([]);
  });

  it('FR-012 error state with the mapped message and a retry that loads the alerts', async () => {
    let fail = true;
    mock.server.alerts = async () => {
      if (fail) throw apiError(0, 'network_error');
      return alertsPage([GAS]);
    };
    await openAlerts();

    expect(await screen.findByText(ar.loadError, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();
    expect(screen.queryByText(ar.emptyTitle)).toBeNull();

    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));

    expect(await screen.findByText(GAS.title)).toBeTruthy();
    expect(screen.queryByText(ar.loadError)).toBeNull();
  });

  it('FR-012 a 403 shows the forbidden message (not the empty state)', async () => {
    mock.server.alerts = async () => {
      throw apiError(403, 'forbidden');
    };
    await openAlerts();
    expect(await screen.findByText(ar.loadError, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.forbidden)).toBeTruthy();
  });

  it('FR-012 an unexpected body shows the generic error, not an empty list', async () => {
    mock.server.alerts = async () => '<html>';
    await openAlerts();
    expect(await screen.findByText(ar.loadError, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.unknown_error)).toBeTruthy();
  });

  it('FR-012 a failed refresh keeps the loaded rows with an inline notice and retry', async () => {
    await openAlerts();
    await screen.findByText(GAS.title);
    mock.server.alerts = async () => {
      throw apiError(500, 'internal_error');
    };

    await pullToRefresh();

    expect(await screen.findByText(ar.refreshError, {}, SLOW)).toBeTruthy();
    expect(cardIds()).toEqual([GAS.id, FIRE.id, FLOOD.id]);
    expect(isPullRefreshing()).toBe(false);

    mock.server.alerts = async () => alertsPage([areaAlert(7), GAS, FIRE, FLOOD]);
    await fireEvent.press(
      within(screen.getByTestId('area-alerts-refresh-error')).getByRole('button', {
        name: resources.ar.common.retry,
      }),
    );
    await waitFor(() => expect(cardIds()[0]).toBe(areaAlert(7).id));
    expect(screen.queryByText(ar.refreshError)).toBeNull();
  });

  // Short server pages (meta.per_page 2) keep every row rendered: FlatList virtualizes long lists
  // in Jest too. The app still asks for per_page 20.
  it('FR-012 the next page loads on scroll with a footer line, once', async () => {
    const second = deferred<unknown>();
    mock.server.alerts = async (q) =>
      q.page === 1 ? alertsPage([FIRE, FLOOD], 1, 3, 2) : second.promise;
    await openAlerts();
    await screen.findByText(FIRE.title);

    const scroll = () =>
      act(async () =>
        screen.getByTestId('area-alerts-list').props.onEndReached?.({ distanceFromEnd: 0 }),
      );
    await scroll();
    expect(await screen.findByText(ar.loadingMore)).toBeTruthy();
    // A second scroll while it loads (current handler) does not start another request.
    await scroll();
    expect(mock.alertQueries()).toHaveLength(2);

    await act(async () => second.resolve(alertsPage([GAS], 2, 3, 2)));
    await screen.findByText(GAS.title);
    await waitFor(() => expect(screen.queryByText(ar.loadingMore)).toBeNull());
    expect(mock.alertQueries()).toEqual([
      { page: 1, per_page: 20 },
      { page: 2, per_page: 20 },
    ]);
  });

  it('FR-012 a failed next page shows a footer error; scrolling never retries it, "Try again" does', async () => {
    let failNext = true;
    mock.server.alerts = async (q) => {
      if (q.page === 1) return alertsPage([FIRE, FLOOD], 1, 3, 2);
      if (failNext) throw apiError(0, 'network_error');
      return alertsPage([GAS], 2, 3, 2);
    };
    await openAlerts();
    await screen.findByText(FIRE.title);
    const scroll = () =>
      act(async () =>
        screen.getByTestId('area-alerts-list').props.onEndReached?.({ distanceFromEnd: 0 }),
      );

    await scroll();
    expect(await screen.findByText(ar.moreError, {}, SLOW)).toBeTruthy();
    const afterFailure = mock.alertQueries().length;

    await scroll();
    await scroll();
    expect(mock.alertQueries()).toHaveLength(afterFailure);
    // The rows already loaded stay.
    expect(screen.getByText(FIRE.title)).toBeTruthy();

    failNext = false;
    await fireEvent.press(
      within(screen.getByTestId('area-alerts-more-error')).getByRole('button', {
        name: resources.ar.common.retry,
      }),
    );
    expect(await screen.findByText(GAS.title)).toBeTruthy();
    expect(screen.queryByText(ar.moreError)).toBeNull();
  });

  it('FR-012 pull to refresh shows its own spinner and reloads', async () => {
    await openAlerts();
    await screen.findByText(GAS.title);
    const page = deferred<unknown>();
    mock.server.alerts = () => page.promise;

    await pullToRefresh();
    expect(isPullRefreshing()).toBe(true);
    // The first-load line is not shown during a pull: the rows stay.
    expect(screen.queryByTestId('area-alerts-loading')).toBeNull();
    expect(cardIds()).toHaveLength(3);

    await act(async () => page.resolve(alertsPage([FIRE])));
    await waitFor(() => expect(isPullRefreshing()).toBe(false));
    expect(cardIds()).toEqual([FIRE.id]);
  });

  it('FR-012 tapping a card opens its detail', async () => {
    await openAlerts();
    await screen.findByText(FIRE.title);

    await fireEvent.press(card(FIRE.id));

    expect(currentRoute()).toMatchObject({
      pathname: '/alerts/[alertId]',
      params: { alertId: FIRE.id },
    });
    expect(await screen.findByTestId('area-alert-detail')).toBeTruthy();
  });

  it('NFR-022 the dark theme uses the dark danger tint on the alert icon', async () => {
    useThemeStore.setState({ preference: 'dark' });
    await openAlerts();
    await screen.findByText(GAS.title);
    const icon = within(card(GAS.id)).getByTestId('area-alert-icon', HIDDEN);
    const dark = colorsFor('dark', 'citizen');
    expect(icon.props.style).toEqual(
      expect.objectContaining({ backgroundColor: dark['callout-danger-bg'] }),
    );
    expect(dark['callout-danger-bg']).not.toBe(colorsFor('light', 'citizen')['callout-danger-bg']);
  });
});

describe('FR-027 D-15 location callouts (owner Q6)', () => {
  afterEach(settleInAct);

  it('FR-027 D-15 consent off: info callout above the alerts; "Turn on" sends consent true', async () => {
    await signInAs('Citizen', { location_consent: false });
    const sent: boolean[] = [];
    mock.server.consent = async (value) => void sent.push(value);
    await openAlerts();
    await screen.findByText(GAS.title);

    const callout = await screen.findByTestId('readiness-consent-off');
    expect(within(callout).getByText(ar.consentOff)).toBeTruthy();
    // Alerts already delivered stay visible.
    expect(cardIds()).toHaveLength(3);

    await fireEvent.press(within(callout).getByRole('button', { name: ar.turnOn }));
    await waitFor(() => expect(sent).toEqual([true]));
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-027 a failed "Turn on" shows the error under the callout', async () => {
    await signInAs('Citizen', { location_consent: false });
    mock.server.consent = async () => {
      throw apiError(0, 'network_error');
    };
    await openAlerts();
    const callout = await screen.findByTestId('readiness-consent-off');

    await fireEvent.press(within(callout).getByRole('button', { name: ar.turnOn }));

    expect(await screen.findByText(resources.ar.errors.network_error)).toBeTruthy();
  });

  it.each(['undetermined', 'denied'] as const)(
    'FR-027 permission %s: the explanation comes first; the OS prompt opens only on "Allow"',
    async (status) => {
      jest
        .mocked(Location.getForegroundPermissionsAsync)
        .mockResolvedValue(permission(status) as never);
      await openAlerts();
      const callout = await screen.findByTestId('readiness-permission-needed');
      expect(within(callout).getByText(ar.permissionNeeded)).toBeTruthy();
      expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

      await fireEvent.press(within(callout).getByRole('button', { name: ar.allow }));

      await waitFor(() => expect(screen.queryByTestId('readiness-permission-needed')).toBeNull());
      expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    },
  );

  it('FR-027 permission blocked: explanation and "Open settings" (no OS prompt)', async () => {
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('denied', false) as never);
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await openAlerts();
    const callout = await screen.findByTestId('readiness-permission-blocked');
    expect(within(callout).getByText(ar.permissionBlocked)).toBeTruthy();

    await fireEvent.press(
      within(callout).getByRole('button', { name: resources.ar.mobile.permissions.openSettings }),
    );

    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-027 the callouts never block the empty or error states', async () => {
    await signInAs('Citizen', { location_consent: false });
    mock.server.alerts = async () => alertsPage([]);
    await openAlerts();
    expect(await screen.findByTestId('readiness-consent-off')).toBeTruthy();
    expect(screen.getByText(ar.emptyTitle)).toBeTruthy();
  });
});
