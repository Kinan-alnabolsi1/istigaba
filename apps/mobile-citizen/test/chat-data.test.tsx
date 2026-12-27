// S9 P1: the chat data layer (plan §7 P1). `chatApi` and `myReportsApi` are replaced; the hooks run
// against the app's real providers (TanStack Query in memory). Fixtures follow the contract
// (test/chat-fixtures.ts). What this proves: loading, pagination, `after_id` catch-up, merging by id
// and the send outcomes. What it does not prove: the real server's ordering and `after_id` paging
// (S9-G4) — there is no chat backend yet (S9-G1).
import type { Schema } from '@istigaba/api-types';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useQueryClient } from '@tanstack/react-query';
import { AppProviders } from '../src/components/AppProviders';
import { chatApi, type ChatPage } from '../src/features/chat/api/chat.api';
import { chatKeys } from '../src/features/chat/hooks/chatKeys';
import {
  CHAT_PAGE_SIZE,
  MAX_CATCH_UP_PAGES,
  useChatMessages,
} from '../src/features/chat/hooks/useChatMessages';
import { useChatReport } from '../src/features/chat/hooks/useChatReport';
import { useSendChatMessage } from '../src/features/chat/hooks/useSendChatMessage';
import { myReportsApi } from '../src/features/my-reports/api/myReports.api';
import { CHAT_REPORT_ID, chatMessage, chatPage, thread } from './chat-fixtures';
import { deferred } from './chat-harness';
import { apiError, resetAll, signInAs } from './fixtures';

// The hooks read my-reports through its public index, which also exports its screens; their router
// is not used here.
jest.mock('expo-router', () => ({ useRouter: jest.fn(), useLocalSearchParams: () => ({}) }));

type Query = Parameters<typeof chatApi.list>[1];
type Report = Schema<'CitizenReport'>;

const ids = (messages: { id: number }[]) => messages.map((m) => m.id);
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => chatMessage(from + i));

function report(extra: Partial<Report> = {}): Report {
  return {
    id: CHAT_REPORT_ID,
    source: 'manual',
    report_type: { id: 4, name: 'نشاط مشبوه', category: 'أمن' },
    is_anonymous: true,
    status: 'under_review',
    location_text: 'المزة',
    created_at: '2026-12-09T18:00:00Z',
    description: 'شخص يحاول فتح أبواب السيارات.',
    severity: 'medium',
    location: null,
    timeline: [],
    attachments: [],
    ...extra,
  } as Report;
}

let listSpy: jest.SpyInstance<Promise<ChatPage>, [string, Query?]>;
let sendSpy: jest.SpyInstance;

/** Answers each list call with the next handler's page. */
function listReturns(...pages: (ChatPage | Error)[]) {
  for (const page of pages) {
    if (page instanceof Error) listSpy.mockRejectedValueOnce(page);
    else listSpy.mockResolvedValueOnce(page);
  }
}

const queries = () => listSpy.mock.calls.map(([, query]) => query);

function useChat(reportId: string | undefined = CHAT_REPORT_ID) {
  return {
    chat: useChatMessages(reportId),
    send: useSendChatMessage(reportId ?? ''),
    report: useChatReport(reportId),
    client: useQueryClient(),
  };
}

async function renderChat(reportId?: string) {
  return renderHook(() => useChat(reportId), { wrapper: AppProviders });
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  listSpy = jest.spyOn(chatApi, 'list');
  sendSpy = jest.spyOn(chatApi, 'send');
  jest.spyOn(myReportsApi, 'get').mockResolvedValue(report());
});

