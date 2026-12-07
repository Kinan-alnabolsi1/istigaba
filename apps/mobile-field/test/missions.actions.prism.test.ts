/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the field action report (S7 P4, FR-033): submitFieldAction (multipart) and
// listFieldActions against the Prism mock of docs/api/openapi.yaml. Opt-in: start `pnpm mock:api`, then
// PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-field test
// Prism checks the request (`--errors`) but not roles, ownership or the mission state (D-04 409 only via
// `Prefer: code=409`). Its bodies are the generic examples (assignment_id is not the path id).
import type * as ApiClient from '@istigaba/api-client';
import { ApiError } from '@istigaba/api-client';
import { fieldActionsApi } from '../src/features/missions/api/actions.api';
import { api } from '../src/lib/api';

const PRISM_URL = process.env.PRISM_URL;
const ID = 'a0000000-0000-4000-8000-00000000000a';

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

const fieldAction = expect.objectContaining({
  id: expect.any(String),
  assignment_id: expect.any(String),
  submitted_by: expect.objectContaining({ id: expect.any(String), full_name: expect.any(String) }),
  action_taken: expect.any(String),
  submitted_at: expect.any(String),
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

const withPrefer = (prefer: string) => {
  const form = new FormData();
  form.append('action_taken', 'تم الإخلاء');
  return api.http.post(`/field/assignments/${ID}/actions`, form, {
    headers: { 'Content-Type': 'multipart/form-data', Prefer: prefer },
  });
};

describeIfPrism('Prism contract smoke: field action report', () => {
  it('FR-033 listFieldActions returns FieldAction rows', async () => {
    const rows = await fieldActionsApi.list(ID);
    expect(Array.isArray(rows)).toBe(true);
    for (const row of rows) expect(row).toEqual(fieldAction);
  });

  it('FR-033 submitFieldAction (multipart, action_taken only) returns 201 FieldAction', async () => {
    await expect(fieldActionsApi.submit(ID, { action_taken: 'تم الإخلاء' })).resolves.toEqual(
      fieldAction,
    );
  });

  it('FR-033 submitFieldAction accepts the optional single attachment part', async () => {
    const form = new FormData();
    form.append('action_taken', 'تم الإخلاء');
    form.append(
      'attachment',
      new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }),
      'a.jpg',
    );
    const response = await api.http.post(`/field/assignments/${ID}/actions`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    expect(response.status).toBe(201);
    expect(response.data).toEqual(fieldAction);
  });

  it('FR-033 an empty action_taken is rejected with 422 validation_failed (minLength 1)', async () => {
    const error = await failure(fieldActionsApi.submit(ID, { action_taken: '' }));
    expect(error.status).toBe(422);
    expect(error.code).toBe('validation_failed');
  });

  it('FR-033 a non-uuid assignment id is rejected by request validation', async () => {
    const error = await failure(fieldActionsApi.submit('not-a-uuid', { action_taken: 'x' }));
    expect(error.status).toBe(422);
  });

  it.each([
    ['code=409', 409],
    ['code=404', 404],
    ['code=403', 403],
  ])('FR-033 Prefer %s comes back as an ApiError %i', async (prefer, status) => {
    const error = await failure(withPrefer(prefer));
    expect(error.status).toBe(status);
    expect(typeof error.code).toBe('string');
  });

  it('FR-033 Prefer code=429 comes back as rate_limited with Retry-After', async () => {
    const error = await failure(withPrefer('code=429'));
    expect(error.status).toBe(429);
    expect(error.code).toBe('rate_limited');
    expect(typeof error.retryAfterSeconds).toBe('number');
  });
});
