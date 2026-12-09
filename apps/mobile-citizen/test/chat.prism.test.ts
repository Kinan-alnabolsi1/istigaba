/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// S9 P0/P1 contract smoke test of the two chat calls against the Prism mock of docs/api/openapi.yaml.
// Opt-in: start `pnpm mock:api`, then PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen test chat.prism
//
// What this proves: the requests the chat API module builds are accepted by the contract (method,
// path, query, body) and the responses have the contract's shape and status codes, and the error
// mapping classifies them. What it does not prove: anything about the real Laravel API, which has no
// chat routes yet (S9-G1). The chat operations have no examples (S9-G2): Prism generates placeholder
// values (negative ids, a different report_id, page 0) and ignores `after_id`, so only shapes and codes
// are asserted, never values. Its only 409 example is `invalid_state_transition`, so `report_closed`
// cannot be produced here (S9-G3); Jest covers it.
import type * as ApiClient from '@istigaba/api-client';
import { ApiError } from '@istigaba/api-client';
import { chatApi, type ChatMessage } from '../src/features/chat/api/chat.api';
import { toChatSendError } from '../src/features/chat/errors';

const PRISM_URL = process.env.PRISM_URL;
const REPORT_ID = '7d1c2b8e-4a5b-4c6d-8e7f-90a1b2c3d4e5';

// The `Prefer` header asks Prism for a documented response (e.g. `code=404`); set per test.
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

function expectMessageShape(value: ChatMessage) {
  expect(value).toEqual(
    expect.objectContaining({
      id: expect.any(Number),
      report_id: expect.any(String),
      sender_role: expect.stringMatching(/^(citizen|operations_room)$/),
      is_mine: expect.any(Boolean),
      message: expect.any(String),
      sent_at: expect.any(String),
    }),
  );
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

const describeIfPrism = PRISM_URL ? describe : describe.skip;

describeIfPrism('Prism contract smoke: chat (S9 P0/P1)', () => {
  beforeEach(() => {
    prism.prefer = null;
  });

  it('FR-025 listMyReportChatMessages returns { data: ChatMessageCitizen[], meta: PageMeta } (200)', async () => {
    const page = await chatApi.list(REPORT_ID);
    expect(Array.isArray(page.data)).toBe(true);
    page.data.forEach(expectMessageShape);
    expect(page.meta).toEqual(
      expect.objectContaining({
        page: expect.any(Number),
        per_page: expect.any(Number),
        total: expect.any(Number),
      }),
    );
  });

  it('FR-025 listMyReportChatMessages accepts after_id, page and per_page 100 (the data layer’s query)', async () => {
    const page = await chatApi.list(REPORT_ID, { after_id: 5, page: 2, per_page: 100 });
    expect(Array.isArray(page.data)).toBe(true);
  });

  it('FR-025 listMyReportChatMessages refuses per_page above 100 with 400 (D-27)', async () => {
    const error = await rejection(chatApi.list(REPORT_ID, { per_page: 101 }));
    expect(error.status).toBe(400);
    expect(error.code).toBe('malformed_request');
  });

  it.each([
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'not_found'],
  ])('FR-025 NFR-007 listMyReportChatMessages: %i is %s', async (status, code) => {
    prism.prefer = `code=${status}`;
    const error = await rejection(chatApi.list(REPORT_ID));
    expect(error.status).toBe(status);
    expect(error.code).toBe(code);
  });

  it('FR-025 sendMyReportChatMessage accepts { message } and returns a ChatMessageCitizen (201)', async () => {
    expectMessageShape(await chatApi.send(REPORT_ID, { message: 'هل ما زال الشخص في المكان؟' }));
  });

  it('FR-025 sendMyReportChatMessage accepts exactly 4000 characters', async () => {
    expectMessageShape(await chatApi.send(REPORT_ID, { message: 'ب'.repeat(4000) }));
  });

  it.each([
    ['an empty message', ''],
    ['4001 characters', 'ب'.repeat(4001)],
  ])('FR-025 sendMyReportChatMessage refuses %s with 422 (validation)', async (_label, message) => {
    const error = await rejection(chatApi.send(REPORT_ID, { message }));
    expect(error.status).toBe(422);
    expect(toChatSendError(error).kind).toBe('validation');
  });

  it('FR-025 NFR-011 sendMyReportChatMessage: 429 is rate_limited', async () => {
    prism.prefer = 'code=429';
    const error = await rejection(chatApi.send(REPORT_ID, { message: 'نص' }));
    expect(error.status).toBe(429);
    expect(toChatSendError(error).kind).toBe('rate_limited');
  });

  it('FR-025 sendMyReportChatMessage: Prism’s 409 is the generic conflict, not report_closed (S9-G3)', async () => {
    prism.prefer = 'code=409';
    const error = await rejection(chatApi.send(REPORT_ID, { message: 'نص' }));
    expect(error.status).toBe(409);
    expect(error.code).toBe('invalid_state_transition');
    expect(toChatSendError(error).kind).toBe('final');
  });

  it.each([
    [403, 'forbidden'],
    [404, 'not_found'],
  ])('FR-025 NFR-007 sendMyReportChatMessage: %i is classified %s', async (status, kind) => {
    prism.prefer = `code=${status}`;
    const error = await rejection(chatApi.send(REPORT_ID, { message: 'نص' }));
    expect(toChatSendError(error).kind).toBe(kind);
  });

  it('FR-025 sendMyReportChatMessage: 500 is an uncertain result (Q3)', async () => {
    prism.prefer = 'code=500';
    const error = await rejection(chatApi.send(REPORT_ID, { message: 'نص' }));
    expect(error.status).toBe(500);
    expect(toChatSendError(error).kind).toBe('uncertain');
  });
});
