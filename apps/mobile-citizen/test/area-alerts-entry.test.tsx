// S10 P1: the ways into area alerts (FR-005, FR-012, NFR-022; designs 01, 04, 08): the home card and
// its unread badge (owner Q2), the Alerts tab (owner Q10) and an area alert notification opening its
// alert (owner Q4), on the in-memory stack of ./chat-router.
import { resources } from '@istigaba/i18n';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import type { ReactNode } from 'react';
import TabsLayout from '../app/(tabs)/_layout';
import { useLanguageStore } from '../src/stores/language.store';
import {
  alertId,
  alertNotification,
  deferred,
  FIRE,
  GAS,
  mockAlertsApi,
  notificationsPage,
  settleInAct,
  type AlertsMock,
} from './area-alerts-fixtures';
import { AlertsFlowScreens } from './area-alerts-harness';
import { currentRoute, router, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockTabScreens: { name: string; title: string | undefined }[] = [];
jest.mock('expo-router', () => {
  const routerMock = require('./chat-router').routerMock;
  // Records the tabs the layout declares, with their titles (Tabs.Screen draws nothing).
  function Tabs({ children }: { children: ReactNode }) {
    return children;
  }
  Tabs.Screen = function TabScreen({
    name,
    options,
  }: {
    name: string;
    options?: { title?: string };
  }) {
    mockTabScreens.push({ name, title: options?.title });
    return null;
  };
  return { ...routerMock, Tabs };
});

const ar = resources.ar.mobile;
const en = resources.en.mobile;
const HIDDEN = { includeHiddenElements: true };

let mock: AlertsMock;

/** Home alone on the stack. */
async function openHome() {
  startAt('/notifications');
  router.dismissTo('/');
  const view = await renderApp(<AlertsFlowScreens withHome />);
  const welcome =
    useLanguageStore.getState().language === 'en'
      ? en.reports.home.welcome
      : ar.reports.home.welcome;
  await screen.findByText(welcome);
  return view;
}

const alertsCard = () => screen.getByTestId('area-alerts-card');
const badge = () => screen.queryByTestId('area-alerts-badge', HIDDEN);

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen', { location_consent: true });
  mock = mockAlertsApi();
  mockTabScreens.length = 0;
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'granted',
    granted: true,
    canAskAgain: true,
    expires: 'never',
  } as never);
});

describe('FR-005 home "My area alerts" card', () => {
  afterEach(settleInAct);

  it('FR-005 the card shows the design 01 copy and opens the Alerts tab', async () => {
    await openHome();
    const card = screen.getByRole('button', { name: ar.areaAlerts.homeTitle });

    expect(within(card).getByText(ar.areaAlerts.homeTitle)).toBeTruthy();
    expect(within(card).getByText(ar.areaAlerts.homeBody)).toBeTruthy();
    expect(card.props.accessibilityHint).toBe(ar.areaAlerts.homeBody);

    await fireEvent.press(card);

    expect(currentRoute()?.pathname).toBe('/alerts');
    expect(await screen.findByTestId('area-alerts-list')).toBeTruthy();
  });

  it('FR-005 Q2 one unread area alert: badge "1" on the card, count in its accessible name', async () => {
    mock.server.unread = async () => notificationsPage([alertNotification(1, GAS.id)], 1, 1);
    await openHome();

    await waitFor(() => expect(badge()).not.toBeNull());
    expect(within(alertsCard()).getByText('1', HIDDEN)).toBeTruthy();
    expect(alertsCard().props.accessibilityLabel).toBe(ar.areaAlerts.homeUnread_one);
    // The badge is on the area alerts card only, hidden from screen readers.
    expect(
      within(screen.getByRole('button', { name: ar.reports.home.securityTitle })).queryByTestId(
        'area-alerts-badge',
        HIDDEN,
      ),
    ).toBeNull();
    expect(badge()?.props.accessibilityElementsHidden).toBe(true);
    expect(mock.badgeQueries()).toEqual([
      { type: 'geographic_alert', is_read: false, per_page: 1 },
    ]);
  });

  it('FR-005 Q2 more than 9 unread: the badge reads "9+" and the name says 12 (Arabic many form)', async () => {
    mock.server.unread = async () => notificationsPage([], 12, 1);
    await openHome();

    await waitFor(() => expect(badge()).not.toBeNull());
    expect(within(alertsCard()).getByText(ar.areaAlerts.badgeMax, HIDDEN)).toBeTruthy();
    expect(alertsCard().props.accessibilityLabel).toBe(
      ar.areaAlerts.homeUnread_many.replace('{{count}}', '12'),
    );
  });

  it('FR-005 NFR-022 English name with the count', async () => {
    useLanguageStore.getState().setLanguage('en');
    mock.server.unread = async () => notificationsPage([], 3, 1);
    await openHome();
    await waitFor(() =>
      expect(alertsCard().props.accessibilityLabel).toBe('My area alerts, 3 unread'),
    );
    expect(within(alertsCard()).getByText('3', HIDDEN)).toBeTruthy();
  });

  it('FR-005 Q2 zero unread: no badge, the name is the title', async () => {
    await openHome();
    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(1));
    await settleInAct();
    expect(badge()).toBeNull();
    expect(alertsCard().props.accessibilityLabel).toBe(ar.areaAlerts.homeTitle);
  });

  it('FR-005 Q2 a failed count shows no badge (never a guess)', async () => {
    mock.server.unread = async () => {
      throw apiError(500, 'internal_error');
    };
    await openHome();
    await waitFor(() => expect(mock.badgeQueries().length).toBeGreaterThanOrEqual(1));
    await settleInAct();
    expect(badge()).toBeNull();
    expect(alertsCard().props.accessibilityLabel).toBe(ar.areaAlerts.homeTitle);
  });

  it('FR-005 Q2 no badge while the count is loading', async () => {
    const pending = deferred<unknown>();
    mock.server.unread = () => pending.promise;
    await openHome();
    expect(badge()).toBeNull();
    expect(alertsCard().props.accessibilityLabel).toBe(ar.areaAlerts.homeTitle);
  });
});

