// S9 P3: the chat screen of design 12 (FR-025, FR-009, D-18, NFR-022). The real ChatScreen runs on the
// in-memory stack of ./chat-router with the app's providers; `chatApi` and `myReportsApi` are spied.
// What this proves: the header, the anonymity banner, the bubbles (side, surface, time, text
// direction, accessible label), the day separators, the list states, older pages, "New messages"
// and pull to refresh. What it does not prove: pixels — the visual comparison with 12-chat (ar/en,
// light/dark) is done on the emulator. The list is an inverted FlatList: rows are in the tree newest
// first and shown bottom-up, so the oldest message is at the top of the screen.
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { FlatList } from 'react-native';
import type { ChatPage } from '../src/features/chat/api/chat.api';
import { CHAT_PAGE_SIZE } from '../src/features/chat/hooks/useChatMessages';
import { useLanguageStore } from '../src/stores/language.store';
import { CHAT_REPORT_ID, chatMessage, chatPage } from './chat-fixtures';
import {
  ChatFlowScreens,
  chatReport,
  deferred,
  listQueries,
  localAt,
  pullToRefresh,
  reply,
  spyChatApis,
  todayThread,
  type ChatSpies,
} from './chat-harness';
import { startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const ar = resources.ar;
const en = resources.en;
const light = colorsFor('light', 'citizen');

let spies: ChatSpies;

/** Message ids in the order the list renders them (newest first in the inverted list). */
const renderedIds = () =>
  screen
    .getAllByTestId(/^chat-message-\d+$/)
    .map((node) => Number(String(node.props.testID).replace('chat-message-', '')));

const scrollEvent = (y: number) => ({
  nativeEvent: {
    contentOffset: { x: 0, y },
    contentSize: { width: 400, height: 3000 },
    layoutMeasurement: { width: 400, height: 700 },
  },
});

async function openChat(language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
  const view = await renderApp(<ChatFlowScreens />);
  await screen.findByTestId('chat-list');
  return view;
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  spies = spyChatApis();
  spies.list.mockResolvedValue(chatPage(todayThread()));
});

describe('FR-025 FR-009 header and anonymity banner (design 12)', () => {
  it('FR-025 Arabic header: "Operations room", "<type> report · #id" and the status pill', async () => {
    await openChat();

    expect(screen.getByRole('header', { name: ar.mobile.chat.title })).toBeTruthy();
    expect(screen.getByText('بلاغ نشاط مشبوه · ⁦#7D1C2B8E⁩')).toBeTruthy();
    expect(screen.getByText(ar.reports.status.under_review)).toBeTruthy();
    // RTL: the back arrow points right.
    expect(screen.getByTestId('back-arrow-right')).toBeTruthy();
  });

  it('FR-025 NFR-022 English header with the same report data', async () => {
    await openChat('en');

    expect(screen.getByRole('header', { name: en.mobile.chat.title })).toBeTruthy();
    expect(screen.getByText('نشاط مشبوه report · ⁦#7D1C2B8E⁩')).toBeTruthy();
    expect(screen.getByText(en.reports.status.under_review)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('back-arrow-left')).toBeTruthy());
  });

  it('FR-009 H1 an anonymous report shows the dark banner with the "Anonymous Reporter" text', async () => {
    await openChat();

    const banner = screen.getByTestId('chat-anonymity-banner');
    expect(banner).toHaveStyle({ backgroundColor: light['anon-banner-bg'] });
    expect(screen.getByText(ar.mobile.chat.anonymityBanner)).toHaveStyle({
      color: light['anon-banner-fg'],
    });
  });

  it('FR-009 a report with the identity shown has no banner', async () => {
    spies.get.mockResolvedValue(chatReport({ is_anonymous: false }));
    await openChat('en');

    expect(screen.queryByTestId('chat-anonymity-banner')).toBeNull();
    expect(screen.queryByText(en.mobile.chat.anonymityBanner)).toBeNull();
  });

  it('FR-025 the status pill follows the report (closed)', async () => {
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));
    await openChat();
    expect(screen.getByText(ar.reports.status.closed)).toBeTruthy();
  });
});

