// S10 shared test data and API mock (FR-012). Contract-shaped `AreaAlert` rows (Arabic, English and
// mixed text; radii 500 / 2500 / 50000; today, yesterday and older, dated from the device clock),
// rows that break the contract, pages and `geographic_alert` notifications with `alert_id`.
// Tests use these, never Prism's generated placeholders (S10-G7).
import type { Schema } from '@istigaba/api-types';
import { act } from '@testing-library/react-native';
import { api } from '../src/lib/api';

export type AreaAlert = Schema<'AreaAlert'>;
type Notification = Schema<'Notification'>;

/** A local time `daysAgo` days before today, as an ISO string. */
export function localAt(daysAgo: number, hours: number, minutes: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

export const alertId = (n: number) => `9a8b7c6d-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function areaAlert(n: number, extra: Partial<AreaAlert> = {}): AreaAlert {
  return {
    id: alertId(n),
    title: `تنبيه ${n}`,
    hazard_description: `وصف الخطر ${n}`,
    center: { latitude: 33.5138, longitude: 36.2765 },
    radius_m: 2500,
    created_at: localAt(0, 9, n % 60),
    ...extra,
  };
}

/** Arabic, today 20:10, 2.5 km (the design 08 example). */
export const GAS = areaAlert(1, {
  title: 'تسرب غاز في المزة',
  hazard_description: 'ابتعد عن محيط ساحة المواساة ولا تُشعل أي لهب. فرق الدفاع المدني في الموقع.',
  radius_m: 2500,
  created_at: localAt(0, 20, 10),
});
/** English, yesterday, 500 m. */
export const FIRE = areaAlert(2, {
  title: 'Building fire near Baramkeh',
  hazard_description: 'Keep windows closed and avoid the area around the bus station.',
  radius_m: 500,
  created_at: localAt(1, 18, 30),
});
/** Mixed text, older, 50 km. */
export const FLOOD = areaAlert(3, {
  title: 'فيضان على طريق M5',
  hazard_description: 'Road M5 is closed. استخدم الطرق البديلة.',
  radius_m: 50000,
  created_at: localAt(9, 7, 5),
});

export function alertsPage(
  data: unknown[],
  page = 1,
  total = data.length,
  perPage = 20,
): { data: AreaAlert[]; meta: Schema<'PageMeta'> } {
  return { data: data as AreaAlert[], meta: { page, per_page: perPage, total } };
}

export function alertNotification(
  n: number,
  forAlert: string | null,
  extra: Partial<Notification> = {},
): Notification {
  return {
    id: `5c1e0a7b-0000-4000-8000-${String(n).padStart(12, '0')}`,
    type: 'geographic_alert',
    report_id: null,
    alert_id: forAlert,
    title: `تنبيه منطقة ${n}`,
    body: null,
    is_read: false,
    created_at: localAt(0, 10, n % 60),
    ...extra,
  };
}

export const notificationsPage = (data: Notification[], total = data.length, perPage = 100) => ({
  data,
  meta: { page: 1, per_page: perPage, total },
});

type Options = {
  query?: Record<string, unknown>;
  path?: Record<string, unknown>;
  body?: unknown;
};
export type Call = [string, string, Options | undefined];

/** The mock server's answers; each test replaces what it needs. */
export interface AlertsServer {
  alerts: (query: Record<string, unknown>) => Promise<unknown>;
  /** GET /me/notifications with type=geographic_alert&is_read=false (badge and mark scan). */
  unread: (query: Record<string, unknown>) => Promise<unknown>;
  /** Any other GET /me/notifications (the bell). */
  notifications: (query: Record<string, unknown>) => Promise<unknown>;
  markRead: (id: string) => Promise<void>;
  consent: (value: boolean) => Promise<void>;
  reports: () => Promise<unknown>;
}

export interface AlertsMock {
  server: AlertsServer;
  request: jest.Mock;
  calls: (method: string, path: string) => Call[];
  alertQueries: () => Record<string, unknown>[];
  badgeQueries: () => Record<string, unknown>[];
  scanQueries: () => Record<string, unknown>[];
  markCalls: () => string[];
}

/** Spies on the shared client (call after resetAll) and routes every request to `server`. */
export function mockAlertsApi(): AlertsMock {
  const server: AlertsServer = {
    alerts: async () => alertsPage([GAS, FIRE, FLOOD]),
    unread: async (query) =>
      query.per_page === 1 ? notificationsPage([], 0, 1) : notificationsPage([], 0),
    notifications: async () => ({ data: [], meta: { page: 1, per_page: 1, total: 0 } }),
    markRead: async () => undefined,
    consent: async () => undefined,
    reports: async () => ({ data: [], meta: { page: 1, per_page: 1, total: 0 } }),
  };
  const request = jest.fn(async (...[method, path, options]: Call) => {
    const query = options?.query ?? {};
    if (method === 'get' && path === '/me/area-alerts') return server.alerts(query);
    if (method === 'get' && path === '/me/notifications') {
      return query.type === 'geographic_alert' ? server.unread(query) : server.notifications(query);
    }
    if (method === 'post' && path === '/me/notifications/{notificationId}/read') {
      return server.markRead(String(options?.path?.notificationId));
    }
    if (method === 'put' && path === '/me/location-consent') {
      return server.consent(
        Boolean((options?.body as { location_consent?: boolean })?.location_consent),
      );
    }
    if (method === 'get' && path === '/me/reports') return server.reports();
    // Home's SOS banner reads the countdown length (S5).
    if (method === 'get' && path === '/settings/public') return { sos_cancel_timeout_seconds: 5 };
    if (method === 'put' && path === '/me/location') return undefined;
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
  const calls = (method: string, path: string) =>
    request.mock.calls.filter((c: Call) => c[0] === method && c[1] === path) as Call[];
  const unreadCalls = () =>
    calls('get', '/me/notifications').filter((c) => c[2]?.query?.type === 'geographic_alert');
  return {
    server,
    request,
    calls,
    alertQueries: () => calls('get', '/me/area-alerts').map((c) => c[2]?.query ?? {}),
    badgeQueries: () =>
      unreadCalls()
        .map((c) => c[2]?.query ?? {})
        .filter((q) => q.per_page === 1),
    scanQueries: () =>
      unreadCalls()
        .map((c) => c[2]?.query ?? {})
        .filter((q) => q.per_page === 100),
    markCalls: () =>
      calls('post', '/me/notifications/{notificationId}/read').map((c) =>
        String(c[2]?.path?.notificationId),
      ),
  };
}

/** A promise the test settles by hand. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Lets work that is still in flight when a test's last assertion passes (TanStack's batched
 * notifications run on a timer, permission reads resolve a tick later) land inside act, before the
 * tree is unmounted. Register with afterEach in suites that render screens or hooks.
 */
export async function settleInAct(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}
