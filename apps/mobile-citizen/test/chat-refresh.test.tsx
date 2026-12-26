// S9 P4: refreshing the chat without a timer (FR-025, D-18; owner Q1, S6 Q4). The real tracking and
// chat screens run on the in-memory stack of ./chat-router (covered screens stay mounted and lose
// focus); AppState is replaced so the app can go to the background and back; the API modules are
// spied. What this proves: the five triggers (open, screen focus, foreground, pull, after a send)
// each catch up with `after_id` = the newest known id; triggers at the same time send one request;
// nothing is fetched in the background or after leaving the chat; failures keep the thread; a report
// closed meanwhile turns the composer off; there is no interval anywhere. What it does not prove:
// the real server (docs/progress-mobile.md records that run); live delivery is chat-realtime.test.tsx.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ChatPage } from '../src/features/chat/api/chat.api';
import { CHAT_PAGE_SIZE } from '../src/features/chat/hooks/useChatMessages';
import { CHAT_REPORT_ID, chatPage } from './chat-fixtures';
import {
  captureAppState,
  ChatFlowScreens,
  chatReport,
  deferred,
  emitAppState,
  isPullRefreshing,
  listQueries,
  mine,
  pullToRefresh,
  reply,
  spyChatApis,
  todayThread,
  type ChatSpies,
} from './chat-harness';
import { currentRoute, router, startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

// The app's tsconfig has no Node types (same pattern as notification-bell.test.tsx).
declare const __dirname: string;
const fs = jest.requireActual<{
  readdirSync: (path: string) => string[];
  readFileSync: (path: string, encoding: 'utf8') => string;
  statSync: (path: string) => { isDirectory: () => boolean };
}>('fs');

const ar = resources.ar;
const after = (id: number) => ({ after_id: id, page: 1, per_page: CHAT_PAGE_SIZE });
const FIRST_PAGE = { page: 1, per_page: CHAT_PAGE_SIZE };

let spies: ChatSpies;

async function openChat() {
  startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
  const view = await renderApp(<ChatFlowScreens />);
  await screen.findByTestId('chat-message-104');
  return view;
}

/** Another screen opens over the chat, then Back returns to it (the chat loses and regains focus). */
async function leaveAndReturn() {
  await act(async () => router.push('/notifications'));
  expect(screen.queryByTestId('chat-list')).toBeNull();
  await act(async () => router.back());
  await screen.findByTestId('chat-list');
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  captureAppState();
  spies = spyChatApis();
  spies.list.mockResolvedValue(chatPage(todayThread()));
});

describe('FR-025 Q1 the refresh triggers', () => {
  it('FR-025 1. opening the chat loads it once: one thread request, one report request', async () => {
    await openChat();
    await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));

    expect(listQueries(spies)).toEqual([FIRST_PAGE]);
    expect(spies.get).toHaveBeenCalledTimes(1);
  });

  it('FR-025 2. the chat regaining focus catches up with after_id and shows the reply once', async () => {
    await openChat();
    spies.list.mockResolvedValue(chatPage([reply(105)]));

    await leaveAndReturn();

    await screen.findByTestId('chat-message-105');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104)]);
    expect(spies.get).toHaveBeenCalledTimes(2);

    // The same reply again on the next focus is not shown twice.
    spies.list.mockResolvedValue(chatPage([reply(105)]));
    await leaveAndReturn();
    await waitFor(() => expect(spies.list).toHaveBeenCalledTimes(3));
    expect(listQueries(spies)[2]).toEqual(after(105));
    expect(screen.getAllByTestId('chat-message-105')).toHaveLength(1);
  });

  it('FR-025 3. back from the background catches up; nothing is fetched while in the background', async () => {
    await openChat();
    spies.list.mockResolvedValue(chatPage([reply(105)]));

    await act(async () => emitAppState('background'));
    expect(spies.list).toHaveBeenCalledTimes(1);

    await act(async () => emitAppState('active'));

    await screen.findByTestId('chat-message-105');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104)]);
  });

  it('FR-025 4. pull to refresh catches up, with a spinner only while it runs', async () => {
    await openChat();
    const pending = deferred<ChatPage>();
    spies.list.mockImplementationOnce(() => pending.promise);

    await pullToRefresh();
    expect(isPullRefreshing()).toBe(true);
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104)]);

    await act(async () => pending.resolve(chatPage([reply(105)])));
    await waitFor(() => expect(isPullRefreshing()).toBe(false));
    expect(screen.getByTestId('chat-message-105')).toBeTruthy();
  });

  it('FR-025 5. after a successful send the chat catches up from the last read, not from the sent message (S9-G4)', async () => {
    await openChat();
    await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));
    spies.send.mockResolvedValueOnce(mine(105, 'شكراً'));
    spies.list.mockResolvedValue(chatPage([reply(106)]));

    await fireEvent.changeText(screen.getByTestId('chat-input'), 'شكراً');
    await fireEvent.press(screen.getByTestId('chat-send'));

    await screen.findByTestId('chat-message-106');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104)]);
  });

  it('FR-025 reopening the chat from tracking catches up from the cached thread, not from page 1', async () => {
    startAt('/reports/[id]', { id: CHAT_REPORT_ID });
    await renderApp(<ChatFlowScreens />);
    await fireEvent.press(await screen.findByRole('button', { name: ar.mobile.chat.open }));
    await screen.findByTestId('chat-message-104');

    await act(async () => router.back());
    expect(currentRoute()?.pathname).toBe('/reports/[id]');
    spies.list.mockResolvedValue(chatPage([reply(105)]));
    await fireEvent.press(await screen.findByRole('button', { name: ar.mobile.chat.open }));

    await screen.findByTestId('chat-message-105');
    expect(listQueries(spies)).toEqual([FIRST_PAGE, after(104)]);
  });
});

