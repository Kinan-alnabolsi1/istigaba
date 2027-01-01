// S10 P2-10: the app's area alerts layer (areaAlertsApi, the mark-read helper, the row guard, the
// shared client) against Track A's real backend (no API mocks).
//
// Opt-in: skipped unless all three variables are set:
//   REAL_API_URL=http://127.0.0.1:8018/api/v1
//   REAL_API_DISPATCHER_EMAIL=…  REAL_API_DISPATCHER_PASSWORD=…  (a seeded Dispatcher with alert.send)
// then: pnpm --filter mobile-citizen exec jest test/real-api.area-alerts.test.ts
//
// The backend (S10, shipped by Track A) needs a queue worker for the fan-out:
//   php artisan queue:work --queue=broadcasts,notifications,alerts,default
// Use an isolated local database and fictional data only.
//
// Registers two new citizens per run (unique email/phone): one with consent and a fresh location inside
// the circle, one with consent off. A Dispatcher creates three alerts (POST /operations/alerts is rate
// limited); that call is test-only, the citizen app never makes it. Contract: openapi.yaml
// listMyAreaAlerts, createGeographicAlert, listMyNotifications, markNotificationRead.
import { createApiClient } from '@istigaba/api-client';
import type * as Api from '../src/lib/api';
import type * as AlertsApi from '../src/features/area-alerts/api/areaAlerts.api';
import type * as Mark from '../src/features/area-alerts/hooks/useMarkAlertNotificationRead';
import type * as Schema from '../src/features/area-alerts/schemas/areaAlert.schema';

import { registration } from '../../../packages/mobile-auth/test/registration.cjs';
const REAL_API_URL = process.env.REAL_API_URL;
const DISPATCHER_EMAIL = process.env.REAL_API_DISPATCHER_EMAIL;
const DISPATCHER_PASSWORD = process.env.REAL_API_DISPATCHER_PASSWORD;
const run = REAL_API_URL && DISPATCHER_EMAIL && DISPATCHER_PASSWORD ? describe : describe.skip;

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build talks
// to the real server.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));

const DAMASCUS = { latitude: 33.5138, longitude: 36.2765 };
// The fan-out may be queued: poll the citizen's list for a while (test-only wait, never app code).
const DELIVERY_TIMEOUT_MS = 20_000;

