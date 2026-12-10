// S10 P1: area alert detail (FR-012, NFR-022; owner Q3, Q5, Q7, Q8; no design, needs review): content
// from the list cache or one page-1 lookup, radius text, the D-16 note, not found / invalid id /
// error states, back navigation in RTL, and the silent mark read of its notification.
import { resources } from '@istigaba/i18n';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { useLanguageStore } from '../src/stores/language.store';
import {
  alertId,
  alertNotification,
  alertsPage,
  areaAlert,
  FIRE,
  FLOOD,
  GAS,
  mockAlertsApi,
  settleInAct,
  notificationsPage,
  type AlertsMock,
} from './area-alerts-fixtures';
import { AlertsFlowScreens } from './area-alerts-harness';
import { currentRoute, router, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const ar = resources.ar.mobile.areaAlerts;
const en = resources.en.mobile.areaAlerts;
const SLOW = { timeout: 5000 };
const LRI = '⁦';
const PDI = '⁩';

let mock: AlertsMock;

async function openFromList(id: string) {
  startAt('/alerts');
  const view = await renderApp(<AlertsFlowScreens />);
  await screen.findByText(GAS.title);
  await fireEvent.press(screen.getByTestId(`area-alert-${id}`));
  await screen.findByTestId('area-alert-detail');
  return view;
}

async function openDeepLink(id: string) {
  startAt('/alerts/[alertId]', { alertId: id });
  return renderApp(<AlertsFlowScreens />);
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen', { location_consent: true });
  mock = mockAlertsApi();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'granted',
    granted: true,
    canAskAgain: true,
    expires: 'never',
  } as never);
});

describe('FR-012 area alert detail', () => {
  afterEach(settleInAct);

  it('FR-012 opened from the list: full title, description, day + time, radius and the D-16 note, no new alert request', async () => {
    await openFromList(GAS.id);
    const detail = screen.getByTestId('area-alert-detail');

    expect(screen.getByRole('header', { name: ar.detailTitle })).toBeTruthy();
    expect(within(detail).getByText(ar.kind)).toBeTruthy();
    expect(within(detail).getByText(GAS.title)).toBeTruthy();
    expect(within(detail).getByText(GAS.hazard_description)).toBeTruthy();
    expect(within(detail).getByText(GAS.hazard_description).props.numberOfLines).toBeUndefined();
    expect(
      within(detail).getByText(new RegExp(`^${ar.sentAt.replace('{{time}}', '')}.+20:10$`)),
    ).toBeTruthy();
    expect(within(detail).getByTestId('area-alert-radius').props.children).toBe(
      ar.radius.replace('{{radius}}', ar.radiusKm.replace('{{value}}', `${LRI}2.5${PDI}`)),
    );
    expect(within(detail).getByText(ar.whyNote)).toBeTruthy();
    // Only the list's own request: the detail read the cache.
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 20 }]);
  });

  it('FR-012 Q7 Q8 no coordinates, map or distance are shown', async () => {
    await openFromList(GAS.id);
    const detail = screen.getByTestId('area-alert-detail');
    for (const text of ['33.5138', '36.2765', 'km away', 'كم منك']) {
      expect(within(detail).queryByText(new RegExp(text))).toBeNull();
    }
    expect(screen.queryByTestId(/map/i)).toBeNull();
  });

  it('NFR-022 English: radius in metres and kilometres, English labels', async () => {
    useLanguageStore.getState().setLanguage('en');
    await openFromList(FIRE.id);
    expect(screen.getByRole('header', { name: en.detailTitle })).toBeTruthy();
    expect(screen.getByTestId('area-alert-radius').props.children).toBe(
      'Affected area: within 500 m',
    );
    expect(screen.getByText(en.whyNote)).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', { name: resources.en.mobile.reports.form.back }),
    );
    await fireEvent.press(await screen.findByTestId(`area-alert-${FLOOD.id}`));
    expect(await screen.findByText('Affected area: within 50 km')).toBeTruthy();
  });

  it('FR-012 a radius of 0 hides the radius line (Prism generates 0, S10-G7)', async () => {
    const zero = areaAlert(40, { title: 'Zero radius', radius_m: 0 });
    mock.server.alerts = async () => alertsPage([GAS, zero]);
    await openFromList(zero.id);
    expect(screen.queryByTestId('area-alert-radius')).toBeNull();
    expect(screen.getByText(zero.title)).toBeTruthy();
  });

  it('FR-012 Q5 a deep link not in the cache fetches page 1 once (per_page 100) and shows the alert', async () => {
    await openDeepLink(FLOOD.id);
    expect(await screen.findByText(FLOOD.title)).toBeTruthy();
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 100 }]);
  });

  it('FR-012 Q5 an alert that is not on that page is "no longer available", with a way back', async () => {
    await openDeepLink(alertId(999));
    expect(await screen.findByText(ar.notFound)).toBeTruthy();
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 100 }]);

    await fireEvent.press(screen.getByRole('button', { name: ar.backToList }));
    // startAt puts home below, so Back returns there (the app's stack under a deep link).
    expect(currentRoute()?.pathname).toBe('/');
  });

  it('FR-012 an invalid id shows "no longer available" without any request', async () => {
    await openDeepLink('not-a-uuid');
    expect(await screen.findByText(ar.notFound)).toBeTruthy();
    expect(mock.alertQueries()).toEqual([]);
    expect(mock.scanQueries()).toEqual([]);
  });

  it('FR-012 a failed lookup shows the error and a retry that loads the alert', async () => {
    let fail = true;
    mock.server.alerts = async () => {
      if (fail) throw apiError(0, 'network_error');
      return alertsPage([GAS]);
    };
    await openDeepLink(GAS.id);
    expect(await screen.findByText(ar.loadError, {}, SLOW)).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();

    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText(GAS.title)).toBeTruthy();
  });

  it('NFR-022 the back arrow points right in Arabic and returns to the list', async () => {
    await openFromList(GAS.id);
    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    expect(currentRoute()?.pathname).toBe('/alerts');
    expect(await screen.findByTestId('area-alerts-list')).toBeTruthy();
  });
});

