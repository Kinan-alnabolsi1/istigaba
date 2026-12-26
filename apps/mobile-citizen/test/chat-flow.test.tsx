// S9 P5: full chat flows on Jest (FR-025, FR-009, FR-010, FR-006, D-18, NFR-011, NFR-022). The real
// tracking, "SOS sent" and chat screens run one after another on the in-memory stack of
// ./chat-router, in one provider and one query cache, as in the app; covered screens stay mounted
// and lose focus. Only the API modules are spied, and AppState is replaced so the app can go to
// the background and back. What this proves: each flow end to end on the client — entry, first
// load, order, `after_id` catch-up, sending, pages, the error outcomes and the lifecycle triggers.
// What it does not prove: anything about the server (there is no chat backend yet, S9-G1; Real API
// is deferred) or live delivery (P4-RT, deferred to Track A).
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import type { ChatMessage, ChatPage } from '../src/features/chat/api/chat.api';
import { CHAT_PAGE_SIZE } from '../src/features/chat/hooks/useChatMessages';
import { useLanguageStore } from '../src/stores/language.store';
import { CHAT_REPORT_ID, chatMessage, chatPage, longMessage } from './chat-fixtures';
import {
  captureAppState,
  ChatFlowScreens,
  chatReport,
  deferred,
  emitAppState,
  isPullRefreshing,
  listQueries,
  localAt,
  mine,
  pullToRefresh,
  reply,
  spyChatApis,
  todayThread,
  type ChatSpies,
} from './chat-harness';
import { currentRoute, navCalls, router, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const ar = resources.ar;
const en = resources.en;
const SOS_ID = '5e2a91c7-1111-4222-8333-444455556666';
const after = (id: number) => ({ after_id: id, page: 1, per_page: CHAT_PAGE_SIZE });

let spies: ChatSpies;

const input = () => screen.getByTestId('chat-input');
const sendButton = () => screen.getByTestId('chat-send');
const isSendDisabled = () => sendButton().props.accessibilityState?.disabled === true;
const renderedIds = () =>
  screen
    .getAllByTestId(/^chat-message-\d+$/)
    .map((node) => Number(String(node.props.testID).replace('chat-message-', '')));

/** Tracking (design 05) → "Chat with the operations room" → the chat, loaded and writable. */
async function openFromTracking(language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  startAt('/reports/[id]', { id: CHAT_REPORT_ID });
  await renderApp(<ChatFlowScreens />);
  const strings = language === 'ar' ? ar : en;
  await fireEvent.press(await screen.findByRole('button', { name: strings.mobile.chat.open }));
  await screen.findByTestId('chat-list');
}

async function waitWritable() {
  await waitFor(() => expect(input().props.editable).toBe(true));
}

async function write(text: string) {
  await fireEvent.changeText(input(), text);
  await fireEvent.press(sendButton());
}

async function toBackgroundAndBack() {
  await act(async () => emitAppState('background'));
  await act(async () => emitAppState('active'));
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  captureAppState();
  spies = spyChatApis();
  spies.list.mockResolvedValue(chatPage(todayThread()));
});

describe('FR-025 FR-010 1. reading flow', () => {
  it('FR-025 FR-010 tracking → chat: first load in order, then a reply arrives on return and is merged by after_id', async () => {
    await openFromTracking();

    expect(currentRoute()).toEqual(
      expect.objectContaining({
        pathname: '/chat/[reportId]',
        params: { reportId: CHAT_REPORT_ID },
      }),
    );
    expect(renderedIds()).toEqual([104, 103, 102, 101]);
    expect(screen.getByText(ar.mobile.chat.today)).toBeTruthy();
    expect(screen.getByTestId('chat-time-101')).toHaveTextContent('18:07');
    expect(screen.getByText(ar.mobile.chat.anonymityBanner)).toBeTruthy();

    // The operations room answers while the citizen is on another screen.
    spies.list.mockResolvedValue(chatPage([reply(105, 'شكراً، ابقَ في مكان آمن.')]));
    await act(async () => router.push('/notifications'));
    await act(async () => router.back());

    await screen.findByTestId('chat-message-105');
    expect(renderedIds()).toEqual([105, 104, 103, 102, 101]);
    expect(listQueries(spies)).toEqual([{ page: 1, per_page: CHAT_PAGE_SIZE }, after(104)]);
    // The whole chat was not loaded again.
    expect(listQueries(spies).filter((query) => query?.after_id === undefined)).toHaveLength(1);
  });

  it('FR-025 NFR-022 the same flow in English', async () => {
    await openFromTracking('en');

    expect(screen.getByRole('header', { name: en.mobile.chat.title })).toBeTruthy();
    expect(screen.getByText(en.mobile.chat.anonymityBanner)).toBeTruthy();
    expect(screen.getByText(en.mobile.chat.today)).toBeTruthy();
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('back-arrow-left'));
    expect(currentRoute()?.pathname).toBe('/reports/[id]');
  });

  it('FR-025 FR-006 FR-009 "SOS sent" → chat: an SOS is never anonymous, so there is no banner', async () => {
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation(() => ({ remove: () => undefined }) as never);
    const sos = chatReport({
      id: SOS_ID,
      source: 'sos',
      is_anonymous: false,
      severity: 'critical',
    });
    spies.get.mockResolvedValue(sos);
    spies.list.mockResolvedValue(
      chatPage([chatMessage(1, { report_id: SOS_ID, is_mine: false, sent_at: localAt(0, 9, 0) })]),
    );
    startAt('/sos/sent/[id]', { id: SOS_ID });
    await renderApp(<ChatFlowScreens />);

    await fireEvent.press(await screen.findByRole('button', { name: ar.mobile.chat.open }));

    await screen.findByTestId('chat-message-1');
    expect(spies.list).toHaveBeenCalledWith(SOS_ID, { page: 1, per_page: CHAT_PAGE_SIZE });
    expect(screen.queryByTestId('chat-anonymity-banner')).toBeNull();
    expect(navCalls).toContain('push /chat/[reportId]');
  });
});

