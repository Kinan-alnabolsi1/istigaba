/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the field missions list (S7 P1) against the Prism mock of
// docs/api/openapi.yaml. Opt-in: start `pnpm mock:api`, then
// PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-field test
// Prism does not check roles or ownership; listFieldAssignments lists Field Unit Representative in
// x-required-roles and assignment.view_own in x-required-permissions. The list has no example, so
// Prism generates values (meta may be all zeros).
import type * as ApiClient from '@istigaba/api-client';
import { ApiError } from '@istigaba/api-client';
import { missionsApi } from '../src/features/missions/api/missions.api';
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

describeIfPrism('Prism contract smoke: field missions list', () => {
  it('FR-031 listFieldAssignments (active=true) returns FieldAssignmentSummary rows and a page', async () => {
    const result = await missionsApi.list({ active: true, page: 1, per_page: 20 });
    expect(Array.isArray(result.data)).toBe(true);
    for (const row of result.data) {
      expect(row).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          report_id: expect.any(String),
          mission_status: expect.stringMatching(
            /^(assigned|en_route|on_site|mission_completed|cancelled)$/,
          ),
          assigned_at: expect.any(String),
          report: expect.objectContaining({
            report_type: expect.objectContaining({
              id: expect.any(Number),
              category: expect.any(String),
              name: expect.any(String),
            }),
            status: expect.any(String),
          }),
        }),
      );
      expect([null, 'low', 'medium', 'high', 'critical']).toContain(row.report.severity);
    }
    expect(result.meta).toEqual(
      expect.objectContaining({
        page: expect.any(Number),
        per_page: expect.any(Number),
        total: expect.any(Number),
      }),
    );
  });

  it('FR-031 an invalid query is rejected by the mock (request validation with --errors)', async () => {
    await expect(
      api.request('get', '/field/assignments', {
        query: { per_page: 'many' as unknown as number },
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('FR-031 a 403 (no assignment.view_own) comes back as an ApiError with code forbidden', async () => {
    const error = await api
      .request('get', '/field/assignments', {
        query: { active: true },
        config: { headers: { Prefer: 'code=403' } },
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: 'forbidden' });
  });
});
