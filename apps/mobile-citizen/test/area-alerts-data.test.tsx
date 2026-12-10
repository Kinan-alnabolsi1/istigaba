// S10 P0: the area alerts hooks (FR-012, FR-005, FR-027, D-15; owner Q2, Q3, Q5, Q6). Each hook runs
// in a fresh QueryClient (no retries, so failures settle at once) against the spied shared client.
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { areaAlertsKeys } from '../src/features/area-alerts/hooks/areaAlertsKeys';
import { useAreaAlert } from '../src/features/area-alerts/hooks/useAreaAlert';
import {
  UnexpectedAlertsBody,
  useAreaAlerts,
} from '../src/features/area-alerts/hooks/useAreaAlerts';
import { useAreaAlertsBadge } from '../src/features/area-alerts/hooks/useAreaAlertsBadge';
import {
  readinessOf,
  useLocationReadiness,
} from '../src/features/area-alerts/hooks/useLocationReadiness';
import { useMarkAlertNotificationRead } from '../src/features/area-alerts/hooks/useMarkAlertNotificationRead';
import {
  alertId,
  alertNotification,
  alertsPage,
  areaAlert,
  deferred,
  FIRE,
  FLOOD,
  GAS,
  mockAlertsApi,
  settleInAct,
  notificationsPage,
  type AlertsMock,
} from './area-alerts-fixtures';
import { apiError, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

let client: QueryClient;
let mock: AlertsMock;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const permission = (status: 'granted' | 'undetermined' | 'denied', canAskAgain = true) => ({
  status,
  granted: status === 'granted',
  canAskAgain,
  expires: 'never' as const,
});

beforeEach(async () => {
  await resetAll();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  mock = mockAlertsApi();
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockReset()
    .mockResolvedValue(permission('undetermined') as never);
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockReset()
    .mockResolvedValue(permission('granted') as never);
});

afterEach(() => client.clear());

describe('FR-012 useAreaAlerts', () => {
  afterEach(settleInAct);

  it('FR-012 loads page 1 (per_page 20) and returns the rows newest first as sent', async () => {
    const { result } = await renderHook(() => useAreaAlerts(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.alerts).toEqual([GAS, FIRE, FLOOD]);
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 20 }]);
    expect(result.current.hasNextPage).toBe(false);
  });

  it('FR-012 page 2 is requested only while page * per_page < total', async () => {
    const first = Array.from({ length: 20 }, (_, i) => areaAlert(100 + i));
    mock.server.alerts = async (q) =>
      q.page === 1 ? alertsPage(first, 1, 21) : alertsPage([areaAlert(200)], 2, 21);
    const { result } = await renderHook(() => useAreaAlerts(), { wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(async () => {
      await result.current.fetchNextPage();
    });

    expect(mock.alertQueries()).toEqual([
      { page: 1, per_page: 20 },
      { page: 2, per_page: 20 },
    ]);
    // TanStack notifies observers in a later tick than the fetchNextPage promise.
    await waitFor(() => expect(result.current.alerts).toHaveLength(21));
    expect(result.current.hasNextPage).toBe(false);
  });

  it('FR-012 Prism-style meta zeros: rows shown, no next page (S10-G7)', async () => {
    mock.server.alerts = async () => alertsPage([GAS], 0, 0, 0);
    const { result } = await renderHook(() => useAreaAlerts(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.alerts).toEqual([GAS]);
    expect(result.current.hasNextPage).toBe(false);
  });

  it('FR-012 an alert that arrives between pages shifts page 2, and no row is duplicated', async () => {
    const page1 = [GAS, ...Array.from({ length: 19 }, (_, i) => areaAlert(100 + i))];
    const last = page1[19] as ReturnType<typeof areaAlert>;
    mock.server.alerts = async (q) =>
      q.page === 1 ? alertsPage(page1, 1, 22) : alertsPage([last, FLOOD], 2, 22);
    const { result } = await renderHook(() => useAreaAlerts(), { wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.alerts).toHaveLength(21));
    const ids = result.current.alerts.map((a) => a.id);
    expect(new Set(ids).size).toBe(21);
    expect(ids[20]).toBe(FLOOD.id);
  });

  it('FR-012 a 200 without the page shape is an error, not an empty list', async () => {
    mock.server.alerts = async () => ({ items: [] });
    const { result } = await renderHook(() => useAreaAlerts(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(UnexpectedAlertsBody);
    expect(result.current.alerts).toEqual([]);
  });

  it('FR-012 an empty first page is a success with no rows (empty state)', async () => {
    mock.server.alerts = async () => alertsPage([]);
    const { result } = await renderHook(() => useAreaAlerts(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.alerts).toEqual([]);
  });
});

describe('FR-012 useAreaAlert (owner Q5)', () => {
  afterEach(settleInAct);

  it('FR-012 an alert already in the list cache is found with zero requests', async () => {
    client.setQueryData(areaAlertsKeys.list, { pages: [alertsPage([GAS, FIRE])], pageParams: [1] });
    const { result } = await renderHook(() => useAreaAlert(FIRE.id), { wrapper });

    expect(result.current.status).toBe('found');
    expect(result.current.alert).toEqual(FIRE);
    expect(mock.request).not.toHaveBeenCalled();
  });

  it('FR-012 a cache miss (deep link) fetches page 1 once with per_page 100 and finds it', async () => {
    const page = deferred<unknown>();
    mock.server.alerts = () => page.promise;
    const { result } = await renderHook(() => useAreaAlert(FLOOD.id), { wrapper });
    expect(result.current.status).toBe('loading');

    await act(async () => page.resolve(alertsPage([GAS, FIRE, FLOOD])));
    await waitFor(() => expect(result.current.status).toBe('found'));
    expect(result.current.alert).toEqual(FLOOD);
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 100 }]);
  });

  it('FR-012 an alert missing from that page is not_found after exactly one request', async () => {
    const { result } = await renderHook(() => useAreaAlert(alertId(999)), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('not_found'));
    expect(mock.alertQueries()).toEqual([{ page: 1, per_page: 100 }]);
  });

  it.each([undefined, 'not-a-uuid', '../reports'])(
    'FR-012 an invalid id (%s) is not_found without any request',
    async (id) => {
      const { result } = await renderHook(() => useAreaAlert(id), { wrapper });
      expect(result.current.status).toBe('not_found');
      expect(mock.request).not.toHaveBeenCalled();
    },
  );

  it('FR-012 a network failure is an error with a retry that finds the alert', async () => {
    let fail = true;
    mock.server.alerts = async () => {
      if (fail) throw apiError(0, 'network_error');
      return alertsPage([GAS]);
    };
    const { result } = await renderHook(() => useAreaAlert(GAS.id), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));

    fail = false;
    await act(async () => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('found'));
    expect(mock.alertQueries()).toHaveLength(2);
  });

  it('FR-012 the lookup never changes the list cache (its pages and paging stay as they were)', async () => {
    const list = { pages: [alertsPage([GAS], 1, 1)], pageParams: [1] };
    client.setQueryData(areaAlertsKeys.list, list);
    const { result } = await renderHook(() => useAreaAlert(FLOOD.id), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('found'));
    expect(client.getQueryData(areaAlertsKeys.list)).toEqual(list);
  });
});

describe('FR-005 useAreaAlertsBadge (owner Q2)', () => {
  afterEach(settleInAct);

  it('FR-005 reads meta.total of the unread geographic_alert page with one exact request', async () => {
    const response = deferred<unknown>();
    mock.server.unread = () => response.promise;
    const { result } = await renderHook(() => useAreaAlertsBadge(), { wrapper });

    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(1));
    expect(result.current).toBeUndefined();
    await act(async () => {
      response.resolve(notificationsPage([alertNotification(1, GAS.id)], 3, 1));
    });
    await waitFor(() => expect(result.current).toBe(3));
    expect(mock.badgeQueries()).toEqual([
      { type: 'geographic_alert', is_read: false, per_page: 1 },
    ]);
  });

  it('FR-005 no number after a failure (never a guess)', async () => {
    mock.server.unread = async () => {
      throw apiError(500, 'internal_error');
    };
    const { result } = await renderHook(() => useAreaAlertsBadge(), { wrapper });
    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(1));
    await waitFor(() => expect(client.getQueryState(areaAlertsKeys.badge)?.status).toBe('error'));
    expect(result.current).toBeUndefined();
  });

  it.each([
    ['missing meta', { data: [] }],
    ['a fraction', { data: [], meta: { page: 1, per_page: 1, total: 1.5 } }],
    ['a negative total', { data: [], meta: { page: 1, per_page: 1, total: -1 } }],
  ])('FR-005 no number for %s', async (_name, body) => {
    mock.server.unread = async () => body;
    const { result } = await renderHook(() => useAreaAlertsBadge(), { wrapper });
    await waitFor(() => expect(client.getQueryState(areaAlertsKeys.badge)?.status).toBe('success'));
    expect(result.current).toBeUndefined();
  });

  it('FR-005 FR-011 invalidating notifications (any mark read / mark all) refetches the badge', async () => {
    let total = 2;
    mock.server.unread = async () => notificationsPage([], total, 1);
    const { result } = await renderHook(() => useAreaAlertsBadge(), { wrapper });
    await waitFor(() => expect(result.current).toBe(2));

    total = 1;
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['notifications'] });
    });

    await waitFor(() => expect(result.current).toBe(1));
    expect(mock.badgeQueries()).toHaveLength(2);
  });
});

