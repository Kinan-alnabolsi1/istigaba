// S9 P5: chat privacy on the client (FR-025, FR-009, D-20, H1, H6). The real chat screen with the
// app's providers; the API modules are spied. What this proves: the operations room is only ever
// "Operations room" (an operator name in an unexpected field is not shown), the send body is the
// text alone, no message text reaches the console, and nothing of the chat is written to
// AsyncStorage or SecureStore (the thread lives in the in-memory query cache only). What it does not
// prove: the server's projection for the operator (H1 for anonymous reports is Track A's REST
// privacy suite; the chat backend does not exist yet, S9-G1).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { resources } from '@istigaba/i18n';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { useLanguageStore } from '../src/stores/language.store';
import { CHAT_REPORT_ID, chatMessage, chatPage } from './chat-fixtures';
import { ChatFlowScreens, localAt, mine, spyChatApis, type ChatSpies } from './chat-harness';
import { startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const ar = resources.ar;
const OPERATOR = 'Dispatcher Rami Khalil';
const SECRET_TEXT = 'رقم الشقة 14 والباب الخلفي مفتوح';

let spies: ChatSpies;

async function openChat() {
  useLanguageStore.getState().setLanguage('ar');
  startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
  await renderApp(<ChatFlowScreens />);
  await screen.findByTestId('chat-list');
  await waitFor(() => expect(screen.getByTestId('chat-input').props.editable).toBe(true));
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  spies = spyChatApis();
  // An operator name in fields the citizen projection does not have (D-20): never shown.
  spies.list.mockResolvedValue(
    chatPage([
      {
        ...chatMessage(1, {
          is_mine: false,
          message: 'كيف يمكننا مساعدتك؟',
          sent_at: localAt(0, 9, 0),
        }),
        display_name: OPERATOR,
        sender_name: OPERATOR,
        sender_id: 'b1f0c2d3-0000-4000-8000-000000000001',
      } as never,
    ]),
  );
});

describe('FR-025 D-20 the operations room is never a person', () => {
  it('FR-025 D-20 shows and reads "Operations room" only, whatever extra fields arrive', async () => {
    await openChat();

    expect(screen.queryByText(OPERATOR, { exact: false })).toBeNull();
    const bubble = screen.getByTestId('chat-message-1');
    expect(bubble.props.accessibilityLabel).toBe('غرفة العمليات، 09:00: كيف يمكننا مساعدتك؟');
    // Neither in visible text nor in any accessible name, hidden elements included.
    expect(screen.queryAllByText(/Rami|Khalil/, { includeHiddenElements: true })).toHaveLength(0);
    expect(screen.queryAllByLabelText(/Rami|Khalil/, { includeHiddenElements: true })).toHaveLength(
      0,
    );
    expect(screen.getByRole('header', { name: ar.mobile.chat.title })).toBeTruthy();
  });
});

describe('FR-025 H6 no message text leaves the screen except in the send request', () => {
  it('FR-025 H3 the send body is `{ message }` only (no identity, no report data)', async () => {
    await openChat();
    spies.send.mockResolvedValueOnce(mine(2, SECRET_TEXT));

    await fireEvent.changeText(screen.getByTestId('chat-input'), SECRET_TEXT);
    await fireEvent.press(screen.getByTestId('chat-send'));

    await screen.findByTestId('chat-message-2');
    expect(spies.send).toHaveBeenCalledTimes(1);
    const [reportId, body] = spies.send.mock.calls[0] ?? [];
    expect(reportId).toBe(CHAT_REPORT_ID);
    expect(body).toEqual({ message: SECRET_TEXT });
  });

  it('FR-025 H6 message text is never logged and never stored on the device, on success or failure', async () => {
    const logged: unknown[][] = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      jest.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logged.push(args);
      });
    }
    const asyncSet = jest.spyOn(AsyncStorage, 'setItem');
    const asyncMulti = jest.spyOn(AsyncStorage, 'multiSet');
    const secureSet = jest.mocked(SecureStore.setItemAsync);
    secureSet.mockClear();

    await openChat();
    spies.send.mockRejectedValueOnce(apiError(500, 'internal_error'));
    spies.list.mockResolvedValue(chatPage([]));
    await fireEvent.changeText(screen.getByTestId('chat-input'), SECRET_TEXT);
    await fireEvent.press(screen.getByTestId('chat-send'));
    expect(await screen.findByText(ar.mobile.chat.uncertain)).toBeTruthy();

    spies.send.mockResolvedValueOnce(mine(2, SECRET_TEXT));
    await fireEvent.press(screen.getByTestId('chat-send'));
    await screen.findByTestId('chat-message-2');

    const text = JSON.stringify(logged);
    expect(text).not.toContain(SECRET_TEXT);
    expect(text).not.toContain('كيف يمكننا مساعدتك؟');
    for (const spy of [asyncSet, asyncMulti, secureSet]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET_TEXT);
      expect(JSON.stringify(spy.mock.calls)).not.toContain('كيف يمكننا مساعدتك؟');
    }
  });
});