describe('FR-012 Q3 mark the alert notification read', () => {
  afterEach(settleInAct);

  it('FR-012 opening a detail marks its unread notification read once', async () => {
    const rows = [alertNotification(1, FIRE.id), alertNotification(2, GAS.id)];
    mock.server.unread = async (q) =>
      q.per_page === 100 ? notificationsPage(rows) : notificationsPage([], 2, 1);
    await openFromList(GAS.id);

    await waitFor(() => expect(mock.markCalls()).toEqual([alertNotification(2, GAS.id).id]));
    expect(mock.scanQueries()).toHaveLength(1);
  });

  it('FR-012 leaving and coming back to the same detail does not mark again', async () => {
    mock.server.unread = async () => notificationsPage([alertNotification(2, GAS.id)]);
    await openFromList(GAS.id);
    await waitFor(() => expect(mock.markCalls()).toHaveLength(1));

    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    await screen.findByTestId('area-alerts-list');
    expect(mock.markCalls()).toHaveLength(1);
  });

  it('FR-012 opening the list marks nothing', async () => {
    startAt('/alerts');
    await renderApp(<AlertsFlowScreens />);
    await screen.findByText(GAS.title);
    expect(mock.scanQueries()).toEqual([]);
    expect(mock.markCalls()).toEqual([]);
  });

  it('FR-012 a failed mark read shows nothing and the detail stays', async () => {
    mock.server.unread = async (q) => {
      if (q.per_page === 100) throw apiError(0, 'network_error');
      return notificationsPage([], 0, 1);
    };
    await openFromList(GAS.id);
    await waitFor(() => expect(mock.scanQueries()).toHaveLength(1));

    expect(screen.getByText(GAS.title)).toBeTruthy();
    expect(screen.queryByText(resources.ar.errors.network_error)).toBeNull();
    expect(screen.queryByText(ar.loadError)).toBeNull();
  });

  it('FR-012 a not-found alert never scans or marks notifications', async () => {
    await openDeepLink(alertId(999));
    await screen.findByText(ar.notFound);
    expect(mock.scanQueries()).toEqual([]);
    expect(mock.markCalls()).toEqual([]);
    expect(router.canGoBack()).toBe(true);
  });
});
