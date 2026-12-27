// S9 P3: the chat composer (FR-025, D-18, NFR-011, NFR-022; owner Q3–Q5). The real ChatScreen with the
// app's providers; `chatApi.send`, `chatApi.list` and `myReportsApi.get` are spied.
// What this proves: the 4000 limit (code points), the counter, spaces-only text, the send button
// states, sending, 409 `report_closed`, 429 cooldown (with and without Retry-After), 422 and the
// uncertain outcome (Q3). What it does not prove: the real server's limits (S9-G5) — no chat backend
// yet (S9-G1).
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ChatMessage } from '../src/features/chat/api/chat.api';
import { limitChatText } from '../src/features/chat/components/ChatComposer';
import { useLanguageStore } from '../src/stores/language.store';
import { CHAT_REPORT_ID, chatPage, longMessage } from './chat-fixtures';
import {
  ChatFlowScreens,
  chatReport,
  deferred,
  listQueries,
  mine,
  spyChatApis,
  todayThread,
  type ChatSpies,
} from './chat-harness';
import { startAt } from './chat-router';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => require('./chat-router').routerMock);

const ar = resources.ar;
const en = resources.en;

let spies: ChatSpies;

const input = () => screen.getByTestId('chat-input');
const sendButton = () => screen.getByTestId('chat-send');
const isDisabled = () => sendButton().props.accessibilityState?.disabled === true;

async function openChat(language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
  const view = await renderApp(<ChatFlowScreens />);
  await screen.findByTestId('chat-input');
  await waitFor(() => expect(input().props.editable).toBe(true));
  return view;
}

async function type(text: string) {
  await fireEvent.changeText(input(), text);
}

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  spies = spyChatApis();
  spies.list.mockResolvedValue(chatPage(todayThread()));
});

describe('FR-025 composer limits (Q4, Q5)', () => {
  it('FR-025 NFR-022 the field reads "Write a message" and Send is off until there is text', async () => {
    await openChat();

    expect(input().props.placeholder).toBe(ar.mobile.chat.placeholder);
    expect(screen.getByRole('button', { name: ar.mobile.chat.send })).toBeTruthy();
    expect(isDisabled()).toBe(true);

    await type('مرحباً');
    expect(isDisabled()).toBe(false);
  });

  it('FR-025 Q4 spaces only keep Send off and send nothing', async () => {
    await openChat();
    await type('    \n  ');

    expect(isDisabled()).toBe(true);
    await fireEvent.press(sendButton());
    expect(spies.send).not.toHaveBeenCalled();
  });

  it('FR-025 Q5 a 4001st character cannot be entered: the text stops at 4000 and the counter reads 4000 of 4000', async () => {
    await openChat();
    await type(`${longMessage}ب`);

    expect(Array.from(input().props.value as string)).toHaveLength(4000);
    expect(screen.getByTestId('chat-counter')).toHaveTextContent('4000 من 4000');

    spies.send.mockResolvedValueOnce(mine(105, longMessage));
    await fireEvent.press(sendButton());
    expect(spies.send).toHaveBeenCalledWith(CHAT_REPORT_ID, { message: longMessage });
  });

  it('FR-025 Q5 the counter shows only past 3800 characters', async () => {
    await openChat('en');
    await type('a'.repeat(3800));
    expect(screen.queryByTestId('chat-counter')).toBeNull();

    await type('a'.repeat(3801));
    expect(screen.getByTestId('chat-counter')).toHaveTextContent('3801 of 4000');
  });

  it('FR-025 Q5 counts code points: an emoji is one character and is never cut in half', () => {
    const text = `${'a'.repeat(3999)}😀😀`;
    const limited = limitChatText(text);
    expect(Array.from(limited)).toHaveLength(4000);
    expect(limited.endsWith('😀')).toBe(true);
    expect(limitChatText('short')).toBe('short');
  });
});

