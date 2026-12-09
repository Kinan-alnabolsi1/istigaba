// S9 P0: chat endpoints (openapi.yaml listMyReportChatMessages, sendMyReportChatMessage). The shared
// Axios instance is spied on, so the exact method, URL, query and body of each call are checked.
// Responses are contract-shaped fixtures (test/chat-fixtures.ts), never Prism's generated values.
import { ApiError } from '@istigaba/api-client';
import { chatApi } from '../src/features/chat/api/chat.api';
import { api } from '../src/lib/api';
import { CHAT_REPORT_ID, chatMessage, chatPage, longMessage, thread } from './chat-fixtures';
import { apiError } from './fixtures';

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

beforeEach(() => {
  sent = [];
  jest.restoreAllMocks();
});

describe('FR-025 GET /me/reports/{reportId}/chat-messages', () => {
  it('FR-025 reads the chat of the report and returns the page as sent (oldest first)', async () => {
    const page = chatPage(thread);
    respond(200, page);

    await expect(chatApi.list(CHAT_REPORT_ID)).resolves.toEqual(page);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('get');
    expect(sent[0]?.url).toBe(`/me/reports/${CHAT_REPORT_ID}/chat-messages`);
    expect(sent[0]?.data).toBeUndefined();
  });

  it('FR-025 passes after_id, page and per_page as query parameters', async () => {
    respond(200, chatPage([]));

    await chatApi.list(CHAT_REPORT_ID, { after_id: 104, page: 2, per_page: 100 });

    expect(sent[0]?.params).toEqual({ after_id: 104, page: 2, per_page: 100 });
  });

  it('FR-025 an empty chat is a valid page', async () => {
    respond(200, chatPage([], { total: 0 }));

    await expect(chatApi.list(CHAT_REPORT_ID)).resolves.toEqual({
      data: [],
      meta: { page: 1, per_page: 100, total: 0 },
    });
  });

  it('FR-025 a report that is not the caller’s rejects with the normalized 404', async () => {
    fail(apiError(404, 'not_found'));

    const error = await chatApi.list(CHAT_REPORT_ID).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
  });
});

describe('FR-025 POST /me/reports/{reportId}/chat-messages', () => {
  it('FR-025 sends only { message } and returns the stored message (201)', async () => {
    const stored = chatMessage(105, { is_mine: true, message: 'شكراً' });
    respond(201, stored);

    await expect(chatApi.send(CHAT_REPORT_ID, { message: 'شكراً' })).resolves.toEqual(stored);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('post');
    expect(sent[0]?.url).toBe(`/me/reports/${CHAT_REPORT_ID}/chat-messages`);
    expect(sent[0]?.data).toEqual({ message: 'شكراً' });
  });

  it('FR-025 drops any extra field: the request schema has additionalProperties false', async () => {
    respond(201, chatMessage(105, { is_mine: true }));

    const body = { message: 'نص', is_anonymous: true } as unknown as { message: string };
    await chatApi.send(CHAT_REPORT_ID, body);

    expect(sent[0]?.data).toEqual({ message: 'نص' });
  });

  it('FR-025 sends no Idempotency-Key: the contract defines none for chat (S9-G7)', async () => {
    respond(201, chatMessage(105, { is_mine: true }));

    await chatApi.send(CHAT_REPORT_ID, { message: longMessage });

    const headers = (sent[0]?.headers ?? {}) as Record<string, unknown>;
    expect(headers['Idempotency-Key']).toBeUndefined();
    expect(sent[0]?.data).toEqual({ message: longMessage });
  });

  it.each([
    [409, 'report_closed'],
    [422, 'validation_failed'],
    [429, 'rate_limited'],
  ])('FR-025 NFR-011 a %i %s rejects with the normalized error', async (status, code) => {
    fail(apiError(status, code));

    const error = await chatApi.send(CHAT_REPORT_ID, { message: 'نص' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(code);
  });
});
