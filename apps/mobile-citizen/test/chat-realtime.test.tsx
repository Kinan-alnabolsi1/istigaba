// S9 P4-RT: live chat (FR-025, FR-010, D-18, NFR-004, NFR-013; S9-G4, S9-G6). The real tracking and
// chat screens and the app's own `useRealtime` run together; only `startRealtimeClient` is replaced,
// so the test plays the server's part: subscription success, hints, denial. What this proves: when the
// channel is joined and left, and that every signal ends in a REST read that loses and repeats
// nothing. The socket itself is covered in packages/mobile-auth/test/realtime.test.ts.
import {
  startRealtimeClient,
  type RealtimeClientOptions,
  type ReportChatSubscription,
} from '@istigaba/mobile-auth';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import type { ChatPage } from '../src/features/chat/api/chat.api';
import { CHAT_PAGE_SIZE } from '../src/features/chat/hooks/useChatMessages';
import { auth } from '../src/lib/api';
import { useClearCacheOnSignOut } from '../src/lib/clearCacheOnSignOut';
import { useRealtime } from '../src/lib/realtime';
import { CHAT_REPORT_ID, chatPage } from './chat-fixtures';
import {
  captureAppState,
  ChatFlowScreens,
  chatReport,
  deferred,
  emitAppState,
  listQueries,
  mine,
  reply,
  spyChatApis,
  todayThread,
  type ChatSpies,
} from './chat-harness';
import { router, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);
jest.mock('@istigaba/mobile-auth', () => ({
  ...jest.requireActual('@istigaba/mobile-auth'),
  startRealtimeClient: jest.fn(),
}));

const ar = resources.ar;
const startMock = startRealtimeClient as jest.MockedFunction<typeof startRealtimeClient>;
const after = (id: number) => ({ after_id: id, page: 1, per_page: CHAT_PAGE_SIZE });
const FIRST_PAGE = { page: 1, per_page: CHAT_PAGE_SIZE };

let spies: ChatSpies;
/** Every join, in order; `active` is false once the app left it. */
let joins: (ReportChatSubscription & { active: boolean })[] = [];
const activeJoins = () => joins.filter((j) => j.active).map((j) => j.reportId);

function App() {
  useRealtime();
  useClearCacheOnSignOut();
  return <ChatFlowScreens />;
}

const options = (): RealtimeClientOptions => {
  const call = startMock.mock.calls.at(-1);
  if (!call) throw new Error('realtime client was not started');
  return call[0];
};
const chat = () => {
  const join = joins.at(-1);
  if (!join?.active) throw new Error('no chat channel is joined');
  return join;
};
const signal = (kind: 'onHint' | 'onSubscribed' | 'onDenied') => act(async () => chat()[kind]());

async function openChat() {
  startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
  await renderApp(<App />);
  await screen.findByTestId('chat-message-104');
  await waitFor(() => expect(activeJoins()).toEqual([CHAT_REPORT_ID]));
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  captureAppState();
  Object.defineProperty(AppState, 'currentState', {
    value: 'active',
    writable: true,
    configurable: true,
  });
  process.env.EXPO_PUBLIC_REVERB_APP_KEY = 'local-key';
  process.env.EXPO_PUBLIC_REVERB_HOST = '10.0.2.2';
  joins = [];
  startMock.mockReset().mockImplementation(() => {
    const own: typeof joins = [];
    return {
      joinReportChat: (subscription) => {
        const join = { ...subscription, active: true };
        own.push(join);
        joins.push(join);
        return () => void (join.active = false);
      },
      stop: () => own.forEach((join) => (join.active = false)),
    };
  });
  spies = spyChatApis();
  spies.list.mockResolvedValueOnce(chatPage(todayThread()));
  spies.list.mockResolvedValue(chatPage([]));
});

afterEach(() => {
  delete process.env.EXPO_PUBLIC_REVERB_APP_KEY;
  delete process.env.EXPO_PUBLIC_REVERB_HOST;
});