describe('FR-025 messages (design 12)', () => {
  it('FR-025 renders the thread oldest at the top, newest above the composer', async () => {
    spies.list.mockResolvedValue(chatPage([...todayThread()].reverse()));
    await openChat();
    expect(renderedIds()).toEqual([104, 103, 102, 101]);
  });

  it('FR-025 operations-room bubbles sit at the start side on a bordered card, the citizen’s at the end side on primary', async () => {
    await openChat();

    for (const id of [101, 103]) {
      expect(screen.getByTestId(`chat-message-${id}`)).toHaveStyle({
        alignSelf: 'flex-start',
        backgroundColor: light.card,
        borderColor: light.border,
      });
    }
    for (const id of [102, 104]) {
      expect(screen.getByTestId(`chat-message-${id}`)).toHaveStyle({
        alignSelf: 'flex-end',
        backgroundColor: light.primary,
      });
    }
    expect(screen.getByText('سترة سوداء وحقيبة ظهر رمادية.')).toHaveStyle({
      color: light['primary-foreground'],
    });
  });

  it('FR-025 each bubble shows its local time, Latin digits, left to right, at the bottom end', async () => {
    await openChat();

    const time = screen.getByTestId('chat-time-101');
    expect(time).toHaveTextContent('18:07');
    expect(time).toHaveStyle({ writingDirection: 'ltr', alignSelf: 'flex-end' });
    expect(screen.getByTestId('chat-time-104')).toHaveTextContent('18:09');
  });

  it('FR-025 D-20 the sender is read as "Operations room" or "You", never an operator name', async () => {
    await openChat();

    expect(screen.getByTestId('chat-message-101')).toHaveProp(
      'accessibilityLabel',
      'غرفة العمليات، 18:07: استلمنا بلاغك وهو قيد المراجعة. هل ما زال الشخص في المكان؟',
    );
    expect(screen.getByTestId('chat-message-102')).toHaveProp(
      'accessibilityLabel',
      'أنت، 18:08: نعم، يقف قرب مدخل البناء منذ نصف ساعة.',
    );
  });

  it('FR-025 NFR-022 the message keeps its own direction (English text in the Arabic UI)', async () => {
    spies.list.mockResolvedValue(
      chatPage([chatMessage(1, { is_mine: false, message: 'Please stay safe.' })]),
    );
    await openChat();
    expect(screen.getByText('Please stay safe.')).toHaveStyle({ writingDirection: 'ltr' });
  });

  it('FR-025 day separators read "Today", "Yesterday" or the date, one per day', async () => {
    spies.list.mockResolvedValue(
      chatPage([
        chatMessage(1, { sent_at: localAt(3, 9, 15) }),
        chatMessage(2, { sent_at: localAt(1, 20, 0) }),
        chatMessage(3, { sent_at: localAt(1, 20, 5) }),
        chatMessage(4, { sent_at: localAt(0, 8, 0) }),
      ]),
    );
    await openChat();

    expect(screen.getAllByText(ar.mobile.chat.today)).toHaveLength(1);
    expect(screen.getAllByText(ar.mobile.chat.yesterday)).toHaveLength(1);
    const older = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { day: 'numeric', month: 'short' });
    const threeDaysAgo = new Date(localAt(3, 9, 15));
    if (threeDaysAgo.getFullYear() === new Date().getFullYear()) {
      expect(screen.getByText(older.format(threeDaysAgo))).toBeTruthy();
    }
    expect(screen.getAllByRole('header')).toHaveLength(4); // the title + three days
  });

  it('FR-025 NFR-022 English separators', async () => {
    spies.list.mockResolvedValue(
      chatPage([
        chatMessage(1, { sent_at: localAt(1, 20, 0) }),
        chatMessage(2, { sent_at: localAt(0, 8, 0) }),
      ]),
    );
    await openChat('en');
    expect(screen.getByText(en.mobile.chat.yesterday)).toBeTruthy();
    expect(screen.getByText(en.mobile.chat.today)).toBeTruthy();
  });
});