describe('FR-025 loading the chat', () => {
  it('FR-025 loads page 1 at 100 per page and shows the messages oldest first', async () => {
    listReturns(chatPage([...thread].reverse()));
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    expect(ids(result.current.chat.messages)).toEqual([101, 102, 103, 104]);
    expect(queries()).toEqual([{ page: 1, per_page: CHAT_PAGE_SIZE }]);
    expect(result.current.chat.hasOlder).toBe(false);
  });

  it('FR-025 an empty chat is an empty list, not an error', async () => {
    listReturns(chatPage([], { total: 0 }));
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    expect(result.current.chat.messages).toEqual([]);
    expect(result.current.chat.query.isError).toBe(false);
  });

  it('FR-025 more than one page opens on the newest page, older pages load on request', async () => {
    listReturns(
      chatPage(range(1, 100), { total: 250 }),
      chatPage(range(201, 250), { page: 3, total: 250 }),
      chatPage(range(101, 200), { page: 2, total: 250 }),
      chatPage(range(1, 100), { page: 1, total: 250 }),
    );
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    expect(ids(result.current.chat.messages)).toEqual(ids(range(201, 250)));
    expect(result.current.chat.hasOlder).toBe(true);

    await act(() => result.current.chat.loadOlder());
    expect(ids(result.current.chat.messages)).toEqual(ids(range(101, 250)));
    expect(result.current.chat.hasOlder).toBe(true);

    await act(() => result.current.chat.loadOlder());
    expect(ids(result.current.chat.messages)).toEqual(ids(range(1, 250)));
    expect(result.current.chat.hasOlder).toBe(false);

    expect(queries()).toEqual([
      { page: 1, per_page: 100 },
      { page: 3, per_page: 100 },
      { page: 2, per_page: 100 },
      { page: 1, per_page: 100 },
    ]);
    // Nothing older: another call sends nothing.
    await act(() => result.current.chat.loadOlder());
    expect(listSpy).toHaveBeenCalledTimes(4);
  });

  it('FR-025 two loadOlder calls at once send one request', async () => {
    listReturns(
      chatPage(range(1, 100), { total: 150 }),
      chatPage(range(101, 150), { page: 2, total: 150 }),
    );
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    let resolveOlder: (page: ChatPage) => void = () => {};
    listSpy.mockImplementationOnce(() => new Promise((resolve) => (resolveOlder = resolve)));
    await act(async () => {
      void result.current.chat.loadOlder();
      void result.current.chat.loadOlder();
    });
    expect(result.current.chat.isLoadingOlder).toBe(true);
    await act(async () => resolveOlder(chatPage(range(1, 100), { total: 150 })));

    expect(listSpy).toHaveBeenCalledTimes(3);
    expect(ids(result.current.chat.messages)).toEqual(ids(range(1, 150)));
    expect(result.current.chat.isLoadingOlder).toBe(false);
  });

  it('FR-025 a failed older page keeps the messages shown and reports the error', async () => {
    listReturns(
      chatPage(range(1, 100), { total: 150 }),
      chatPage(range(101, 150), { page: 2, total: 150 }),
      apiError(0, 'network_error'),
    );
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    await act(() => result.current.chat.loadOlder());

    expect(ids(result.current.chat.messages)).toEqual(ids(range(101, 150)));
    expect(result.current.chat.olderError).toBeTruthy();
    expect(result.current.chat.hasOlder).toBe(true);
  });

  it('FR-025 404 is "not found" and is not retried', async () => {
    listSpy.mockRejectedValue(apiError(404, 'not_found'));
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isError).toBe(true));
    expect(result.current.chat.isNotFound).toBe(true);
    expect(listSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    [403, 'forbidden'],
    [400, 'malformed_request'],
  ])('FR-025 NFR-007 a %i is not retried', async (status, code) => {
    listSpy.mockRejectedValue(apiError(status, code));
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isError).toBe(true));
    expect(result.current.chat.isNotFound).toBe(false);
    expect(listSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-025 a 500 is tried once more and then shown as an error', async () => {
    listSpy.mockRejectedValue(apiError(500, 'internal_error'));
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isError).toBe(true), { timeout: 5000 });
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('FR-025 sends no request without a report id', async () => {
    const { result } = await renderChat('');
    expect(result.current.chat.query.fetchStatus).toBe('idle');
    expect(listSpy).not.toHaveBeenCalled();
  });

  it('FR-025 drops a message whose report_id is another report (defensive)', async () => {
    listReturns(
      chatPage([
        chatMessage(1),
        chatMessage(2, { report_id: '00000000-0000-4000-8000-0000000000aa' }),
      ]),
    );
    const { result } = await renderChat();

    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    expect(ids(result.current.chat.messages)).toEqual([1]);
  });
});