describe('FR-012 useMarkAlertNotificationRead (owner Q3)', () => {
  afterEach(settleInAct);

  it('FR-012 the matching unread notification is marked read once and the badge refetches', async () => {
    const rows = [alertNotification(1, FIRE.id), alertNotification(2, GAS.id)];
    mock.server.unread = async (q) =>
      q.per_page === 100 ? notificationsPage(rows) : notificationsPage([], 1, 1);
    const { result } = await renderHook(
      () => ({ mark: useMarkAlertNotificationRead(), badge: useAreaAlertsBadge() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.badge).toBe(1));

    let marked: boolean | undefined;
    await act(async () => {
      marked = await result.current.mark(GAS.id);
    });

    expect(marked).toBe(true);

    expect(mock.scanQueries()).toEqual([
      { type: 'geographic_alert', is_read: false, per_page: 100 },
    ]);
    expect(mock.markCalls()).toEqual([alertNotification(2, GAS.id).id]);
    await waitFor(() => expect(mock.badgeQueries()).toHaveLength(2));
  });

  it('FR-012 no matching notification → no POST, no refetch', async () => {
    mock.server.unread = async (q) =>
      q.per_page === 100
        ? notificationsPage([
            alertNotification(1, FIRE.id),
            alertNotification(2, GAS.id, { is_read: true }),
            alertNotification(3, GAS.id, { type: 'status_update' }),
          ])
        : notificationsPage([], 0, 1);
    const { result } = await renderHook(() => useMarkAlertNotificationRead(), { wrapper });

    let marked: boolean | undefined;
    await act(async () => {
      marked = await result.current(GAS.id);
    });

    expect(marked).toBe(false);
    expect(mock.markCalls()).toEqual([]);
    expect(mock.badgeQueries()).toEqual([]);
  });

  it('FR-012 a failed scan resolves false (nothing thrown to the screen, no retry)', async () => {
    mock.server.unread = async () => {
      throw apiError(0, 'network_error');
    };
    const { result } = await renderHook(() => useMarkAlertNotificationRead(), { wrapper });

    let marked: boolean | undefined;
    await act(async () => {
      marked = await result.current(GAS.id);
    });

    expect(marked).toBe(false);
    expect(mock.scanQueries()).toHaveLength(1);
    expect(mock.markCalls()).toEqual([]);
  });

  it('FR-012 a failed POST also resolves false and refetches nothing', async () => {
    mock.server.unread = async () => notificationsPage([alertNotification(2, GAS.id)]);
    mock.server.markRead = async () => {
      throw apiError(404, 'not_found');
    };
    const { result } = await renderHook(() => useMarkAlertNotificationRead(), { wrapper });

    let marked: boolean | undefined;
    await act(async () => {
      marked = await result.current(GAS.id);
    });

    expect(marked).toBe(false);
    expect(mock.markCalls()).toEqual([alertNotification(2, GAS.id).id]);
    expect(mock.badgeQueries()).toEqual([]);
  });
});

describe('FR-027 D-15 useLocationReadiness (owner Q6)', () => {
  afterEach(settleInAct);

  it('FR-027 the state table: consent first, then the OS permission', () => {
    expect(readinessOf(undefined, 'granted')).toBe('unknown');
    expect(readinessOf(false, 'granted')).toBe('consent_off');
    expect(readinessOf(false, null)).toBe('consent_off');
    expect(readinessOf(true, null)).toBe('unknown');
    expect(readinessOf(true, 'undetermined')).toBe('permission_needed');
    expect(readinessOf(true, 'denied')).toBe('permission_needed');
    expect(readinessOf(true, 'blocked')).toBe('permission_blocked');
    expect(readinessOf(true, 'granted')).toBe('ready');
  });

  it('FR-027 D-15 consent off → consent_off; "Turn on" sends PUT /me/location-consent true', async () => {
    await signInAs('Citizen', { location_consent: false });
    const sent: boolean[] = [];
    mock.server.consent = async (value) => void sent.push(value);
    const { result } = await renderHook(() => useLocationReadiness(), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('consent_off'));

    await act(async () => result.current.enableConsent());

    await waitFor(() => expect(sent).toEqual([true]));
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-027 a failed consent change is surfaced as a message', async () => {
    await signInAs('Citizen', { location_consent: false });
    mock.server.consent = async () => {
      throw apiError(0, 'network_error');
    };
    const { result } = await renderHook(() => useLocationReadiness(), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('consent_off'));

    await act(async () => result.current.enableConsent());

    await waitFor(() => expect(result.current.consentError).not.toBeNull());
  });

  it('FR-027 consent on, permission undetermined → permission_needed; asked only on requestPermission', async () => {
    await signInAs('Citizen', { location_consent: true });
    const { result } = await renderHook(() => useLocationReadiness(), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('permission_needed'));
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.requestPermission();
    });

    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('ready');
  });

  it('FR-027 D-32 only the foreground permission API is ever used', () => {
    // The expo-location mock has no background API: calling one would throw in these tests.
    expect('requestBackgroundPermissionsAsync' in Location).toBe(false);
  });

  it('FR-027 a denied permission that cannot be asked again → permission_blocked; Open settings', async () => {
    await signInAs('Citizen', { location_consent: true });
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('denied', false) as never);
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    const { result } = await renderHook(() => useLocationReadiness(), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('permission_blocked'));

    await act(async () => result.current.openSettings());

    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-027 the permission is read again when the app returns to the foreground', async () => {
    await signInAs('Citizen', { location_consent: true });
    const { result } = await renderHook(() => useLocationReadiness(), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('permission_needed'));

    // The citizen allowed it in the device settings, then came back.
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('granted') as never);
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(result.current.state).toBe('ready'));
    // Back to the default focus state; that also notifies the hook, so settle its re-check here.
    await act(async () => focusManager.setFocused(undefined));
    // Focus also refetches GET /me (TanStack refetch on focus); let it finish inside the test.
    await waitFor(() => expect(client.isFetching()).toBe(0));
  });

  it('FR-027 a permission read that fails shows no callout (unknown), never a wrong one', async () => {
    await signInAs('Citizen', { location_consent: true });
    jest.mocked(Location.getForegroundPermissionsAsync).mockRejectedValue(new Error('native'));
    const { result } = await renderHook(() => useLocationReadiness(), { wrapper });
    await waitFor(() => expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled());
    expect(result.current.state).toBe('unknown');
  });
});
