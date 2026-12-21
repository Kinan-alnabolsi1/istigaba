/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the field missions list (S7 P1), mission detail (S7 P2) and mission transitions
// (S7 P3) against the Prism mock of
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

  it('FR-031 TB-S7-3 listFieldAssignments (active=false, History) is accepted and returns a page', async () => {
    const result = await missionsApi.list({ active: false, page: 1, per_page: 20 });
    expect(Array.isArray(result.data)).toBe(true);
    expect(result.meta).toEqual(
      expect.objectContaining({ page: expect.any(Number), total: expect.any(Number) }),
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

// S7 P2 (FR-031): getFieldAssignment. Limitation S7-G2: the contract's 200 example lacks required
// fields (report_id, assigned_at, report, attachments), so with --errors Prism answers the static
// example with a 500. Until Track A fixes the example, the smoke asks Prism for a body generated
// from the schema (Prefer: dynamic=true) and otherwise checks status codes only.
const ASSIGNMENT_ID = 'a0000000-0000-4000-8000-00000000000a';
const detailWith = (prefer: string) =>
  api.request('get', '/field/assignments/{assignmentId}', {
    path: { assignmentId: ASSIGNMENT_ID },
    config: { headers: { Prefer: prefer } },
  });

describeIfPrism('Prism contract smoke: field mission detail', () => {
  it('FR-031 getFieldAssignment returns a FieldAssignment (schema-generated body, S7-G2)', async () => {
    const detail = await detailWith('dynamic=true');
    expect(detail).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        report_id: expect.any(String),
        mission_status: expect.stringMatching(
          /^(assigned|en_route|on_site|mission_completed|cancelled)$/,
        ),
        assigned_at: expect.any(String),
        report: expect.objectContaining({ report_type: expect.any(Object) }),
        reporter: expect.objectContaining({ is_anonymous: expect.any(Boolean) }),
        attachments: expect.any(Array),
      }),
    );
    for (const file of detail.attachments) {
      expect(['image', 'video', 'audio']).toContain(file.file_type);
      expect(file.download_url).toEqual(expect.any(String));
    }
  });

  it('FR-031 getFieldAssignment goes through missionsApi on the contract path (404 of another unit)', async () => {
    // missionsApi.get sends no Prefer header; a 404 is asked for through a direct call with the
    // same path, and the not-found code must match what the detail screen expects. missionsApi.get
    // itself is checked through request validation (--errors): the path parameter must be a uuid.
    const error = await detailWith('code=404').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'not_found' });
    const invalid = await missionsApi.get('not-a-uuid').catch((e: unknown) => e);
    expect(invalid).toBeInstanceOf(ApiError);
    expect(invalid).toMatchObject({ status: 422 });
  });

  it('FR-031 getFieldAssignment 403 (no assignment.view_own) comes back as ApiError forbidden', async () => {
    await expect(detailWith('code=403')).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
    });
  });
});

// S7 P3 (FR-032): markEnRoute, markOnSite, markMissionCompleted (POST, no body → MissionUpdateResult).
// Prism keeps no state, so it answers every call with 200 regardless of the current status; the
// strict chain and its 409s are tested in Jest with a stateful fake (missions.transitions.test.tsx).
// 404 and 409 come from Prefer: code=…; the 409 body is the contract's Conflict example.
const TRANSITIONS = [
  ['markEnRoute', '/field/assignments/{assignmentId}/en-route'],
  ['markOnSite', '/field/assignments/{assignmentId}/on-site'],
  ['markMissionCompleted', '/field/assignments/{assignmentId}/complete'],
] as const;
const transitionWith = (path: (typeof TRANSITIONS)[number][1], prefer: string) =>
  api.request('post', path, {
    path: { assignmentId: ASSIGNMENT_ID },
    config: { headers: { Prefer: prefer } },
  });

describeIfPrism('Prism contract smoke: field mission transitions', () => {
  it.each(TRANSITIONS)(
    'FR-032 %s returns a MissionUpdateResult (assignment summary + report status)',
    async (fn) => {
      const result = await missionsApi[fn](ASSIGNMENT_ID);
      expect(result).toEqual(
        expect.objectContaining({
          assignment: expect.objectContaining({
            id: expect.any(String),
            report_id: expect.any(String),
            mission_status: expect.stringMatching(
              /^(assigned|en_route|on_site|mission_completed|cancelled)$/,
            ),
            assigned_at: expect.any(String),
            report: expect.objectContaining({ report_type: expect.any(Object) }),
          }),
          report_status: expect.stringMatching(
            /^(received|under_review|assigned|en_route|on_site|mission_completed|closed)$/,
          ),
        }),
      );
    },
  );

  it.each(TRANSITIONS)(
    'FR-032 %s 409 comes back as an ApiError with a conflict code',
    async (_fn, path) => {
      const error = await transitionWith(path, 'code=409').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 409, code: 'invalid_state_transition' });
    },
  );

  it.each(TRANSITIONS)(
    'FR-032 %s 404 (another unit) and 403 come back as ApiErrors; a non-uuid id is rejected',
    async (fn, path) => {
      await expect(transitionWith(path, 'code=404')).rejects.toMatchObject({
        status: 404,
        code: 'not_found',
      });
      await expect(transitionWith(path, 'code=403')).rejects.toMatchObject({
        status: 403,
        code: 'forbidden',
      });
      await expect(missionsApi[fn]('not-a-uuid')).rejects.toMatchObject({ status: 422 });
    },
  );
});
