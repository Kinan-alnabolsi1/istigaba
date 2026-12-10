// S10 P0: the area alerts API module, query keys and row guard (FR-012; openapi.yaml listMyAreaAlerts,
// listMyNotifications, markNotificationRead). The shared client is spied: these tests prove the exact
// method, path and query the app sends, and nothing else.
import { areaAlertsApi } from '../src/features/area-alerts/api/areaAlerts.api';
import { areaAlertsKeys } from '../src/features/area-alerts/hooks/areaAlertsKeys';
import { AREA_ALERTS_PAGE_SIZE } from '../src/features/area-alerts/hooks/useAreaAlerts';
import { LOOKUP_PAGE_SIZE } from '../src/features/area-alerts/hooks/useAreaAlert';
import { parseAreaAlert } from '../src/features/area-alerts/schemas/areaAlert.schema';
import { api } from '../src/lib/api';
import { alertsPage, areaAlert, GAS } from './area-alerts-fixtures';

let request: jest.SpyInstance;

beforeEach(() => {
  jest.restoreAllMocks();
  request = jest.spyOn(api, 'request').mockResolvedValue(alertsPage([GAS]) as never);
});

describe('FR-012 areaAlertsApi', () => {
  it('FR-012 list sends GET /me/area-alerts with page and per_page only', async () => {
    const page = await areaAlertsApi.list({ page: 2, per_page: 20 });

    expect(page).toEqual(alertsPage([GAS]));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('get', '/me/area-alerts', {
      query: { page: 2, per_page: 20 },
    });
  });

  it('FR-012 list drops any key the contract does not define, even if a caller passes one', async () => {
    const query = { page: 1, per_page: 20, type: 'gas', after_id: 5 } as never;
    await areaAlertsApi.list(query);

    expect(request).toHaveBeenCalledWith('get', '/me/area-alerts', {
      query: { page: 1, per_page: 20 },
    });
  });

  it('FR-012 list leaves out a missing page or per_page instead of sending undefined', async () => {
    await areaAlertsApi.list({});
    expect(request).toHaveBeenCalledWith('get', '/me/area-alerts', { query: {} });
  });

  it('FR-005 Q2 the badge request asks for unread geographic_alert notifications, one row', async () => {
    await areaAlertsApi.unreadAlertNotifications(1);
    expect(request).toHaveBeenCalledWith('get', '/me/notifications', {
      query: { type: 'geographic_alert', is_read: false, per_page: 1 },
    });
  });

  it('FR-012 Q3 markNotificationRead posts to the notification id', async () => {
    request.mockResolvedValue(undefined as never);
    await expect(areaAlertsApi.markNotificationRead('n-1')).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledWith('post', '/me/notifications/{notificationId}/read', {
      path: { notificationId: 'n-1' },
    });
  });

  it('FR-012 Q12 Q5 page sizes: 20 for the list, 100 for the detail lookup (contract max 100)', () => {
    expect(AREA_ALERTS_PAGE_SIZE).toBe(20);
    expect(LOOKUP_PAGE_SIZE).toBe(100);
  });
});

describe('FR-012 query keys', () => {
  it('FR-012 list and lookup sit under area-alerts; the badge sits under notifications', () => {
    expect(areaAlertsKeys.list.slice(0, 1)).toEqual(areaAlertsKeys.all);
    expect(areaAlertsKeys.lookup.slice(0, 1)).toEqual(areaAlertsKeys.all);
    expect(areaAlertsKeys.list).not.toEqual(areaAlertsKeys.lookup);
    // Every notification mark invalidates ['notifications'], so the badge refreshes with it.
    expect(areaAlertsKeys.badge[0]).toBe('notifications');
  });
});

describe('FR-012 AreaAlert row guard', () => {
  it('FR-012 a contract row passes unchanged', () => {
    expect(parseAreaAlert(GAS)).toEqual(GAS);
  });

  it.each([
    ['id not a uuid', { id: 'alert-1' }],
    ['empty title', { title: '' }],
    ['title of spaces', { title: '   ' }],
    ['empty description', { hazard_description: '' }],
    ['latitude out of range', { center: { latitude: 91, longitude: 36 } }],
    ['longitude out of range', { center: { latitude: 33, longitude: -181 } }],
    ['non-integer radius', { radius_m: 1.5 }],
    ['radius as a string', { radius_m: '2500' }],
    ['bad date', { created_at: 'yesterday' }],
    ['missing title', { title: undefined }],
  ])('FR-012 a row with %s is dropped', (_name, change) => {
    expect(parseAreaAlert({ ...areaAlert(9), ...change })).toBeNull();
  });

  it('FR-012 radius 0 or negative is still a valid row (its line is hidden)', () => {
    expect(parseAreaAlert(areaAlert(9, { radius_m: 0 }))).not.toBeNull();
    expect(parseAreaAlert(areaAlert(9, { radius_m: -5 }))).not.toBeNull();
  });

  it('NFR-012 fields the contract does not list are stripped from the row', () => {
    const parsed = parseAreaAlert({
      ...GAS,
      created_by: { full_name: 'Dispatcher' },
      phone: '+963',
    });
    expect(parsed).toEqual(GAS);
    expect(parsed).not.toHaveProperty('created_by');
    expect(parsed).not.toHaveProperty('phone');
  });

  it('FR-012 non-objects are dropped', () => {
    for (const value of [null, undefined, 'x', 5, []]) expect(parseAreaAlert(value)).toBeNull();
  });
});