describe('FR-025 sending', () => {
  it('FR-025 sends the trimmed text, shows "Sending" while busy, then clears the field and shows the message once', async () => {
    await openChat();
    const pending = deferred<ChatMessage>();
    spies.send.mockImplementationOnce(() => pending.promise);
    await type('  شكراً لكم  ');

    await fireEvent.press(sendButton());

    expect(spies.send).toHaveBeenCalledWith(CHAT_REPORT_ID, { message: 'شكراً لكم' });
    expect(await screen.findByRole('button', { name: ar.mobile.chat.sending })).toBeTruthy();
    expect(isDisabled()).toBe(true);

    const stored = mine(105, 'شكراً لكم');
    // The catch-up after the send returns the same message again.
    spies.list.mockResolvedValueOnce(chatPage([stored]));
    await act(async () => pending.resolve(stored));

    await waitFor(() => expect(input().props.value).toBe(''));
    expect(screen.getAllByTestId('chat-message-105')).toHaveLength(1);
    expect(listQueries(spies).at(-1)).toEqual({ after_id: 104, page: 1, per_page: 100 });
    expect(spies.send).toHaveBeenCalledTimes(1);
  });

  it('FR-025 D-18 a closed report opens read-only: messages shown, notice, field and Send off', async () => {
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));
    useLanguageStore.getState().setLanguage('ar');
    startAt('/chat/[reportId]', { reportId: CHAT_REPORT_ID });
    await renderApp(<ChatFlowScreens />);
    await screen.findByTestId('chat-list');

    expect(screen.getByTestId('chat-message-101')).toBeTruthy();
    expect(screen.getByText(ar.mobile.chat.closed)).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(isDisabled()).toBe(true);
    await fireEvent.press(sendButton());
    expect(spies.send).not.toHaveBeenCalled();
  });

  it('FR-025 D-18 409 report_closed: the field turns off at once, the text stays, the report is fetched again', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(apiError(409, 'report_closed'));
    spies.get.mockResolvedValue(chatReport({ status: 'closed' }));
    await type('هل من جديد؟');

    await fireEvent.press(sendButton());

    expect(await screen.findByText(ar.mobile.chat.closed)).toBeTruthy();
    expect(input().props.value).toBe('هل من جديد؟');
    expect(input().props.editable).toBe(false);
    expect(isDisabled()).toBe(true);
    await waitFor(() => expect(screen.getByText(ar.reports.status.closed)).toBeTruthy());
    expect(screen.getByTestId('chat-message-104')).toBeTruthy();
    expect(spies.send).toHaveBeenCalledTimes(1);
  });

  it('FR-025 NFR-011 429 with Retry-After: Send stays off for that time with the wait shown, then comes back', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(
      Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 1 }),
    );
    await type('رسالة');

    await fireEvent.press(sendButton());

    const wait = ar.mobile.errors.rateLimitedRetry.replace('{{seconds}}', '1');
    expect(await screen.findByText(wait)).toBeTruthy();
    expect(isDisabled()).toBe(true);
    expect(input().props.value).toBe('رسالة');

    await waitFor(() => expect(isDisabled()).toBe(false), { timeout: 3000 });
    expect(screen.queryByText(wait)).toBeNull();
    expect(spies.send).toHaveBeenCalledTimes(1);
  });

  it('FR-025 NFR-011 429 without Retry-After: no wait is guessed, the message shows and Send stays usable', async () => {
    await openChat('en');
    spies.send.mockRejectedValueOnce(apiError(429, 'rate_limited'));
    await type('message');

    await fireEvent.press(sendButton());

    expect(await screen.findByText(en.errors.rate_limited)).toBeTruthy();
    expect(isDisabled()).toBe(false);
  });

  it('FR-025 422 shows the field message under the composer; editing the text clears it', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(
      apiError(422, 'validation_failed', { errors: { message: ['الرسالة غير صالحة.'] } }),
    );
    await type('نص');

    await fireEvent.press(sendButton());

    expect(await screen.findByText('الرسالة غير صالحة.')).toBeTruthy();
    await type('نص آخر');
    expect(screen.queryByText('الرسالة غير صالحة.')).toBeNull();
  });

  it('FR-025 a final error (400) is shown and the text stays', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(apiError(400, 'malformed_request'));
    await type('نص');

    await fireEvent.press(sendButton());

    expect(await screen.findByText(ar.errors.malformed_request)).toBeTruthy();
    expect(input().props.value).toBe('نص');
  });

  it('FR-025 NFR-007 S9-G6 a denied send (403) is shown in place of the history and the composer', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(apiError(403, 'forbidden'));
    await type('نص');

    await fireEvent.press(sendButton());

    expect(await screen.findByText(ar.errors.forbidden)).toBeTruthy();
    expect(screen.queryByTestId('chat-list')).toBeNull();
    expect(screen.queryByTestId('chat-input')).toBeNull();
    expect(spies.send).toHaveBeenCalledTimes(1);
  });
});

describe('FR-025 Q3 uncertain send (no connection or 5xx)', () => {
  it('FR-025 Q3 not stored: "could not confirm", the text stays, nothing is resent', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(apiError(0, 'network_error'));
    spies.list.mockResolvedValueOnce(chatPage([]));
    await type('هل وصلت؟');

    await fireEvent.press(sendButton());

    expect(await screen.findByText(ar.mobile.chat.uncertain)).toBeTruthy();
    expect(input().props.value).toBe('هل وصلت؟');
    expect(spies.send).toHaveBeenCalledTimes(1);
    // The catch-up ran after the failure, from the newest known id.
    expect(listQueries(spies).at(-1)).toEqual({ after_id: 104, page: 1, per_page: 100 });
    expect(isDisabled()).toBe(false);
  });

  it('FR-025 Q3 stored after all: the catch-up shows it once, the field clears, no error, no second send', async () => {
    await openChat();
    spies.send.mockRejectedValueOnce(apiError(503, 'internal_error'));
    spies.list.mockResolvedValue(chatPage([mine(105, 'هل وصلت؟')]));
    await type('هل وصلت؟');

    await fireEvent.press(sendButton());

    await waitFor(() => expect(input().props.value).toBe(''));
    expect(screen.getAllByTestId('chat-message-105')).toHaveLength(1);
    expect(screen.queryByText(ar.mobile.chat.uncertain)).toBeNull();
    expect(spies.send).toHaveBeenCalledTimes(1);
  });
});