describe('FR-012 Alerts tab (owner Q10)', () => {
  afterEach(settleInAct);

  it('FR-012 NFR-022 four tabs: Home, My reports, Alerts, My account (Arabic labels)', async () => {
    await renderApp(<TabsLayout />);
    expect(mockTabScreens).toEqual([
      { name: 'index', title: ar.tabs.home },
      { name: 'reports', title: ar.tabs.reports },
      { name: 'alerts', title: ar.tabs.alerts },
      { name: 'profile', title: ar.tabs.profile },
    ]);
  });

  it('FR-012 NFR-022 the same order with English labels', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<TabsLayout />);
    expect(mockTabScreens.map((tab) => tab.title)).toEqual([
      en.tabs.home,
      en.tabs.reports,
      'Alerts',
      en.tabs.profile,
    ]);
  });
});

describe('FR-012 Q4 area alert notification → alert', () => {
  afterEach(settleInAct);

  it('FR-012 FR-011 tapping an area alert notification opens that alert (deep link lookup)', async () => {
    const note = alertNotification(5, FIRE.id, { title: 'تنبيه منطقة: حريق' });
    mock.server.notifications = async () => notificationsPage([note], 1, 20);
    startAt('/notifications');
    await renderApp(<AlertsFlowScreens />);

    await fireEvent.press(await screen.findByTestId(`notification-${note.id}`));

    expect(currentRoute()).toMatchObject({
      pathname: '/alerts/[alertId]',
      params: { alertId: FIRE.id },
    });
    expect(await screen.findByText(FIRE.title)).toBeTruthy();
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 100 }]);
    // The notification centre marked it read when it was tapped.
    expect(mock.markCalls()).toContain(note.id);
  });

  it('FR-012 an area alert notification whose alert is no longer listed opens "no longer available"', async () => {
    const note = alertNotification(6, alertId(404));
    mock.server.notifications = async () => notificationsPage([note], 1, 20);
    startAt('/notifications');
    await renderApp(<AlertsFlowScreens />);

    await fireEvent.press(await screen.findByTestId(`notification-${note.id}`));

    expect(await screen.findByText(ar.areaAlerts.notFound)).toBeTruthy();
  });

  it('FR-011 other notification types still open their report', async () => {
    const status = alertNotification(7, null, {
      type: 'status_update',
      report_id: '0b9f2c4a-0000-4000-8000-000000000007',
      title: 'تحديث',
    });
    mock.server.notifications = async () => notificationsPage([status], 1, 20);
    startAt('/notifications');
    await renderApp(<AlertsFlowScreens />);

    await fireEvent.press(await screen.findByTestId(`notification-${status.id}`));

    expect(currentRoute()).toMatchObject({
      pathname: '/reports/[id]',
      params: { id: status.report_id },
    });
    expect(mock.alertQueries()).toEqual([]);
  });
});
