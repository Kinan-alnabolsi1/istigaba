// S5: the app's own SOS layer (sosApi, myReportsApi, shared client) against Track A's real S5 backend
// (no API mocks). Opt-in: start Laravel (migrated + seeded), then
//   REAL_API_URL=http://127.0.0.1:8018/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.sos.test.ts
// Registers one new citizen per run (unique email/phone). The SOS limit is 5 per minute plus the shared 15/hour and 45/day
// per user; every non-replay request counts, including 400 and 422 (`throttle:sos` runs before
// validation), so the cases run in order and one case waits out the minute window (Retry-After).
// Contract: openapi.yaml createSosReport, CONTRACT_NOTES_TRACK_B.md "S5".
import { isApiError, type ApiError } from '@istigaba/api-client';
import type * as Api from '../src/lib/api';
import type * as MyReportsApi from '../src/features/my-reports/api/myReports.api';
import type * as SosApi from '../src/features/sos/api/sos.api';

import { registration } from '../../../packages/mobile-auth/test/registration.cjs';
const REAL_API_URL = process.env.REAL_API_URL;
const run = REAL_API_URL ? describe : describe.skip;

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to the real server.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));

const DAMASCUS = { latitude: 33.5138, longitude: 36.2765 };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

run('S5 citizen SOS against the real backend', () => {
  jest.setTimeout(120000);
  const stamp = Date.now();
  let mod: {
    api: typeof Api.api;
    auth: typeof Api.auth;
    newIdempotencyKey: typeof Api.newIdempotencyKey;
    sosApi: typeof SosApi.sosApi;
    myReportsApi: typeof MyReportsApi.myReportsApi;
  };
  // Rejected first (422), then reused for the real SOS: a failed request is not remembered.
  let reusedKey: string;
  let sosId: string;

  async function failure(promise: Promise<unknown>): Promise<ApiError> {
    try {
      await promise;
    } catch (error) {
      if (isApiError(error)) return error;
      throw error;
    }
    throw new Error('expected the request to fail');
  }

  /** A raw POST the app's sosApi would never build (it always strips the body to `location`). */
  function rawSos(body: Record<string, unknown>, key?: string): Promise<unknown> {
    return mod.api.request('post', '/me/reports/sos', {
      body: body as never,
      config: key === undefined ? {} : mod.api.withIdempotencyKey({}, key),
    });
  }

  beforeAll(async () => {
    process.env.EXPO_PUBLIC_API_TARGET = 'api';
    process.env.EXPO_PUBLIC_API_BASE_URL = REAL_API_URL;
    const lib = require('../src/lib/api') as typeof Api;
    mod = {
      api: lib.api,
      auth: lib.auth,
      newIdempotencyKey: lib.newIdempotencyKey,
      sosApi: require('../src/features/sos/api/sos.api').sosApi,
      myReportsApi: require('../src/features/my-reports/api/myReports.api').myReportsApi,
    };
    await mod.auth.session.register({
      full_name: 'S5 Citizen',
      email: `s5-citizen-${stamp}@example.com`,
      ...(await registration(REAL_API_URL, `s5-citizen-${stamp}@example.com`)),
      phone: `+9639${String(stamp).slice(-8)}`,
      password: 'secret-123',
    });
    reusedKey = mod.newIdempotencyKey();
  });

  it('FR-006 FR-009 is_anonymous in the body (even false) → 422 anonymous_sos_not_allowed', async () => {
    const error = await failure(rawSos({ is_anonymous: false, location: DAMASCUS }, reusedKey));
    expect(error.status).toBe(422);
    expect(error.code).toBe('anonymous_sos_not_allowed');
    expect(error.errors?.is_anonymous?.length).toBeGreaterThan(0);
  });

  it('FR-006 an out-of-range latitude → 422 validation_failed on location.latitude', async () => {
    const error = await failure(
      rawSos({ location: { latitude: 91, longitude: 36.2765 } }, mod.newIdempotencyKey()),
    );
    expect(error.status).toBe(422);
    expect(error.code).toBe('validation_failed');
    expect(Object.keys(error.errors ?? {})).toContain('location.latitude');
  });

  it('FR-006 D-10 a missing Idempotency-Key → 400 malformed_request, nothing created', async () => {
    const error = await failure(rawSos({ location: DAMASCUS }));
    expect(error.status).toBe(400);
    expect(error.code).toBe('malformed_request');
  });

  it('FR-006 NFR-011 the 6th SOS request in a minute → 429 rate_limited with Retry-After', async () => {
    // Three rejected requests above. Use two more without creating spurious reports.
    for (let i = 0; i < 2; i += 1) {
      expect((await failure(rawSos({ location: DAMASCUS }))).status).toBe(400);
    }
    const error = await failure(mod.sosApi.create({ location: DAMASCUS }, mod.newIdempotencyKey()));
    expect(error.status).toBe(429);
    expect(error.code).toBe('rate_limited');
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    // Wait out the minute window before the creation cases.
    await new Promise((resolve) =>
      setTimeout(resolve, ((error.retryAfterSeconds ?? 60) + 1) * 1000),
    );
  });

  it('FR-006 D-10 D-11 a key rejected earlier creates the SOS: critical, sos, not anonymous, received', async () => {
    expect(reusedKey).toMatch(UUID_V4);
    const report = await mod.sosApi.create({ location: DAMASCUS }, reusedKey);
    expect(report.source).toBe('sos');
    expect(report.is_anonymous).toBe(false);
    expect(report.severity).toBe('critical');
    expect(report.status).toBe('received');
    expect(report.description ?? null).toBeNull();
    expect(report.location_text ?? null).toBeNull();
    expect(report.attachments ?? []).toEqual([]);
    expect(report.timeline.map((row) => row.status)).toEqual(['received']);
    expect(report.location?.latitude).toBeCloseTo(DAMASCUS.latitude, 4);
    expect(report.location?.longitude).toBeCloseTo(DAMASCUS.longitude, 4);
    sosId = report.id;
  });

  it('FR-006 D-10 a replay with a different body returns the same report and ignores the new body', async () => {
    const replay = await mod.sosApi.create({ location: null }, reusedKey);
    expect(replay.id).toBe(sosId);
    expect(replay.location?.latitude).toBeCloseTo(DAMASCUS.latitude, 4);
  });

  it('FR-006 NFR-011 D-10 replays do not count toward the limit: 4 replays, then a new SOS is 201', async () => {
    for (let i = 0; i < 4; i += 1) {
      const replay = await mod.sosApi.create({ location: DAMASCUS }, reusedKey);
      expect(replay.id).toBe(sosId);
    }
    const second = await mod.sosApi.create({ location: null }, mod.newIdempotencyKey());
    expect(second.id).not.toBe(sosId);
    expect(second.location ?? null).toBeNull();
    expect(second.severity).toBe('critical');
  });

  it('FR-006 FR-010 the SOS belongs to the caller: it is in /me/reports and its detail matches', async () => {
    const detail = await mod.myReportsApi.get(sosId);
    expect(detail.id).toBe(sosId);
    expect(detail.source).toBe('sos');
    expect(detail.is_anonymous).toBe(false);

    const page = await mod.myReportsApi.list({ page: 1, per_page: 50 });
    const row = page.data.find((item) => item.id === sosId);
    expect(row?.source).toBe('sos');
    // S5-G3: the list summary carries no location field.
    expect(row && 'location' in row).toBe(false);
  });
});