describe('FR-025 2. sending flow', () => {
  it('FR-025 write → sending → stored → the field clears and the reply sent meanwhile comes with the catch-up', async () => {
    await openFromTracking();
    await waitWritable();
    const pending = deferred<ChatMessage>();
    spies.send.mockImplementationOnce(() => pending.promise);

    await write('يرتدي سترة سوداء.');
    expect(await screen.findByRole('button', { name: ar.mobile.chat.sending })).toBeTruthy();

    spies.list.mockResolvedValue(chatPage([mine(105, 'يرتدي سترة سوداء.'), reply(106)]));
    await act(async () => pending.resolve(mine(105, 'يرتدي سترة سوداء.')));

    await screen.findByTestId('chat-message-106');
    expect(input().props.value).toBe('');
    expect(renderedIds()).toEqual([106, 105, 104, 103, 102, 101]);
    expect(spies.send).toHaveBeenCalledTimes(1);
    expect(listQueries(spies).at(-1)).toEqual(after(104));
  });

  it('FR-025 Q5 a 4001-character text cannot be sent: it stops at 4000, which is sent', async () => {
    await openFromTracking();
    await waitWritable();
    spies.send.mockResolvedValueOnce(mine(105, longMessage));

    await write(`${longMessage}ب`);

    expect(spies.send).toHaveBeenCalledWith(CHAT_REPORT_ID, { message: longMessage });
  });

  it('FR-025 D-18 a closed report: the history is readable, sending is off', async () => {
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));
    await openFromTracking();

    expect(renderedIds()).toEqual([104, 103, 102, 101]);
    expect(await screen.findByText(ar.mobile.chat.closed)).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(isSendDisabled()).toBe(true);
  });
});

describe('FR-025 3. pages', () => {
  const at10 = (id: number) => chatMessage(id, { sent_at: localAt(0, 10, 0) });
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => at10(from + i));

  it('FR-025 newest page first, older pages on reaching the top, merged without duplicates and in order', async () => {
    spies.list
      .mockResolvedValueOnce(chatPage(range(1, 100), { total: 230 }))
      .mockResolvedValueOnce(chatPage(range(201, 230), { page: 3, total: 230 }))
      // The older page overlaps what is shown (a message stored meanwhile shifts the pages).
      .mockResolvedValueOnce(chatPage(range(101, 201), { page: 2, total: 231 }));
    await openFromTracking();
    const newestRows = renderedIds();
    expect(newestRows[0]).toBe(230);

    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    await waitFor(() => expect(spies.list).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.queryByTestId('chat-loading-older')).toBeNull());

    expect(listQueries(spies)).toEqual([
      { page: 1, per_page: CHAT_PAGE_SIZE },
      { page: 3, per_page: CHAT_PAGE_SIZE },
      { page: 2, per_page: CHAT_PAGE_SIZE },
    ]);
    const ids = renderedIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    // The rows the citizen was looking at did not move.
    expect(ids.slice(0, newestRows.length)).toEqual(newestRows);

    // A later catch-up asks from the newest id, not from the older page.
    spies.list.mockResolvedValueOnce(chatPage([reply(231)]));
    await pullToRefresh();
    await screen.findByTestId('chat-message-231');
    expect(listQueries(spies).at(-1)).toEqual(after(230));
  });
});