describe('FR-025 reliability', () => {
  it('FR-025 triggers at the same time share one request (focus, foreground and pull)', async () => {
    await openChat();
    const pending = deferred<ChatPage>();
    spies.list.mockImplementationOnce(() => pending.promise);

    await pullToRefresh();
    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));
    await leaveAndReturn();
    await pullToRefresh();

    expect(spies.list).toHaveBeenCalledTimes(2);
    await act(async () => pending.resolve(chatPage([reply(105), reply(106)])));
    await screen.findByTestId('chat-message-106');
    expect(screen.getAllByTestId(/^chat-message-10[56]$/)).toHaveLength(2);
  });

  it('FR-025 a failed catch-up (no connection) keeps the thread; the next trigger recovers', async () => {
    await openChat();
    spies.list.mockRejectedValue(apiError(0, 'network_error'));

    await pullToRefresh();
    expect(
      await screen.findByText(ar.mobile.chat.refreshError, {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(screen.getByTestId('chat-message-104')).toBeTruthy();

    spies.list.mockResolvedValue(chatPage([reply(105)]));
    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));

    await screen.findByTestId('chat-message-105');
    await waitFor(() => expect(screen.queryByTestId('chat-refresh-error')).toBeNull());
    expect(listQueries(spies).at(-1)).toEqual(after(104));
  });

  it('FR-025 an unexpected answer (data is not a list) keeps the thread and reads as a failed refresh', async () => {
    await openChat();
    spies.list.mockResolvedValue({
      data: null,
      meta: { page: 1, per_page: 100, total: 0 },
    } as never);

    await pullToRefresh();

    expect(
      await screen.findByText(ar.mobile.chat.refreshError, {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(screen.getByTestId('chat-message-104')).toBeTruthy();
  });

  it('FR-025 D-18 a report closed while the chat is open turns the composer off on the next refresh', async () => {
    await openChat();
    await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));
    spies.list.mockResolvedValue(chatPage([]));

    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));

    expect(await screen.findByText(ar.mobile.chat.closed)).toBeTruthy();
    expect(screen.getByTestId('chat-input').props.editable).toBe(false);
    expect(screen.getByTestId('chat-message-101')).toBeTruthy();
  });

  it('FR-025 leaving the chat stops its refreshes: focus and foreground fetch nothing for it', async () => {
    startAt('/reports/[id]', { id: CHAT_REPORT_ID });
    await renderApp(<ChatFlowScreens />);
    await fireEvent.press(await screen.findByRole('button', { name: ar.mobile.chat.open }));
    await screen.findByTestId('chat-message-104');
    await act(async () => router.back());
    const calls = spies.list.mock.calls.length;

    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));

    expect(spies.list).toHaveBeenCalledTimes(calls);
  });
});

describe('FR-025 Q1 no timer', () => {
  function sources(dir: string): string[] {
    return fs.readdirSync(dir).flatMap((name) => {
      const path = `${dir}/${name}`;
      return fs.statSync(path).isDirectory() ? sources(path) : [path];
    });
  }

  it('FR-025 Q1 the chat feature has no setInterval, refetchInterval or polling option', () => {
    const files = sources(`${__dirname}/../src/features/chat`);
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf8');
      // Code use only (a call or an option), so comments that explain the rule do not count.
      expect([file, /\bsetInterval\s*\(|refetchInterval(InBackground)?\s*:/.test(code)]).toEqual([
        file,
        false,
      ]);
    }
  });

  it('FR-025 Q1 an open chat starts no interval in app code or TanStack Query', async () => {
    const realSetInterval = globalThis.setInterval;
    const stacks: string[] = [];
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval').mockImplementation(((
      ...args: Parameters<typeof setInterval>
    ) => {
      stacks.push(new Error().stack ?? '');
      return realSetInterval(...args);
    }) as typeof setInterval);
    await openChat();
    await pullToRefresh();
    await act(async () => emitAppState('background'));
    await act(async () => emitAppState('active'));

    // RNTL's own waitFor polls with setInterval; no interval may come from the app or TanStack Query
    // (a `refetchInterval` would be scheduled there).
    const fromApp = stacks.filter((stack) => /mobile-citizen[\\/]src[\\/]|@tanstack/.test(stack));
    expect(fromApp).toEqual([]);
    setIntervalSpy.mockRestore();
  });
});
