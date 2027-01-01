// S8 J6 (docs/plans/S8-mobile.md §21.2): the citizen AI text draft against Track A's real backend
// (no API mocks). Track A confirmed on 2026-12-21 that `'!'.repeat(4600)` reaches 422 `input_too_long`
// with `errors.input_text`. Opt-in: with the backend Track A runs for the joint test reachable here,
//   REAL_API_URL=http://127.0.0.1:8018/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.ai-drafts.test.ts
// Registers one new citizen per run (unique email/phone), so its report list starts empty.
// There is no draft list endpoint: "no draft" is shown by the 422 body (no draft, no id) and "no
// report" by the citizen's report list, which stays empty.
import { isApiError, type ApiError } from '@istigaba/api-client';
import { toFormErrors } from '@istigaba/mobile-auth';
import type * as AiDraftsApi from '../src/features/ai-draft/api/aiDrafts.api';
import type * as MyReportsApi from '../src/features/my-reports/api/myReports.api';
import type * as Api from '../src/lib/api';

import { registration } from '../../../packages/mobile-auth/test/registration.cjs';
const REAL_API_URL = process.env.REAL_API_URL;
const run = REAL_API_URL ? describe : describe.skip;

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to the real server.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));

/** Track A's confirmed J6 input. */
const TOO_LONG = '!'.repeat(4600);

run('S8 J6 citizen AI text draft against the real backend', () => {
  jest.setTimeout(60000);
  const stamp = Date.now();
  let mod: {
    auth: typeof Api.auth;
    aiDraftsApi: typeof AiDraftsApi.aiDraftsApi;
    myReportsApi: typeof MyReportsApi.myReportsApi;
  };

  async function failure(promise: Promise<unknown>): Promise<ApiError> {
    try {
      await promise;
    } catch (error) {
      if (isApiError(error)) return error;
      throw error;
    }
    throw new Error('expected the request to fail');
  }

  const reportTotal = async () =>
    (await mod.myReportsApi.list({ page: 1, per_page: 50 })).meta.total;

  beforeAll(async () => {
    process.env.EXPO_PUBLIC_API_TARGET = 'api';
    process.env.EXPO_PUBLIC_API_BASE_URL = REAL_API_URL;
    mod = {
      auth: require('../src/lib/api').auth,
      aiDraftsApi: require('../src/features/ai-draft/api/aiDrafts.api').aiDraftsApi,
      myReportsApi: require('../src/features/my-reports/api/myReports.api').myReportsApi,
    };
    await mod.auth.session.register({
      full_name: 'J6 Citizen',
      email: `j6-citizen-${stamp}@example.com`,
      ...(await registration(REAL_API_URL, `j6-citizen-${stamp}@example.com`)),
      phone: `+9639${String(stamp).slice(-8)}`,
      password: 'secret-123',
    });
  });

  it('FR-013 J6 "!" × 4600 is refused with 422 input_too_long on input_text, and nothing is created', async () => {
    expect(await reportTotal()).toBe(0);

    const error = await failure(mod.aiDraftsApi.createFromText(TOO_LONG));

    expect(error.status).toBe(422);
    expect(error.code).toBe('input_too_long');
    expect(error.errors?.input_text?.length).toBeGreaterThan(0);
    expect(error.request_id).toBeTruthy();
    // The app's mapping: the localized message on the composer's field.
    expect(toFormErrors(error, 'other').fields.input_text).toEqual({
      key: 'errors:input_too_long',
    });
    // No report was created by the refused draft.
    expect(await reportTotal()).toBe(0);
  });
});
