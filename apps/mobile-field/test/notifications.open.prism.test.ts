/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the S7 P6 notification → mission lookup (owner Q12) against the Prism mock
// of docs/api/openapi.yaml. Opt-in: start `pnpm mock:api`, then
// PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-field test
// The lookup's queries (active=true, then no filter; per_page at the contract maximum of 100) must be
// accepted by the mock's request validation (--errors). Prism generates the list values and keeps no
// state, so a generated row can never be the target: the result is only checked to be null or an id.
import type * as ApiClient from '@istigaba/api-client';
import { findMissionForReport } from '../src/features/missions/findMission';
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

describeIfPrism('Prism contract smoke: notification opens its mission', () => {
  it('FR-031 the lookup queries are valid listFieldAssignments requests', async () => {
    const spy = jest.spyOn(api, 'request');
    const result = await findMissionForReport('1c0a3d5b-0000-4000-8000-000000000001');
    expect(result === null || typeof result === 'string').toBe(true);
    const queries = spy.mock.calls.map((c) => [c[0], c[1], (c[2] as { query?: unknown })?.query]);
    expect(queries[0]).toEqual([
      'get',
      '/field/assignments',
      { active: true, page: 1, per_page: 100 },
    ]);
    // Each call answered 200 (a 422 from --errors would have thrown).
    for (const [method, path] of queries) {
      expect([method, path]).toEqual(['get', '/field/assignments']);
    }
  });
});