describe('FR-025 catching up with after_id', () => {
  it('FR-025 a refetch asks only for messages after the greatest id and merges without duplicates', async () => {
    listReturns(
      chatPage([chatMessage(101), chatMessage(102)]),
      chatPage([chatMessage(102), chatMessage(103)]),
    );
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    await act(async () => {
      await result.current.chat.query.refetch();
    });

    expect(queries()[1]).toEqual({ after_id: 102, page: 1, per_page: CHAT_PAGE_SIZE });
    await waitFor(() => expect(ids(result.current.chat.messages)).toEqual([101, 102, 103]));
  });

  it('FR-025 keeps asking from the newest id while full pages come back', async () => {
    listReturns(chatPage([chatMessage(1)]), chatPage(range(2, 101)), chatPage(range(102, 120)));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    await act(async () => {
      await result.current.chat.query.refetch();
    });

    expect(queries().slice(1)).toEqual([
      { after_id: 1, page: 1, per_page: 100 },
      { after_id: 101, page: 1, per_page: 100 },
    ]);
    await waitFor(() => expect(ids(result.current.chat.messages)).toEqual(ids(range(1, 120))));
  });

  it(`FR-025 stops after ${MAX_CATCH_UP_PAGES} requests or when a page brings nothing newer`, async () => {
    listReturns(chatPage([chatMessage(500)]));
    // A server that ignores after_id answers the same full page every time.
    listSpy.mockResolvedValue(chatPage(range(401, 500)));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    await act(async () => {
      await result.current.chat.query.refetch();
    });

    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(listSpy.mock.calls.length - 1).toBeLessThanOrEqual(MAX_CATCH_UP_PAGES);
    // The page is still merged once (TanStack delivers the new data on its next tick).
    await waitFor(() => expect(ids(result.current.chat.messages)).toEqual(ids(range(401, 500))));
  });

  it('FR-025 a failed catch-up keeps the messages already shown', async () => {
    listReturns(chatPage(thread), apiError(0, 'network_error'), apiError(0, 'network_error'));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    await act(async () => {
      await result.current.chat.query.refetch();
    });

    await waitFor(() => expect(result.current.chat.query.isError).toBe(true), { timeout: 5000 });
    expect(ids(result.current.chat.messages)).toEqual([101, 102, 103, 104]);
  });

  it('FR-025 a catch-up keeps older pages loaded meanwhile', async () => {
    listReturns(
      chatPage(range(1, 100), { total: 150 }),
      chatPage(range(101, 150), { page: 2, total: 150 }),
      chatPage(range(1, 100), { total: 151 }),
      chatPage([chatMessage(151)]),
    );
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    await act(() => result.current.chat.loadOlder());

    await act(async () => {
      await result.current.chat.query.refetch();
    });

    expect(queries()[3]).toEqual({ after_id: 150, page: 1, per_page: 100 });
    await waitFor(() => expect(ids(result.current.chat.messages)).toEqual(ids(range(1, 151))));
    expect(result.current.chat.hasOlder).toBe(false);
  });

  it('FR-025 S9-G4 GET 40, 41 missed, own POST 42: the next GET is after 40 and brings 41 and 42 once each', async () => {
    listReturns(chatPage([chatMessage(40)]));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.report.canSend).toBe(true));
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    const own = chatMessage(42, { is_mine: true, message: 'وصلت' });
    sendSpy.mockResolvedValueOnce(own);
    // The first read after the send fails: the cursor has not moved for the next one either.
    listReturns(
      apiError(400, 'malformed_request'),
      chatPage([chatMessage(41, { is_mine: false }), own]),
    );

    await act(async () => result.current.send.send('وصلت'));
    await waitFor(() => expect(result.current.chat.refreshFailed).toBe(true));
    expect(ids(result.current.chat.messages)).toEqual([40, 42]);
    await act(() => result.current.chat.refresh());

    expect(
      queries()
        .slice(1)
        .map((q) => q?.after_id),
    ).toEqual([40, 40]);
    await waitFor(() => expect(ids(result.current.chat.messages)).toEqual([40, 41, 42]));
  });

  it.each([403, 404])(
    'FR-025 NFR-007 S9-G6 a %i on catch-up clears the messages from memory',
    async (status) => {
      listReturns(chatPage(thread), apiError(status, status === 403 ? 'forbidden' : 'not_found'));
      const { result } = await renderChat();
      await waitFor(() => expect(result.current.chat.messages).toHaveLength(4));

      await act(() => result.current.chat.refresh());

      await waitFor(() => expect(result.current.chat.accessLost).toBe(true));
      expect(result.current.chat.messages).toEqual([]);
      expect(result.current.client.getQueryData(chatKeys.thread(CHAT_REPORT_ID))).toBeUndefined();
    },
  );

  it('FR-025 NFR-011 a 429 on a read is not retried on its own', async () => {
    listReturns(chatPage(thread), apiError(429, 'rate_limited'));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));
    await act(() => result.current.chat.refresh());
    await waitFor(() => expect(result.current.chat.refreshFailed).toBe(true));
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('FR-025 Q1 no timer: the thread query has no refetch interval', async () => {
    listReturns(chatPage(thread));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.chat.query.isSuccess).toBe(true));

    const cached = result.current.client
      .getQueryCache()
      .find({ queryKey: chatKeys.thread(CHAT_REPORT_ID) });
    const options = cached?.observers[0]?.options as { refetchInterval?: unknown } | undefined;
    expect(options?.refetchInterval).toBeUndefined();
  });
});

