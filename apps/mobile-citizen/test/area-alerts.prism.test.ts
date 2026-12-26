/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// S10 P2-09: contract smoke test of the area alerts calls against the Prism mock of
// docs/api/openapi.yaml. Opt-in: start `pnpm mock:api`, then
//   PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest test/area-alerts.prism.test.ts
//
// What this proves: the requests the area alerts API module builds (list with page / per_page, the
// badge and mark-read scan on /me/notifications, mark read) are accepted by the contract, and the
// responses have the contract's shape and documented status codes (200, 400, 401, 403, 429, 500); the
// app's own row guard and page check accept Prism's rows; the named examples `areaAlerts` and
// `geographicAlert` (S10-G7) are linked by `alert_id`. What it does not prove: anything about the real
// Laravel API (see real-api.area-alerts.test.ts). Prism ignores the notification filters.
import type * as ApiClient from '@istigaba/api-client';
import { ApiError } from '@istigaba/api-client';
import { areaAlertsApi } from '../src/features/area-alerts/api/areaAlerts.api';
import { isAlertsPage, mergeAlertPages } from '../src/features/area-alerts/format';
import { parseAreaAlert } from '../src/features/area-alerts/schemas/areaAlert.schema';

const PRISM_URL = process.env.PRISM_URL;

// The `Prefer` header asks Prism for a documented response (e.g. `code=403`); set per test.
const prism = { prefer: null as string | null };

// The feature's API module runs unchanged; only the client points at Prism with a dummy bearer.
jest.mock('../src/lib/api', () => {
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  const api = create({
    baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
    getAccessToken: () => 'prism-token',
    refresh: () => Promise.reject(new Error('not used')),
    getLanguage: () => 'ar',
  });
  api.http.interceptors.request.use((config) => {
    if (prism.prefer) config.headers.set('Prefer', prism.prefer);
    return config;
  });
  return { api };
});

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

const describeIfPrism = PRISM_URL ? describe : describe.skip;

describeIfPrism('Prism contract smoke: area alerts (S10)', () => {
  beforeEach(() => {
    prism.prefer = null;
  });

  it('FR-012 listMyAreaAlerts returns { data: AreaAlert[], meta: PageMeta } (200)', async () => {
    const page = await areaAlertsApi.list({ page: 1, per_page: 20 });
    expect(isAlertsPage(page)).toBe(true);
    expect(page.data.length).toBeGreaterThan(0);
    for (const row of page.data) {
      expect(row).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          title: expect.any(String),
          hazard_description: expect.any(String),
          center: expect.objectContaining({
            latitude: expect.any(Number),
            longitude: expect.any(Number),
          }),
          radius_m: expect.any(Number),
          created_at: expect.any(String),
        }),
      );
      // The app's row guard keeps the contract rows Prism generates.
      expect(parseAreaAlert(row)).not.toBeNull();
    }
    expect(mergeAlertPages([page])).toHaveLength(new Set(page.data.map((r) => r.id)).size);
  });

  it('FR-012 the list accepts page 2 and the detail lookup size (per_page 100, the contract max)', async () => {
    expect(isAlertsPage(await areaAlertsApi.list({ page: 2, per_page: 20 }))).toBe(true);
    expect(isAlertsPage(await areaAlertsApi.list({ page: 1, per_page: 100 }))).toBe(true);
  });

  it('FR-012 FR-005 S10-G7 the named examples: newest first, and the notification opens the first alert', async () => {
    prism.prefer = 'example=areaAlerts';
    const alerts = await areaAlertsApi.list({ page: 1, per_page: 25 });
    const shown = mergeAlertPages([alerts]);
    expect(shown).toHaveLength(2);
    expect(shown.map((a) => a.id)).toEqual(alerts.data.map((a) => a.id));
    expect(Date.parse(shown[0]!.created_at)).toBeGreaterThan(Date.parse(shown[1]!.created_at));

    prism.prefer = 'example=geographicAlert';
    const unread = await areaAlertsApi.unreadAlertNotifications(1);
    expect(unread.meta.total).toBe(1);
    expect(unread.data[0]).toMatchObject({
      type: 'geographic_alert',
      alert_id: shown[0]!.id,
      is_read: false,
    });
  });

  it.each([
    [400, 'malformed_request'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [429, 'rate_limited'],
    [500, 'internal_error'],
  ])('FR-012 listMyAreaAlerts: %i is %s', async (status, code) => {
    prism.prefer = `code=${status}`;
    const error = await rejection(areaAlertsApi.list({ page: 1, per_page: 20 }));
    expect(error.status).toBe(status);
    expect(error.code).toBe(code);
  });

  it('FR-005 Q2 the badge request (type, is_read, per_page 1) is accepted with a PageMeta total', async () => {
    const page = await areaAlertsApi.unreadAlertNotifications(1);
    expect(Array.isArray(page.data)).toBe(true);
    expect(typeof page.meta.total).toBe('number');
  });

  it('FR-012 Q3 the mark-read scan (per_page 100) and markNotificationRead (204) are accepted', async () => {
    const page = await areaAlertsApi.unreadAlertNotifications(100);
    expect(Array.isArray(page.data)).toBe(true);
    await expect(
      areaAlertsApi.markNotificationRead('5c1e0a7b-0000-4000-8000-000000000001'),
    ).resolves.toBeUndefined();
  });
});