run('S10 citizen area alerts against the real backend', () => {
  jest.setTimeout(120000);
  const stamp = Date.now();
  let citizen: typeof Api;
  let alertsApi: typeof AlertsApi.areaAlertsApi;
  let markAlertNotificationRead: typeof Mark.markAlertNotificationRead;
  let parseAreaAlert: typeof Schema.parseAreaAlert;
  let dispatcherToken: string | null = null;
  // The Dispatcher's own session. The shared client sets Authorization from getAccessToken only (a
  // header passed by hand is removed), and the citizen app's session refuses a Dispatcher.
  const dispatcher = createApiClient({
    baseURL: REAL_API_URL as string,
    getAccessToken: () => dispatcherToken,
    refresh: () => Promise.reject(new Error('not used')),
    getLanguage: () => 'ar',
  });
  const created: string[] = [];

  /** Another citizen's client: an isolated module registry gives it its own session. */
  function isolatedClient(): typeof Api {
    let mod!: typeof Api;
    jest.isolateModules(() => {
      mod = require('../src/lib/api') as typeof Api;
    });
    return mod;
  }

  async function createAlert(title: string): Promise<string> {
    if (!dispatcherToken) {
      const tokens = await dispatcher.request('post', '/auth/login', {
        body: { email: DISPATCHER_EMAIL as string, password: DISPATCHER_PASSWORD as string },
      });
      dispatcherToken = tokens.access_token;
    }
    const result = await dispatcher.request('post', '/operations/alerts', {
      body: {
        title,
        hazard_description: `S10 real API test ${stamp}`,
        center: DAMASCUS,
        radius_m: 2000,
      },
    });
    expect(result.recipient_count).toBeGreaterThanOrEqual(1);
    created.push(result.alert.id);
    return result.alert.id;
  }

  async function waitForAlert(id: string): Promise<boolean> {
    const until = Date.now() + DELIVERY_TIMEOUT_MS;
    while (Date.now() < until) {
      const page = await alertsApi.list({ page: 1, per_page: 100 });
      if (page.data.some((a) => a.id === id)) return true;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return false;
  }

  let consentEnabled = false;
  afterAll(async () => {
    if (consentEnabled) {
      await citizen.api.request('put', '/me/location-consent', {
        body: { location_consent: false },
      });
    }
  });

  beforeAll(async () => {
    process.env.EXPO_PUBLIC_API_TARGET = 'api';
    process.env.EXPO_PUBLIC_API_BASE_URL = REAL_API_URL;
    // Same module registry as the feature modules below, so they use this citizen's session.
    citizen = require('../src/lib/api') as typeof Api;
    alertsApi = (require('../src/features/area-alerts/api/areaAlerts.api') as typeof AlertsApi)
      .areaAlertsApi;
    markAlertNotificationRead = (
      require('../src/features/area-alerts/hooks/useMarkAlertNotificationRead') as typeof Mark
    ).markAlertNotificationRead;
    parseAreaAlert = (
      require('../src/features/area-alerts/schemas/areaAlert.schema') as typeof Schema
    ).parseAreaAlert;
    await citizen.auth.session.register({
      full_name: 'S10 Citizen',
      email: `s10-citizen-${stamp}@example.com`,
      ...(await registration(REAL_API_URL, `s10-citizen-${stamp}@example.com`)),
      phone: `+9639${String(stamp).slice(-8)}`,
      password: 'secret-123',
    });
    // Eligible (FR-027): consent on and a fresh last known location inside the circle.
    await citizen.api.request('put', '/me/location-consent', { body: { location_consent: true } });
    consentEnabled = true;
    await citizen.api.request('put', '/me/location', { body: { location: DAMASCUS } });
  });

  it("FR-012 FR-027 an alert sent to the citizen's area is listed and passes the app's row guard", async () => {
    const id = await createAlert(`S10 gas leak ${stamp}`);
    expect(await waitForAlert(id)).toBe(true);
    const page = await alertsApi.list({ page: 1, per_page: 20 });
    const row = page.data.find((a) => a.id === id);
    expect(parseAreaAlert(row)).toEqual(row);
    expect(row).not.toHaveProperty('created_by');
  });

  it('FR-012 newest first, and page meta that follows the next-page rule', async () => {
    const second = await createAlert(`S10 second ${stamp}`);
    expect(await waitForAlert(second)).toBe(true);
    const first = await alertsApi.list({ page: 1, per_page: 1 });
    expect(first.data[0]?.id).toBe(second);
    expect(first.meta).toEqual(expect.objectContaining({ page: 1, per_page: 1 }));
    expect(first.meta.total).toBeGreaterThanOrEqual(2);
    const next = await alertsApi.list({ page: 2, per_page: 1 });
    expect(next.data[0]?.id).toBe(created[0]);
  });

  it('FR-005 FR-012 Q2 Q3 the notification carries alert_id; marking it read lowers the badge total', async () => {
    const before = (await alertsApi.unreadAlertNotifications(1)).meta.total;
    expect(before).toBeGreaterThanOrEqual(1);
    const scan = await alertsApi.unreadAlertNotifications(100);
    expect(scan.data.some((n) => n.type === 'geographic_alert' && n.alert_id === created[0])).toBe(
      true,
    );

    expect(await markAlertNotificationRead(created[0] as string)).toBe(true);

    expect((await alertsApi.unreadAlertNotifications(1)).meta.total).toBe(before - 1);
  });

  it('FR-027 D-15 a citizen with consent off does not receive a new alert', async () => {
    const other = isolatedClient();
    await other.auth.session.register({
      full_name: 'S10 Citizen Off',
      email: `s10-off-${stamp}@example.com`,
      ...(await registration(REAL_API_URL, `s10-off-${stamp}@example.com`)),
      phone: `+9638${String(stamp).slice(-8)}`,
      password: 'secret-123',
    });
    await other.api.request('put', '/me/location-consent', { body: { location_consent: false } });
    const id = await createAlert(`S10 consent off ${stamp}`);
    // The eligible citizen gets it, which shows the fan-out has run.
    expect(await waitForAlert(id)).toBe(true);
    const page = await other.api.request('get', '/me/area-alerts', {
      query: { page: 1, per_page: 100 },
    });
    expect(page.data.some((a) => a.id === id)).toBe(false);
  });
});