describe('FR-025 sending a message', () => {
  async function loaded() {
    listReturns(chatPage(thread));
    const view = await renderChat();
    await waitFor(() => expect(view.result.current.chat.query.isSuccess).toBe(true));
    await waitFor(() => expect(view.result.current.report.canSend).toBe(true));
    return view;
  }

  it('FR-025 201 adds the returned message once, then catches up after it', async () => {
    const { result } = await loaded();
    const stored = chatMessage(105, { is_mine: true, message: 'شكراً' });
    sendSpy.mockResolvedValueOnce(stored);
    // The catch-up returns the sent message again and a reply from the operations room.
    listReturns(chatPage([stored, chatMessage(106, { is_mine: false })]));

    await act(async () => result.current.send.send('  شكراً  '));

    await waitFor(() =>
      expect(ids(result.current.chat.messages)).toEqual([101, 102, 103, 104, 105, 106]),
    );
    expect(sendSpy).toHaveBeenCalledWith(CHAT_REPORT_ID, { message: 'شكراً' });
    // S9-G4: the POST does not advance the cursor, so a message missed before it still arrives.
    expect(queries()[1]).toEqual({ after_id: 104, page: 1, per_page: 100 });
    expect(result.current.send.failure).toBeNull();
  });

  it('FR-025 Q4 a message of spaces only sends nothing and is a validation failure', async () => {
    const { result } = await loaded();

    await act(async () => result.current.send.send('   '));

    await waitFor(() => expect(result.current.send.failure?.kind).toBe('validation'));
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('FR-025 a 4001-character message sends nothing', async () => {
    const { result } = await loaded();

    await act(async () => result.current.send.send('ب'.repeat(4001)));

    await waitFor(() => expect(result.current.send.failure?.kind).toBe('validation'));
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('FR-025 D-18 409 report_closed refetches the report, so sending turns off', async () => {
    const { result } = await loaded();
    sendSpy.mockRejectedValueOnce(apiError(409, 'report_closed'));
    (myReportsApi.get as jest.Mock).mockResolvedValue(report({ status: 'closed' }));

    await act(async () => result.current.send.send('هل من جديد؟'));

    await waitFor(() => expect(result.current.send.failure?.kind).toBe('closed'));
    expect(result.current.report.isClosed).toBe(true);
    expect(result.current.report.canSend).toBe(false);
    // The chat stays readable.
    expect(ids(result.current.chat.messages)).toEqual([101, 102, 103, 104]);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-025 NFR-011 429 sets a cooldown from Retry-After and is not retried', async () => {
    const { result } = await loaded();
    const before = Date.now();
    sendSpy.mockRejectedValueOnce(
      Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 30 }),
    );

    await act(async () => result.current.send.send('نص'));

    await waitFor(() => expect(result.current.send.failure?.kind).toBe('rate_limited'));
    expect(result.current.send.cooldownUntil).toBeGreaterThanOrEqual(before + 30_000);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-025 Q3 no connection: never resent, the thread catches up before sending is allowed again', async () => {
    const { result } = await loaded();
    sendSpy.mockRejectedValueOnce(apiError(0, 'network_error'));
    let resolveCatchUp: (page: ChatPage) => void = () => {};
    listSpy.mockImplementationOnce(() => new Promise((resolve) => (resolveCatchUp = resolve)));

    await act(async () => result.current.send.send('هل وصلت رسالتي؟'));

    // Still busy while the catch-up runs: the composer cannot send again yet. (TanStack notifies
    // observers on its next tick, so the pending state is awaited, not read synchronously.)
    await waitFor(() => expect(queries()[1]).toEqual({ after_id: 104, page: 1, per_page: 100 }));
    await waitFor(() => expect(result.current.send.isSending).toBe(true));

    // Nothing of the citizen's came back: the outcome stays uncertain and nothing is resent.
    await act(async () => resolveCatchUp(chatPage([chatMessage(105, { is_mine: false })])));
    await waitFor(() => expect(result.current.send.isSending).toBe(false));
    expect(result.current.send.failure?.kind).toBe('uncertain');
    expect(ids(result.current.chat.messages)).toEqual([101, 102, 103, 104, 105]);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-025 Q3 no connection but stored: the catch-up finds the same text from the citizen, so the send is done (no duplicate)', async () => {
    const { result } = await loaded();
    sendSpy.mockRejectedValueOnce(apiError(0, 'network_error'));
    listReturns(chatPage([chatMessage(105, { is_mine: true, message: 'هل وصلت رسالتي؟' })]));

    await act(async () => result.current.send.send('  هل وصلت رسالتي؟ '));

    await waitFor(() => expect(result.current.send.isSending).toBe(false));
    expect(result.current.send.failure).toBeNull();
    expect(ids(result.current.chat.messages)).toEqual([101, 102, 103, 104, 105]);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-025 Q3 an older message of the citizen with the same text does not count as stored', async () => {
    const { result } = await loaded();
    // 104 is the citizen's and already known before the send.
    const known = result.current.chat.messages.find((m) => m.id === 104);
    sendSpy.mockRejectedValueOnce(apiError(0, 'network_error'));
    listReturns(chatPage([]));

    await act(async () => result.current.send.send(known?.message ?? ''));

    await waitFor(() => expect(result.current.send.failure?.kind).toBe('uncertain'));
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it.each([500, 503])(
    'FR-025 Q3 a %i is uncertain and never resent automatically',
    async (status) => {
      const { result } = await loaded();
      sendSpy.mockRejectedValueOnce(apiError(status, 'internal_error'));
      listReturns(chatPage([]));

      await act(async () => result.current.send.send('نص'));

      await waitFor(() => expect(result.current.send.failure?.kind).toBe('uncertain'));
      expect(sendSpy).toHaveBeenCalledTimes(1);
    },
  );

  it('FR-025 422 from the server keeps its field message', async () => {
    const { result } = await loaded();
    sendSpy.mockRejectedValueOnce(
      apiError(422, 'validation_failed', { errors: { message: ['الرسالة غير صالحة.'] } }),
    );

    await act(async () => result.current.send.send('نص'));

    await waitFor(() => expect(result.current.send.failure?.kind).toBe('validation'));
    expect(result.current.send.failure?.fieldError).toEqual({ text: 'الرسالة غير صالحة.' });
  });
});

describe('FR-025 NFR-007 S9-G6 access denied outside a forward read', () => {
  const denial = (status: number) => apiError(status, status === 403 ? 'forbidden' : 'not_found');
  type View = Awaited<ReturnType<typeof renderChat>>;

  /** Two pages, the newest shown: 101 only, with an older page to load. */
  async function twoPages() {
    listReturns(
      chatPage(range(1, 100), { total: 101 }),
      chatPage(range(101, 101), { page: 2, total: 101 }),
    );
    const view = await renderChat();
    await waitFor(() => expect(view.result.current.chat.query.isSuccess).toBe(true));
    expect(ids(view.result.current.chat.messages)).toEqual([101]);
    return view;
  }

  function expectCleared({ result }: View) {
    expect([result.current.chat.accessLost, result.current.chat.messages]).toEqual([true, []]);
    expect(result.current.client.getQueryData(chatKeys.thread(CHAT_REPORT_ID))).toBeUndefined();
  }

  it.each([403, 404])('FR-025 G6 an older page returning %i clears chat access', async (status) => {
    const view = await twoPages();
    listReturns(denial(status));

    await act(() => view.result.current.chat.loadOlder());

    expectCleared(view);
    expect(view.result.current.chat.isLoadingOlder).toBe(false);
    expect(listSpy).toHaveBeenCalledTimes(3);
  });

  it.each([403, 404])('FR-025 G6 a send returning %i clears chat access', async (status) => {
    listReturns(chatPage(thread));
    const view = await renderChat();
    await waitFor(() => expect(view.result.current.chat.query.isSuccess).toBe(true));
    sendSpy.mockRejectedValueOnce(denial(status));

    await act(async () => view.result.current.send.send('نص'));

    await waitFor(() => expect(view.result.current.send.failure).not.toBeNull());
    expectCleared(view);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(listSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an older page', (view: View) => view.result.current.chat.loadOlder()],
    ['a send', async (view: View) => view.result.current.send.send('نص')],
  ])(
    'FR-025 G6 a forward read answered after %s was denied brings nothing back',
    async (_name, ask) => {
      const view = await twoPages();
      const read = deferred<ChatPage>();
      listSpy.mockImplementationOnce(() => read.promise);
      await act(async () => void view.result.current.chat.refresh());
      listReturns(denial(403));
      sendSpy.mockRejectedValueOnce(denial(403));

      await act(async () => void (await ask(view)));
      await waitFor(() => expect(view.result.current.chat.accessLost).toBe(true));
      const requests = listSpy.mock.calls.length;
      // A full page: an uncancelled read would also ask for the next one.
      await act(async () => read.resolve(chatPage(range(102, 201))));

      expectCleared(view);
      expect(listSpy).toHaveBeenCalledTimes(requests);
    },
  );

  it('FR-025 G6 an older page and a send answered after a denied read bring nothing back', async () => {
    const view = await twoPages();
    const older = deferred<ChatPage>();
    const stored = deferred<ReturnType<typeof chatMessage>>();
    listSpy.mockImplementationOnce(() => older.promise);
    sendSpy.mockImplementationOnce(() => stored.promise);
    await act(async () => {
      void view.result.current.chat.loadOlder();
      view.result.current.send.send('نص');
    });
    listReturns(denial(404));
    await act(() => view.result.current.chat.refresh());
    await waitFor(() => expect(view.result.current.chat.accessLost).toBe(true));

    await act(async () => older.resolve(chatPage(range(1, 100), { total: 101 })));
    await act(async () => stored.resolve(chatMessage(102, { is_mine: true, message: 'نص' })));

    await waitFor(() => expect(view.result.current.send.isSending).toBe(false));
    expectCleared(view);
    expect(listSpy).toHaveBeenCalledTimes(4);
  });

  it('FR-025 G6 a denial of an earlier session leaves the thread of the next one alone', async () => {
    const view = await twoPages();
    let denyOlder: (reason: unknown) => void = () => {};
    listSpy.mockImplementationOnce(() => new Promise((_, reject) => (denyOlder = reject)));
    let done: Promise<void> = Promise.resolve();
    await act(async () => void (done = view.result.current.chat.loadOlder()));

    // Session end drops the cache (clearCacheOnSignOut); the next session reads its own thread.
    const { client } = view.result.current;
    const key = chatKeys.thread(CHAT_REPORT_ID);
    client.removeQueries();
    const next = { messages: thread, oldestPage: 1, cursor: 104 };
    client.setQueryData(key, next);
    await act(async () => {
      denyOlder(denial(403));
      await done;
    });

    expect(client.getQueryData(key)).toEqual(next);
  });

  it('FR-025 G6 access stays lost until a read succeeds again', async () => {
    const view = await twoPages();
    listReturns(denial(403));
    await act(() => view.result.current.chat.loadOlder());
    const read = deferred<ChatPage>();
    listSpy.mockImplementationOnce(() => read.promise);

    await act(async () => void view.result.current.chat.refresh());
    await waitFor(() => expect(view.result.current.chat.query.isPending).toBe(true));
    expect(view.result.current.chat.accessLost).toBe(true);

    await act(async () => read.resolve(chatPage(thread)));
    await waitFor(() => expect(view.result.current.chat.accessLost).toBe(false));
    expect(ids(view.result.current.chat.messages)).toEqual([101, 102, 103, 104]);
  });
});

describe('FR-025 NFR-011 S9-G5 one delayed retry for a signal', () => {
  const limited = (retryAfterSeconds?: number) =>
    Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds });
  const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

  async function loaded() {
    listReturns(chatPage(thread));
    const view = await renderChat();
    await waitFor(() => expect(view.result.current.chat.query.isSuccess).toBe(true));
    jest.useFakeTimers();
    return view;
  }
  const hint = (view: Awaited<ReturnType<typeof loaded>>) =>
    act(async () => void view.result.current.chat.catchUp());

  afterEach(() => jest.useRealTimers());

  it('FR-025 G5 stops after one Retry-After for one hint, however long the 429 lasts', async () => {
    const view = await loaded();
    listSpy.mockRejectedValue(limited(1));

    await hint(view);
    expect(listSpy).toHaveBeenCalledTimes(2);
    await advance(999);
    expect(listSpy).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(listSpy).toHaveBeenCalledTimes(3);
    await advance(60_000);
    expect(listSpy).toHaveBeenCalledTimes(3);
    expect(ids(view.result.current.chat.messages)).toEqual([101, 102, 103, 104]);
  });

  it('FR-025 G5 hints during the wait share the one retry', async () => {
    const view = await loaded();
    listSpy.mockRejectedValue(limited(1));

    await hint(view);
    await advance(500);
    await hint(view);
    await hint(view);
    await advance(60_000);

    expect(listSpy).toHaveBeenCalledTimes(3);
  });

  it('FR-025 G5 a hint after the retry was used starts again and brings the message', async () => {
    const view = await loaded();
    listSpy.mockRejectedValue(limited(1));
    await hint(view);
    await advance(60_000);
    expect(listSpy).toHaveBeenCalledTimes(3);

    listReturns(limited(1), chatPage([chatMessage(105)]));
    await hint(view);
    await advance(1_000);
    await waitFor(() =>
      expect(ids(view.result.current.chat.messages)).toEqual([101, 102, 103, 104, 105]),
    );

    expect(listSpy).toHaveBeenCalledTimes(5);
    // The refused reads did not move the cursor.
    expect(queries().at(-1)).toEqual({ after_id: 104, page: 1, per_page: 100 });
  });

  it('FR-025 G5 a hint during a read that gets a 429 waits for Retry-After too', async () => {
    const view = await loaded();
    const read = deferred<ChatPage>();
    listSpy.mockImplementationOnce(() => read.promise);
    listSpy.mockRejectedValue(limited(1));
    await hint(view);
    await hint(view);

    await act(async () => read.reject(limited(1)));
    expect(listSpy).toHaveBeenCalledTimes(2);
    await advance(60_000);
    expect(listSpy).toHaveBeenCalledTimes(3);
  });

  it('FR-025 G5 a 429 without Retry-After is not retried', async () => {
    const view = await loaded();
    listSpy.mockRejectedValue(limited());
    await hint(view);
    await advance(60_000);
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('FR-025 G5 closing the chat cancels the waiting retry', async () => {
    const view = await loaded();
    listSpy.mockRejectedValue(limited(1));
    await hint(view);
    await view.unmount();
    await advance(60_000);
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('FR-025 G5 G6 losing access cancels the waiting retry', async () => {
    const view = await loaded();
    listReturns(limited(1));
    await hint(view);
    sendSpy.mockRejectedValueOnce(apiError(403, 'forbidden'));
    await act(async () => view.result.current.send.send('نص'));
    await advance(60_000);

    expect(listSpy).toHaveBeenCalledTimes(2);
    expect(view.result.current.chat.accessLost).toBe(true);
    expect(view.result.current.chat.messages).toEqual([]);
  });
});

describe('FR-025 FR-009 the chat report', () => {
  it('FR-025 canSend is false until the report loads and for a closed report only', async () => {
    let resolveReport: (value: Report) => void = () => {};
    (myReportsApi.get as jest.Mock).mockImplementationOnce(
      () => new Promise((resolve) => (resolveReport = resolve)),
    );
    listReturns(chatPage(thread));
    const { result } = await renderChat();
    expect(result.current.report.canSend).toBe(false);

    await act(async () => resolveReport(report({ status: 'mission_completed' })));
    await waitFor(() => expect(result.current.report.canSend).toBe(true));
    expect(result.current.report.isClosed).toBe(false);
  });

  it('FR-025 FR-009 exposes is_anonymous from getMyReport for the banner', async () => {
    listReturns(chatPage(thread));
    const { result } = await renderChat();
    await waitFor(() => expect(result.current.report.report.data?.is_anonymous).toBe(true));
  });
});