describe('FR-025 S9-G6 live messages', () => {
  it('FR-025 NFR-004 a hint reads after the cursor and shows the reply, with no action by the citizen', async () => {
    await openChat();
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));

    await signal('onHint');

    await screen.findByTestId('chat-message-105');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104)]);
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it('FR-025 subscription success, the first and after a reconnect, catches up', async () => {
    await openChat();
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));
    await signal('onSubscribed');
    await screen.findByTestId('chat-message-105');

    spies.list.mockResolvedValueOnce(chatPage([reply(106), reply(107)]));
    await signal('onSubscribed');
    await screen.findByTestId('chat-message-107');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104), after(105)]);
  });

  it('FR-025 S9-G4 hints during a read queue exactly one more read', async () => {
    await openChat();
    const running = deferred<ChatPage>();
    spies.list.mockImplementationOnce(() => running.promise);
    await signal('onHint');
    await signal('onHint');
    await signal('onHint');
    expect(spies.list).toHaveBeenCalledTimes(2);

    spies.list.mockResolvedValueOnce(chatPage([reply(106)]));
    await act(async () => running.resolve(chatPage([reply(105)])));

    await screen.findByTestId('chat-message-106');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104), after(105)]);
  });

  it('FR-025 S9-G4 a hint for the own message and an earlier missed reply: both shown once', async () => {
    await openChat();
    await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));
    const own = mine(106, 'تمام');
    spies.send.mockResolvedValueOnce(own);
    spies.list.mockResolvedValue(chatPage([reply(105), own]));

    await fireEvent.changeText(screen.getByTestId('chat-input'), 'تمام');
    await fireEvent.press(screen.getByTestId('chat-send'));
    await signal('onHint');

    await screen.findByTestId('chat-message-105');
    expect(screen.getAllByTestId('chat-message-106')).toHaveLength(1);
    expect(spies.send).toHaveBeenCalledTimes(1);
    expect(listQueries(spies)[1]).toEqual(after(104));
  });

  it('FR-025 NFR-011 after a 429 the read waits for Retry-After, then runs once', async () => {
    await openChat();
    spies.list.mockRejectedValueOnce(
      Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 1 }),
    );
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));

    await signal('onHint');
    expect(spies.list).toHaveBeenCalledTimes(2);

    await screen.findByTestId('chat-message-105', {}, { timeout: 4000 });
    expect(spies.list).toHaveBeenCalledTimes(3);
  });

  it('FR-025 NFR-013 a signal hands over nothing, so nothing of it can be shown', async () => {
    await openChat();
    expect(chat().onHint).toHaveLength(0);
    expect(options().subscriptions.map((s) => s.channel)).toEqual([
      expect.stringMatching(/^user\./),
    ]);
  });
});

describe('FR-025 S9-G6 joining and leaving', () => {
  it('FR-025 joins only while the chat is the focused screen', async () => {
    startAt('/reports/[id]', { id: CHAT_REPORT_ID });
    await renderApp(<App />);
    const open = await screen.findByRole('button', { name: ar.mobile.chat.open });
    expect(joins).toEqual([]);

    await fireEvent.press(open);
    await waitFor(() => expect(activeJoins()).toEqual([CHAT_REPORT_ID]));
    await act(async () => router.push('/notifications'));
    expect(activeJoins()).toEqual([]);
    await act(async () => router.back());
    expect(activeJoins()).toEqual([CHAT_REPORT_ID]);
    await act(async () => router.back());
    expect(activeJoins()).toEqual([]);
  });

  it('FR-025 leaves in the background and joins the new connection in the foreground', async () => {
    await openChat();
    await act(async () => emitAppState('background'));
    expect(activeJoins()).toEqual([]);
    await act(async () => emitAppState('active'));
    expect(startMock).toHaveBeenCalledTimes(2);
    expect(activeJoins()).toEqual([CHAT_REPORT_ID]);
  });

  it('FR-025 NFR-007 access lost: the messages go, the channel is left', async () => {
    await openChat();
    spies.list.mockRejectedValue(apiError(404, 'not_found'));

    await signal('onDenied');

    expect(await screen.findByText(ar.mobile.chat.notFound)).toBeTruthy();
    expect(screen.queryByTestId('chat-message-104')).toBeNull();
    expect(activeJoins()).toEqual([]);
  });

  it('FR-025 NFR-007 an expired session leaves the channel and drops the messages from memory', async () => {
    await openChat();
    // The next citizen on this phone gets a new first read, never the cached thread.
    await act(async () => {
      auth.session.store.setState({ status: 'signedOut', reason: 'expired' });
    });
    expect(activeJoins()).toEqual([]);
    await act(async () => router.back());

    spies.list.mockClear();
    spies.list.mockResolvedValue(chatPage([]));
    await act(async () => {
      auth.session.store.setState({ status: 'signedIn', reason: null });
    });
    await act(async () =>
      router.push({ pathname: '/chat/[reportId]', params: { reportId: CHAT_REPORT_ID } }),
    );
    await waitFor(() => expect(spies.list).toHaveBeenCalled());
    expect(listQueries(spies)[0]).toEqual(FIRST_PAGE);
    expect(screen.queryByTestId('chat-message-104')).toBeNull();
  });
});