describe('FR-025 4. errors', () => {
  it('FR-025 D-18 409 report_closed while writing: read-only from then on, the text kept, no retry', async () => {
    await openFromTracking();
    await waitWritable();
    spies.send.mockRejectedValueOnce(apiError(409, 'report_closed'));
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));

    await write('هل من جديد؟');

    expect(await screen.findByText(ar.mobile.chat.closed)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(ar.reports.status.closed)).toBeTruthy());
    expect(input().props.value).toBe('هل من جديد؟');
    expect(isSendDisabled()).toBe(true);
    expect(spies.send).toHaveBeenCalledTimes(1);
    expect(renderedIds()).toEqual([104, 103, 102, 101]);
  });

  it('FR-025 NFR-011 429: sending waits for Retry-After, then the same text goes through once', async () => {
    await openFromTracking();
    await waitWritable();
    spies.send.mockRejectedValueOnce(
      Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 1 }),
    );

    await write('رسالة');
    expect(
      await screen.findByText(ar.mobile.errors.rateLimitedRetry.replace('{{seconds}}', '1')),
    ).toBeTruthy();
    expect(isSendDisabled()).toBe(true);
    await fireEvent.press(sendButton());
    expect(spies.send).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(isSendDisabled()).toBe(false), { timeout: 3000 });
    spies.send.mockResolvedValueOnce(mine(105, 'رسالة'));
    spies.list.mockResolvedValue(chatPage([]));
    await fireEvent.press(sendButton());

    await screen.findByTestId('chat-message-105');
    expect(spies.send).toHaveBeenCalledTimes(2);
    expect(input().props.value).toBe('');
  });

  it('FR-025 no connection on refresh: the thread stays, a notice shows, the next trigger recovers', async () => {
    await openFromTracking();
    spies.list.mockRejectedValue(apiError(0, 'network_error'));

    await pullToRefresh();
    expect(
      await screen.findByText(ar.mobile.chat.refreshError, {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(renderedIds()).toEqual([104, 103, 102, 101]);

    spies.list.mockResolvedValue(chatPage([reply(105)]));
    await toBackgroundAndBack();
    await screen.findByTestId('chat-message-105');
    await waitFor(() => expect(screen.queryByTestId('chat-refresh-error')).toBeNull());
  });

  it('FR-025 Q3 a failed request (500) on send is uncertain: checked first, the text kept for the citizen to decide', async () => {
    await openFromTracking();
    await waitWritable();
    spies.send.mockRejectedValueOnce(apiError(500, 'internal_error'));
    spies.list.mockResolvedValue(chatPage([]));

    await write('هل تسمعونني؟');

    expect(await screen.findByText(ar.mobile.chat.uncertain)).toBeTruthy();
    expect(input().props.value).toBe('هل تسمعونني؟');
    expect(listQueries(spies).at(-1)).toEqual(after(104));

    // The citizen sends it again on purpose; this time it is stored, once.
    spies.send.mockResolvedValueOnce(mine(105, 'هل تسمعونني؟'));
    await fireEvent.press(sendButton());
    await screen.findByTestId('chat-message-105');
    expect(screen.queryByText(ar.mobile.chat.uncertain)).toBeNull();
    expect(spies.send).toHaveBeenCalledTimes(2);
  });

  it('FR-025 Q3 the connection drops after the server stored the message: found by the catch-up, nothing sent twice', async () => {
    await openFromTracking();
    await waitWritable();
    spies.send.mockRejectedValueOnce(apiError(0, 'network_error'));
    spies.list.mockResolvedValue(chatPage([mine(105, 'وصلت؟')]));

    await write('وصلت؟');

    await screen.findByTestId('chat-message-105');
    await waitFor(() => expect(input().props.value).toBe(''));
    expect(screen.queryByText(ar.mobile.chat.uncertain)).toBeNull();
    expect(screen.getAllByTestId('chat-message-105')).toHaveLength(1);
    expect(spies.send).toHaveBeenCalledTimes(1);
  });
});

describe('FR-025 5. lifecycle', () => {
  it('FR-025 back to the chat, from the background, pull to refresh and after a send: each catches up once from the last read', async () => {
    await openFromTracking();
    await waitWritable();

    // Back to the chat from tracking (a new chat screen, cached thread).
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));
    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    await fireEvent.press(await screen.findByRole('button', { name: ar.mobile.chat.open }));
    await screen.findByTestId('chat-message-105');

    // From the background.
    spies.list.mockResolvedValueOnce(chatPage([reply(106)]));
    await toBackgroundAndBack();
    await screen.findByTestId('chat-message-106');

    // Pull to refresh.
    const pull = deferred<ChatPage>();
    spies.list.mockImplementationOnce(() => pull.promise);
    await pullToRefresh();
    expect(isPullRefreshing()).toBe(true);
    await act(async () => pull.resolve(chatPage([reply(107)])));
    await screen.findByTestId('chat-message-107');

    // After a send.
    await waitWritable();
    spies.send.mockResolvedValueOnce(mine(108, 'تمام'));
    spies.list.mockResolvedValueOnce(chatPage([reply(109)]));
    await write('تمام');
    await screen.findByTestId('chat-message-109');

    expect(listQueries(spies)).toEqual([
      { page: 1, per_page: CHAT_PAGE_SIZE },
      after(104),
      after(105),
      after(106),
      // The citizen's own 108 does not move the cursor (S9-G4).
      after(107),
    ]);
    expect(renderedIds()).toEqual([109, 108, 107, 106, 105, 104, 103, 102, 101]);
  });
});
