/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the report calls against the Prism mock of docs/api/openapi.yaml.
// Opt-in: start `pnpm mock:api`, then PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen test
import type * as ApiClient from '@istigaba/api-client';
import { reportsApi } from '../src/features/reports/api/reports.api';

const PRISM_URL = process.env.PRISM_URL;

// The feature's API module runs unchanged; only the client points at Prism with a dummy bearer.
jest.mock('../src/lib/api', () => {
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  return {
    api: create({
      baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
      getAccessToken: () => 'prism-token',
      refresh: () => Promise.reject(new Error('not used')),
      getLanguage: () => 'ar',
    }),
  };
});

const describeIfPrism = PRISM_URL ? describe : describe.skip;

describeIfPrism('Prism contract smoke: reports', () => {
  it('FR-008 listReportTypes returns types with category, name and authority', async () => {
    const types = await reportsApi.listTypes();
    expect(Array.isArray(types)).toBe(true);
    for (const type of types) {
      expect(type).toEqual({
        id: expect.any(Number),
        category: expect.any(String),
        name: expect.any(String),
        responsible_authority: expect.any(String),
      });
    }
  });

  it('FR-007 FR-009 createManualReport accepts the JSON body and returns a CitizenReport', async () => {
    const report = await reportsApi.create({
      report_type_id: 1,
      description: 'حريق في مطبخ شقة سكنية',
      location_text: 'المزة، فيلات غربية',
      location: { latitude: 33.5138, longitude: 36.2765 },
      is_anonymous: true,
    });
    expect(report.id).toEqual(expect.any(String));
    expect(report.status).toEqual(expect.any(String));
    expect(Array.isArray(report.timeline)).toBe(true);
  });
});
