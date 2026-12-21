/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the unit screen (S7 P5a + TB-S7-2, FR-021): getMyFieldUnit (GET /field/unit)
// and updateMyFieldUnit (PATCH /field/unit) against the Prism mock of docs/api/openapi.yaml. Opt-in: start `pnpm mock:api`, then
// PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-field test
// Prism validates the request body (`--errors`: minProperties 1, additionalProperties false, enum,
// GeoPoint ranges) but keeps no state and checks no role.
import type * as ApiClient from '@istigaba/api-client';
import { ApiError } from '@istigaba/api-client';
import { unitApi } from '../src/features/unit/api/unit.api';
import { api } from '../src/lib/api';

const PRISM_URL = process.env.PRISM_URL;

jest.mock('../src/lib/api', () => {
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  return {
    api: create({
      baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
      getAccessToken: () => 'prism-field-token',
      refresh: () => Promise.reject(new Error('not used')),
      getLanguage: () => 'ar',
    }),
  };
});

const describeIfPrism = PRISM_URL ? describe : describe.skip;

const fieldUnit = expect.objectContaining({
  id: expect.any(Number),
  name: expect.any(String),
  unit_type: expect.any(String),
  availability: expect.stringMatching(/^(available|busy|offline)$/),
});

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error('expected the request to fail');
}

/** Raw body, so the test can send what the typed client never would. */
const rawPatch = (body: unknown, headers: Record<string, string> = {}) =>
  api.http.patch('/field/unit', body, { headers });

describeIfPrism('Prism contract smoke: unit availability and location', () => {
  it('FR-021 getMyFieldUnit returns a FieldUnit', async () => {
    await expect(unitApi.get()).resolves.toEqual(fieldUnit);
  });

  it('FR-021 getMyFieldUnit Prefer: code=403 (no unit) is an ApiError 403', async () => {
    const error = await failure(api.http.get('/field/unit', { headers: { Prefer: 'code=403' } }));
    expect(error.status).toBe(403);
  });

  it.each(['available', 'busy', 'offline'] as const)(
    'FR-021 updateMyFieldUnit {availability: %s} returns a FieldUnit',
    async (availability) => {
      await expect(unitApi.update({ availability })).resolves.toEqual(fieldUnit);
    },
  );

  it('FR-021 updateMyFieldUnit {location} returns a FieldUnit', async () => {
    await expect(
      unitApi.update({ location: { latitude: 33.5138, longitude: 36.2765 } }),
    ).resolves.toEqual(fieldUnit);
  });

  it('FR-021 an empty body is rejected (minProperties 1)', async () => {
    const error = await failure(rawPatch({}));
    expect(error.status).toBe(422);
  });

  it('FR-021 a field outside the contract is rejected (additionalProperties false)', async () => {
    const error = await failure(
      rawPatch({ location: { latitude: 33.5, longitude: 36.2 }, accuracy: 10 }),
    );
    expect(error.status).toBe(422);
  });

  it('FR-021 an availability outside the enum is rejected', async () => {
    const error = await failure(rawPatch({ availability: 'on_duty' }));
    expect(error.status).toBe(422);
  });

  it('FR-021 a latitude out of range is rejected', async () => {
    const error = await failure(rawPatch({ location: { latitude: 91, longitude: 36.2 } }));
    expect(error.status).toBe(422);
  });

  it.each([401, 403])('FR-021 Prefer: code=%i is an ApiError with that status', async (code) => {
    const error = await failure(rawPatch({ availability: 'busy' }, { Prefer: `code=${code}` }));
    expect(error.status).toBe(code);
  });
});
