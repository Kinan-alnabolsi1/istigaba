// S9 P5: chat flows against the Prism mock of docs/api/openapi.yaml (FR-025, FR-009, FR-010, D-18,
// NFR-011, NFR-022). The real tracking and chat screens run on the in-memory stack of ./chat-router;
// the API modules are unchanged and the client points at Prism (real HTTP through Node's axios build,
// as in ai-flow.prism.test.tsx). Opt-in: start `pnpm mock:api`, then
//   PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest chat-flow.prism
//
// What this proves: every request the chat flows send (GET report, GET chat page 1, `after_id`
// catch-ups, POST `{ message }`) passes Prism's contract validation, and the documented answers
// (200, 201, 404, 409, 422, 429, 500) drive the screen as designed. What it does not prove: anything
// about Laravel or real ordering/`after_id` paging: Prism is stateless and answers every read with
// the `thread` example (ids 1 and 2, S9-G2). `report_closed` is the named 409 example (S9-G3).
import type * as ApiClient from '@istigaba/api-client';
import { resources } from '@istigaba/i18n';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { chatApi } from '../src/features/chat/api/chat.api';
import { CHAT_REPORT_ID } from './chat-fixtures';
import { ChatFlowScreens, pullToRefresh } from './chat-harness';
import { startAt } from './chat-router';
import { renderApp, resetAll, signInAs } from './fixtures';

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to Prism.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));
jest.mock('expo-router', () => require('./chat-router').routerMock);

/** Per-request `Prefer: code=…` rules and the log of every answered request. Read lazily. */
const mockPrism = {
  rules: [] as { method: string; path: RegExp; prefer: string }[],
  log: [] as string[],
};

interface AdapterConfig {
  method?: string;
  url?: string;
  params?: Record<string, unknown>;
  adapter?: unknown;
}
type Adapter = (config: AdapterConfig) => Promise<{ status: number }>;

jest.mock('../src/lib/api', () => {
  const actual = jest.requireActual<Record<string, unknown>>('../src/lib/api');
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  const axios = jest.requireActual<{
    getAdapter: (name: unknown) => Adapter;
    defaults: { adapter: unknown };
  }>('axios/dist/node/axios.cjs');
  const api = create({
    baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
    getAccessToken: () => 'prism-token',
    refresh: () => Promise.reject(new Error('not used')),
    getLanguage: () => 'ar',
  });
  const entry = ({ method, url, params }: AdapterConfig) => {
    const path = (url ?? '').split('?')[0] ?? '';
    const name = `${(method ?? 'get').toUpperCase()} ${path.replace(/[0-9a-f-]{36}/g, '{id}')}`;
    return params?.after_id !== undefined ? `${name}?after_id` : name;
  };
  api.http.interceptors.request.use((config) => {
    const method = (config.method ?? 'get').toUpperCase();
    const rule = mockPrism.rules.find((r) => r.method === method && r.path.test(config.url ?? ''));
    if (rule) config.headers.set('Prefer', rule.prefer);
    // Requests may run in parallel (report + thread), so each one logs its own answer from the
    // transport, before the client normalizes errors.
    const base = axios.getAdapter(config.adapter ?? axios.defaults.adapter);
    const logged: Adapter = async (request) => {
      try {
        const response = await base(request);
        mockPrism.log.push(`${entry(request)} ${response.status}`);
        return response;
      } catch (error) {
        const status = (error as { response?: { status?: number } }).response?.status ?? 0;
        mockPrism.log.push(`${entry(request)} ${status}`);
        throw error;
      }
    };
    config.adapter = logged as never;
    return config;
  });
  return { ...actual, api };
});

const ar = resources.ar;
const PRISM_URL = process.env.PRISM_URL;
const describeIfPrism = PRISM_URL ? describe : describe.skip;