describe('FR-025 list states', () => {
  it('FR-025 an empty chat invites the first message and keeps the composer', async () => {
    spies.list.mockResolvedValue(chatPage([], { total: 0 }));
    await openChat();

    expect(screen.getByText(ar.mobile.chat.empty)).toBeTruthy();
    expect(screen.getByTestId('chat-input')).toBeTruthy();
  });

  it('FR-025 a failed catch-up keeps the messages and offers "Try again"', async () => {
    await openChat();
    spies.list.mockRejectedValue(apiError(0, 'network_error'));

    await pullToRefresh();

    expect(
      await screen.findByText(ar.mobile.chat.refreshError, {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(renderedIds()).toEqual([104, 103, 102, 101]);

    spies.list.mockResolvedValue(chatPage([reply(105)]));
    await fireEvent.press(screen.getByRole('button', { name: ar.mobile.chat.retry }));
    await waitFor(() => expect(screen.queryByTestId('chat-refresh-error')).toBeNull());
    expect(renderedIds()[0]).toBe(105);
  });
});

describe('FR-025 older pages and scroll position', () => {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) =>
      chatMessage(from + i, { sent_at: localAt(0, 10, 0) }),
    );

  it('FR-025 reaching the top loads the older page once, with a loading line, and keeps the newest rows in place', async () => {
    spies.list
      .mockResolvedValueOnce(chatPage(range(1, 100), { total: 150 }))
      .mockResolvedValueOnce(chatPage(range(101, 150), { page: 2, total: 150 }));
    await openChat();
    const before = renderedIds();
    expect(before[0]).toBe(150);

    const older = deferred<ChatPage>();
    spies.list.mockImplementationOnce(() => older.promise);
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');

    expect(screen.getByText(ar.mobile.chat.loadingOlder)).toBeTruthy();
    await act(async () => older.resolve(chatPage(range(1, 100), { total: 150 })));

    expect(screen.queryByTestId('chat-loading-older')).toBeNull();
    expect(listQueries(spies)).toEqual([
      { page: 1, per_page: CHAT_PAGE_SIZE },
      { page: 2, per_page: CHAT_PAGE_SIZE },
      { page: 1, per_page: CHAT_PAGE_SIZE },
    ]);
    // Older rows are added above: the newest rows the citizen sees do not move.
    expect(renderedIds().slice(0, before.length)).toEqual(before);
    // Nothing older is left: the top sends nothing more.
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    expect(spies.list).toHaveBeenCalledTimes(3);
  });

  it('FR-025 a failed older page shows a line with "Try again" and keeps the thread', async () => {
    spies.list
      .mockResolvedValueOnce(chatPage(range(1, 100), { total: 150 }))
      .mockResolvedValueOnce(chatPage(range(101, 150), { page: 2, total: 150 }))
      .mockRejectedValueOnce(apiError(0, 'network_error'));
    await openChat();

    await fireEvent(screen.getByTestId('chat-list'), 'endReached');

    expect(await screen.findByText(ar.mobile.chat.olderError)).toBeTruthy();
    expect(renderedIds()[0]).toBe(150);
    // While failed, reaching the top again does not retry by itself.
    await fireEvent(screen.getByTestId('chat-list'), 'endReached');
    expect(spies.list).toHaveBeenCalledTimes(3);

    spies.list.mockResolvedValueOnce(chatPage(range(1, 100), { total: 150 }));
    await fireEvent.press(
      within(screen.getByTestId('chat-older-error')).getByRole('button', {
        name: ar.mobile.chat.retry,
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('chat-older-error')).toBeNull());
    expect(spies.list).toHaveBeenCalledTimes(4);
  });

  it('FR-025 Q6 a new message while reading older ones shows "New messages"; pressing it scrolls to the newest', async () => {
    const scrollTo = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    await openChat();

    await fireEvent.scroll(screen.getByTestId('chat-list'), scrollEvent(600));
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));
    await pullToRefresh();

    const button = await screen.findByRole('button', { name: ar.mobile.chat.newMessages });
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent.press(button);

    expect(scrollTo).toHaveBeenCalledWith({ offset: 0, animated: true });
    expect(screen.queryByTestId('chat-new-messages')).toBeNull();
  });

  it('FR-025 Q6 near the newest message a new one shows no button (the list follows it)', async () => {
    await openChat();
    await fireEvent.scroll(screen.getByTestId('chat-list'), scrollEvent(10));
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));

    await pullToRefresh();

    await waitFor(() => expect(renderedIds()[0]).toBe(105));
    expect(screen.queryByTestId('chat-new-messages')).toBeNull();
  });

  it('FR-025 Q6 scrolling back to the newest message hides "New messages"', async () => {
    await openChat();
    await fireEvent.scroll(screen.getByTestId('chat-list'), scrollEvent(600));
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));
    await pullToRefresh();
    await screen.findByTestId('chat-new-messages');

    await fireEvent.scroll(screen.getByTestId('chat-list'), scrollEvent(0));
    expect(screen.queryByTestId('chat-new-messages')).toBeNull();
  });
});