describe('FR-025 NFR-007 S9-G6 access denied to an older page or a send', () => {
  /** What the citizen sees and what the app holds once access is gone. */
  function expectChatGone() {
    expect(screen.queryByTestId('chat-message-104')).toBeNull();
    expect(screen.queryByTestId('chat-list')).toBeNull();
    expect(screen.queryByTestId('chat-input')).toBeNull();
    expect(screen.queryByTestId('chat-send')).toBeNull();
    expect(activeJoins()).toEqual([]);
  }

  it.each([
    [403, 'forbidden', ar.mobile.chat.loadError],
    [404, 'not_found', ar.mobile.chat.notFound],
  ])(
    'FR-025 a send answered %i takes the history and the composer away and leaves the channel',
    async (status, code, text) => {
      await openChat();
      await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));
      spies.send.mockRejectedValueOnce(apiError(status, code));

      await fireEvent.changeText(screen.getByTestId('chat-input'), 'هل من جديد؟');
      await fireEvent.press(screen.getByTestId('chat-send'));

      expect(await screen.findByText(text)).toBeTruthy();
      expectChatGone();
      expect(spies.send).toHaveBeenCalledTimes(1);
      expect(listQueries(spies)).toEqual([FIRST_PAGE]);
      expect(joins).toHaveLength(1);
    },
  );

  it.each([
    [403, 'forbidden', ar.mobile.chat.loadError],
    [404, 'not_found', ar.mobile.chat.notFound],
  ])(
    'FR-025 an older page answered %i takes the history and the composer away and leaves the channel',
    async (status, code, text) => {
      spies.list.mockReset();
      spies.list.mockResolvedValueOnce(chatPage([], { total: 104 }));
      spies.list.mockResolvedValueOnce(chatPage(todayThread(), { page: 2, total: 104 }));
      await openChat();
      spies.list.mockRejectedValueOnce(apiError(status, code));

      await fireEvent(screen.getByTestId('chat-list'), 'endReached');

      expect(await screen.findByText(text)).toBeTruthy();
      expectChatGone();
      expect(spies.list).toHaveBeenCalledTimes(3);
    },
  );

  it('FR-025 a chat refused from the start is not joined and read over and over', async () => {
    spies.list.mockReset().mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      throw apiError(404, 'not_found');
    });
    startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
    await renderApp(<App />);
    // The server refuses every subscription, as it does the reads.
    for (let round = 0; round < 6; round += 1) {
      await act(async () => {
        for (const join of joins.filter((j) => j.active)) join.onDenied?.();
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    }
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

    expect(await screen.findByText(ar.mobile.chat.notFound)).toBeTruthy();
    expect(activeJoins()).toEqual([]);
    expect(joins.length).toBeLessThanOrEqual(1);
    expect(spies.list.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

describe('FR-025 NFR-007 S9-G6 a denial that is not on the screen yet', () => {
  // Under load, refused subscriptions can arrive between the answer 403/404 and the render that leaves
  // the channel. Inside one `act` nothing is rendered, which holds that moment open for certain.
  it.each([
    [403, 'forbidden'],
    [404, 'not_found'],
  ])(
    'FR-025 %i: more refused subscriptions before the render start no more reads',
    async (status, code) => {
      const first = deferred<ChatPage>();
      spies.list.mockReset().mockImplementationOnce(() => first.promise);
      spies.list.mockRejectedValue(apiError(status, code));
      startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
      await renderApp(<App />);
      await waitFor(() => expect(activeJoins()).toEqual([CHAT_REPORT_ID]));
      const join = chat();

      await act(async () => {
        join.onDenied?.();
        first.reject(apiError(status, code));
        for (let round = 0; round < 5; round += 1) {
          // Lets the refused read settle; React still has not rendered it.
          await new Promise((resolve) => setTimeout(resolve, 0));
          join.onDenied?.();
        }
      });

      expect(spies.list.mock.calls.length).toBeLessThanOrEqual(2);
      expect(joins).toHaveLength(1);
      expect(activeJoins()).toEqual([]);
      expect(screen.queryByTestId('chat-input')).toBeNull();
    },
  );

  it('FR-025 a thread lost while it is shown is read once, however many signals follow', async () => {
    await openChat();
    const before = spies.list.mock.calls.length;
    spies.list.mockRejectedValue(apiError(403, 'forbidden'));
    const join = chat();

    await act(async () => {
      for (let round = 0; round < 6; round += 1) {
        join.onHint();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    });

    expect(spies.list.mock.calls.length).toBe(before + 1);
    expect(screen.queryByTestId('chat-message-104')).toBeNull();
    expect(screen.queryByTestId('chat-input')).toBeNull();
    expect(activeJoins()).toEqual([]);
  });
});

describe('FR-025 NFR-011 S9-G5 a waiting retry belongs to the open chat', () => {
  const limited = () => Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 1 });
  const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

  it.each([
    ['another screen on top', async () => router.push('/notifications')],
    ['the background', async () => emitAppState('background')],
    [
      'an expired session',
      async () => auth.session.store.setState({ status: 'signedOut', reason: 'expired' }),
    ],
  ])('FR-025 %s cancels it', async (_name, leave) => {
    await openChat();
    spies.list.mockRejectedValue(limited());
    await signal('onHint');
    expect(spies.list).toHaveBeenCalledTimes(2);

    await act(leave);
    const requests = spies.list.mock.calls.length;
    await wait(1_300);

    expect(spies.list).toHaveBeenCalledTimes(requests);
  });

  it('FR-025 back on the chat, a new signal reads again', async () => {
    await openChat();
    spies.list.mockRejectedValueOnce(limited());
    await signal('onHint');
    await act(async () => router.push('/notifications'));
    await act(async () => router.back());
    spies.list.mockResolvedValueOnce(chatPage([reply(105)]));

    await signal('onSubscribed');

    await screen.findByTestId('chat-message-105');
  });
});

describe('FR-025 D-18 closed while the chat is open', () => {
  it('FR-025 FR-010 the status event turns the composer off; the text and the history stay', async () => {
    await openChat();
    await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));
    await fireEvent.changeText(screen.getByTestId('chat-input'), 'هل من جديد؟');
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));

    await act(async () => options().onEvent('report.status_changed'));

    expect(await screen.findByText(ar.mobile.chat.closed)).toBeTruthy();
    expect(screen.getByTestId('chat-input').props.editable).toBe(false);
    expect(screen.getByTestId('chat-input').props.value).toBe('هل من جديد؟');
    expect(screen.getByTestId('chat-message-104')).toBeTruthy();
    // Still joined: the chat stays readable, and an operator's last message may still arrive.
    expect(activeJoins()).toEqual([CHAT_REPORT_ID]);
  });
});