const REPORT = 'GET /me/reports/{id}';
const PAGE = 'GET /me/reports/{id}/chat-messages';
const CATCH_UP = 'GET /me/reports/{id}/chat-messages?after_id';
const SEND = 'POST /me/reports/{id}/chat-messages';

const input = () => screen.getByTestId('chat-input');
const isSendDisabled = () =>
  screen.getByTestId('chat-send').props.accessibilityState?.disabled === true;

function prefer(method: string, path: RegExp, code: number, example?: string) {
  const named = example ? `, example=${example}` : '';
  mockPrism.rules.push({ method, path, prefer: `code=${code}${named}` });
}

async function openFromTracking() {
  startAt('/reports/[id]', { id: CHAT_REPORT_ID });
  await renderApp(<ChatFlowScreens />);
  await fireEvent.press(
    await screen.findByRole('button', { name: ar.mobile.chat.open }, { timeout: 10000 }),
  );
}

async function openWritable() {
  await openFromTracking();
  await screen.findByTestId('chat-list', {}, { timeout: 10000 });
  await waitFor(() => expect(input().props.editable).toBe(true), { timeout: 10000 });
}

async function write(text: string) {
  await fireEvent.changeText(input(), text);
  await fireEvent.press(screen.getByTestId('chat-send'));
}

