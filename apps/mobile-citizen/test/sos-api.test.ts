// S5 P2 (T3): SOS endpoints (openapi.yaml getPublicSettings, createSosReport). The shared Axios
// instance's request method is spied on, so the exact config (method, URL, headers, body) is checked.
import { ApiError } from '@istigaba/api-client';
import { sosApi } from '../src/features/sos/api/sos.api';
import { api, newIdempotencyKey } from '../src/lib/api';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT = { id: '0b9f2c4a-1111-4222-8333-444455556666', status: 'received' };

type RequestConfig = Parameters<typeof api.http.request>[0];
let sent: RequestConfig[] = [];

function respond(status: number, data: unknown) {
  jest.spyOn(api.http, 'request').mockImplementation(async (config: RequestConfig) => {
    sent.push(config);
    return { data, status, statusText: String(status), headers: {}, config } as never;
  });
}

function fail(error: ApiError) {
  jest.spyOn(api.http, 'request').mockImplementation(async (config: RequestConfig) => {
    sent.push(config);
    throw error;
  });
}

const header = (config: RequestConfig | undefined, name: string) =>
  (config?.headers as { get: (n: string) => unknown } | undefined)?.get(name);
const body = (config: RequestConfig | undefined) => config?.data as Record<string, unknown>;

beforeEach(() => {
  sent = [];
  jest.restoreAllMocks();
});

describe('FR-006 FR-036 GET /settings/public', () => {
  it('FR-006 FR-036 reads the public settings', async () => {
    respond(200, { sos_cancel_timeout_seconds: 12 });
    await expect(sosApi.getPublicSettings()).resolves.toEqual({ sos_cancel_timeout_seconds: 12 });
    expect(sent[0]?.method).toBe('get');
    expect(sent[0]?.url).toBe('/settings/public');
  });
});

describe('FR-006 FR-009 POST /me/reports/sos', () => {
  it('FR-006 sends the body to /me/reports/sos with the given Idempotency-Key', async () => {
    respond(201, REPORT);
    const key = newIdempotencyKey();
    const report = await sosApi.create({ location: { latitude: 33.5, longitude: 36.2 } }, key);

    expect(report).toEqual(REPORT);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('post');
    expect(sent[0]?.url).toBe('/me/reports/sos');
    expect(header(sent[0], 'Idempotency-Key')).toBe(key);
    expect(body(sent[0])).toEqual({
      location: { latitude: 33.5, longitude: 36.2 },
    });
  });

  it('FR-006 the key goes through api.withIdempotencyKey, and a new attempt key is a UUID v4', async () => {
    respond(201, REPORT);
    const spy = jest.spyOn(api, 'withIdempotencyKey');
    const key = newIdempotencyKey();
    expect(key).toMatch(UUID_V4);
    expect(newIdempotencyKey()).not.toBe(key);

    await sosApi.create({ location: null }, key);
    expect(spy).toHaveBeenCalledWith(expect.anything(), key);
    spy.mockRestore();
  });

  it('FR-006 FR-009 the body never contains is_anonymous (not even false), only location', async () => {
    respond(201, REPORT);
    await sosApi.create({ location: null }, newIdempotencyKey());
    const sentBody = body(sent[0]);
    expect(Object.keys(sentBody)).toEqual(['location']);
    expect(sentBody).not.toHaveProperty('is_anonymous');
    expect(sentBody.location).toBeNull();
  });

  it('FR-006 FR-009 extra fields passed by a caller are dropped from the body', async () => {
    respond(201, REPORT);
    const sneaky = { location: null, is_anonymous: false, report_type_id: 1 } as never;
    await sosApi.create(sneaky, newIdempotencyKey());
    expect(Object.keys(body(sent[0]))).toEqual(['location']);
  });

  it('FR-006 a replay (200) returns the original report like a 201', async () => {
    respond(200, REPORT);
    await expect(sosApi.create({ location: null }, newIdempotencyKey())).resolves.toEqual(REPORT);
  });

  it('FR-006 NFR-011 a failure rejects with the client ApiError unchanged (429 keeps Retry-After)', async () => {
    fail(
      new ApiError({
        status: 429,
        code: 'rate_limited',
        message: 'Too many',
        request_id: 'req-9',
        retryAfterSeconds: 30,
      }),
    );
    const error = await sosApi.create({ location: null }, newIdempotencyKey()).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, code: 'rate_limited', retryAfterSeconds: 30 });
    expect(sent).toHaveLength(1);
  });
});