describeIfPrism('Prism: chat flows (S9 P5)', () => {
  beforeEach(async () => {
    await resetAll();
    await signInAs('Citizen');
    mockPrism.rules = [];
    mockPrism.log = [];
  });

  it('FR-025 FR-010 FR-009 tracking → chat: report and page 1 are accepted (200); the header and banner come from getMyReport', async () => {
    await openWritable();

    expect(mockPrism.log).toEqual(expect.arrayContaining([`${REPORT} 200`, `${PAGE} 200`]));
    expect(screen.getByRole('header', { name: ar.mobile.chat.title })).toBeTruthy();
    // The contract's only getMyReport example is anonymous (S9-G8).
    expect(screen.getByText(ar.mobile.chat.anonymityBanner)).toBeTruthy();
  });

  it('FR-025 send: POST { message } → 201, the field clears, then the chat catches up (200)', async () => {
    await openWritable();
    mockPrism.log = [];

    await write('  رسالة إلى غرفة العمليات  ');

    await waitFor(() => expect(input().props.value).toBe(''), { timeout: 10000 });
    await waitFor(() => expect(mockPrism.log.length).toBeGreaterThanOrEqual(2), { timeout: 10000 });
    expect(mockPrism.log[0]).toBe(`${SEND} 201`);
    // The stored placeholder belongs to another report_id, so the thread reloads from page 1 or
    // catches up; either way the request is accepted.
    expect(mockPrism.log[1]).toMatch(/^GET \/me\/reports\/\{id\}\/chat-messages(\?after_id)? 200$/);
  });

  it('FR-025 pull to refresh sends a request Prism accepts (200)', async () => {
    await openWritable();
    mockPrism.log = [];

    await pullToRefresh();

    // The thread and the report are fetched together (a report closed meanwhile turns sending off).
    await waitFor(() => expect(mockPrism.log).toHaveLength(2), { timeout: 10000 });
    expect([...mockPrism.log].sort()).toEqual([
      `${REPORT} 200`,
      expect.stringMatching(/^GET \/me\/reports\/\{id\}\/chat-messages(\?after_id)? 200$/),
    ]);
  });

  it('FR-025 422 from the contract: a validation message under the composer, the text kept, nothing resent', async () => {
    await openWritable();
    prefer('POST', /chat-messages/, 422);
    mockPrism.log = [];

    await write('نص');

    expect(await screen.findByTestId('chat-composer-status', {}, { timeout: 10000 })).toBeTruthy();
    expect(input().props.value).toBe('نص');
    expect(mockPrism.log).toEqual([`${SEND} 422`]);
  });

  it('FR-025 NFR-011 429 from the contract (Retry-After: 0): the rate-limit message, no cooldown, no automatic resend', async () => {
    await openWritable();
    prefer('POST', /chat-messages/, 429);
    mockPrism.log = [];

    await write('نص');

    const status = await screen.findByTestId('chat-composer-status', {}, { timeout: 10000 });
    // The contract's example has `Retry-After: 0`: no wait to name, so the plain message (with a
    // positive Retry-After the wait would be named).
    const [before, after] = ar.mobile.errors.rateLimitedRetry.split('{{seconds}}');
    const text = String(status.props.children);
    expect(
      text === ar.errors.rate_limited ||
        (text.startsWith(before ?? '') && text.endsWith(after ?? '')),
    ).toBe(true);
    expect(input().props.value).toBe('نص');
    expect(isSendDisabled()).toBe(false);
    expect(mockPrism.log).toEqual([`${SEND} 429`]);
  });

  it('FR-025 S9-G2 the `thread` example is shown: the citizen first, then the operations room', async () => {
    // Opened by its own link: tracking would use the id of Prism's report example, and messages of
    // another report are dropped.
    startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
    await renderApp(<ChatFlowScreens />);
    expect(await screen.findByTestId('chat-message-1', {}, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByTestId('chat-message-2')).toBeTruthy();
    expect(screen.getByText('هل المدخل مفتوح؟')).toBeTruthy();
  });

  it('FR-025 D-18 S9-G3 409 `report_closed`: the closed notice, the composer off, the text kept', async () => {
    await openWritable();
    prefer('POST', /chat-messages/, 409, 'reportClosed');

    await write('نص');

    expect(await screen.findByText(ar.mobile.chat.closed, {}, { timeout: 10000 })).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe('نص');
  });

  it('FR-025 a generic 409 is not a closed report: shown as an error, the composer stays', async () => {
    await openWritable();
    prefer('POST', /chat-messages/, 409);
    mockPrism.log = [];

    await write('نص');

    expect(
      await screen.findByText(ar.errors.invalid_state_transition, {}, { timeout: 10000 }),
    ).toBeTruthy();
    expect(screen.queryByText(ar.mobile.chat.closed)).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(mockPrism.log).toEqual([`${SEND} 409`]);
  });

  it('FR-025 Q3 500 from the contract is uncertain: the chat catches up first, the text stays, nothing is resent', async () => {
    await openWritable();
    prefer('POST', /chat-messages/, 500);
    mockPrism.log = [];

    await write('هل وصلت؟');

    expect(await screen.findByText(ar.mobile.chat.uncertain, {}, { timeout: 10000 })).toBeTruthy();
    expect(input().props.value).toBe('هل وصلت؟');
    expect(mockPrism.log[0]).toBe(`${SEND} 500`);
    expect(mockPrism.log.slice(1)).toEqual([
      expect.stringMatching(/^GET \/me\/reports\/\{id\}\/chat-messages(\?after_id)? 200$/),
    ]);
    expect(mockPrism.log.filter((line) => line.startsWith('POST'))).toHaveLength(1);
    expect(isSendDisabled()).toBe(false);
  });

  it('FR-025 404 on the chat reads "not found" (no retry)', async () => {
    prefer('GET', /chat-messages/, 404);
    await openFromTracking();

    expect(await screen.findByText(ar.mobile.chat.notFound, {}, { timeout: 10000 })).toBeTruthy();
    expect(mockPrism.log.filter((line) => line.startsWith(PAGE))).toEqual([`${PAGE} 404`]);
  });

  it('FR-025 the catch-up request shape (after_id) is accepted by the contract', async () => {
    await openWritable();
    // Prism's placeholder thread is filtered out, so there is no newest id to catch up from; the
    // after_id request is sent directly through the chat API module instead.
    mockPrism.log = [];
    await chatApi.list(CHAT_REPORT_ID, { after_id: 104, page: 1, per_page: 100 });
    expect(mockPrism.log).toEqual([`${CATCH_UP} 200`]);
  });
});
