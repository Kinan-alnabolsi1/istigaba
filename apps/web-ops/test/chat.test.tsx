import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resources } from '@istigaba/i18n';
import { afterEach, beforeEach, it, expect } from 'vitest';
import { ReportChatCard } from '../src/features/chat';
import { resetApp, me } from './helpers';
import { useLanguageStore } from '../src/stores/language.store';
import { parseChatMessage } from '../src/features/chat/schemas/message.schema';

import { initI18n } from '../src/i18n/init';

initI18n('en');
const translations = resources.en.web.ops.chat;
const path = '/operations/reports/r1/chat-messages';
const item = (id: number, message: string, role = 'citizen') => ({
  id,
  report_id: 'r1',
  message,
  sent_at: '2026-12-25T12:30:00Z',
  sender: { role, display_name: 'Canary' },
});
const page = (...data: ReturnType<typeof item>[]) => ({
  data,
  meta: { total: data.length, page: 1, per_page: 100 },
});
let mock: ReturnType<typeof resetApp>;
let client: QueryClient;
function mount() {
  const ui = (id: string, closed = false) => (
    <QueryClientProvider client={client}>
      <ReportChatCard reportId={id} closed={closed} anonymous />
    </QueryClientProvider>
  );
  return { ...render(ui('r1')), ui };
}
beforeEach(() => {
  mock = resetApp();
  useLanguageStore.getState().setLanguage('en');
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['me'], me('Dispatcher', { permissions: ['chat.use'] }));
});
afterEach(() => {
  mock.restore();
  client.clear();
  useLanguageStore.getState().setLanguage('ar');
});
it('FR-025 trims whitespace and counts code points', () => {
  expect(parseChatMessage('  \n ')).toBeNull();
  expect(parseChatMessage('  ' + '🔥'.repeat(4000))).toHaveLength(8000);
  expect(parseChatMessage('ش'.repeat(4001))).toBeNull();
});
it('FR-025 NFR-013 merges a lower missed id before our reply, masks identity and renders no markup', async () => {
  mock
    .onGet(path)
    .replyOnce(200, page(item(40, '<img src=x>'), { ...item(39, 'Other'), report_id: 'r2' }));
  mock.onGet(path).reply(200, page(item(41, 'Missed'), item(42, 'Sent', 'dispatcher')));
  mock.onPost(path).reply(201, item(42, 'Sent', 'dispatcher'));
  mount();
  expect(await screen.findByText('<img src=x>')).toBeInTheDocument();
  expect(screen.queryByText('Canary')).toBeNull();
  expect(screen.queryByText('Other')).toBeNull();
  expect(screen.queryByRole('img')).toBeNull();
  const box = screen.getByRole('textbox');
  fireEvent.change(box, { target: { value: '  Sent ' } });
  await userEvent.click(screen.getByRole('button', { name: translations.send }));
  expect(await screen.findByText('Missed')).toBeVisible();
  expect(screen.getAllByText('Sent')).toHaveLength(1);
  expect(mock.history.get.at(-1)?.params.after_id).toBe(40);
  expect(mock.history.post[0]?.data).toBe('{"message":"Sent"}');
  expect(box).toHaveValue('');
});
it('FR-025 drops a draft and previous messages on report switch and locks after closure', async () => {
  mock.onGet(path).reply(200, page(item(1, 'First')));
  mock.onGet('/operations/reports/r2/chat-messages').reply(200, page());
  const { rerender, ui } = mount();
  await screen.findByText('First');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Private draft' } });
  rerender(ui('r2'));
  expect(await screen.findByText(translations.empty)).toBeVisible();
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.queryByText('First')).toBeNull();
  rerender(ui('r2', true));
  expect(screen.queryByRole('textbox')).toBeNull();
});
it.each([409, 422, 429, 500])('FR-025 handles %i without replay', async (status) => {
  mock.onGet(path).reply(200, page(item(40, 'First')));
  mock.onPost(path).reply(
    status,
    {
      code:
        status === 409
          ? 'report_closed'
          : status === 429
            ? 'rate_limited'
            : status === 422
              ? 'validation_failed'
              : 'internal_error',
      request_id: 'test',
      message: 'Error',
    },
    { 'Retry-After': '30' },
  );
  mount();
  await screen.findByText('First');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Check' } });
  await userEvent.click(screen.getByRole('button', { name: translations.send }));
  if (status === 409) {
    expect(await screen.findByText(resources.en.errors.report_closed)).toBeVisible();
    expect(screen.queryByRole('textbox')).toBeNull();
  } else {
    await screen.findByRole('alert');
    expect(screen.getByRole('textbox')).toHaveValue('Check');
    if (status === 429)
      expect(screen.getByRole('button', { name: translations.send })).toBeDisabled();
    if (status === 500) await waitFor(() => expect(mock.history.get.length).toBeGreaterThan(1));
  }
  expect(mock.history.post).toHaveLength(1);
});

it('NFR-013 clears private messages after losing chat access on POST', async () => {
  mock.onGet(path).reply(200, page(item(1, 'Confidential')));
  mock.onPost(path).reply(403, { code: 'forbidden', message: 'Denied', request_id: 'test' });
  mount();
  await screen.findByText('Confidential');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Test' } });
  await userEvent.click(screen.getByRole('button', { name: translations.send }));
  await screen.findByText(translations.denied);
  expect(screen.queryByText('Confidential')).toBeNull();
  await waitFor(() => expect(client.getQueriesData({ queryKey: ['report-chat'] })).toHaveLength(0));
});

it('FR-025 loads older pages without moving the GET boundary', async () => {
  mock.onGet(path).replyOnce(200, { ...page(), meta: { total: 101, per_page: 100, page: 1 } });
  mock.onGet(path).replyOnce(200, page(item(104, 'Newest')));
  mock.onGet(path).replyOnce(200, page(item(2, 'Earlier')));
  mock.onGet(path).reply(200, page(item(105, 'Arrived')));
  mount();
  await screen.findByText('Newest');
  await userEvent.click(screen.getByRole('button', { name: translations.older }));
  await screen.findByText('Earlier');
  await userEvent.click(screen.getByRole('button', { name: translations.refresh }));
  await screen.findByText('Arrived');
  expect(mock.history.get.map((r) => r.params.page)).toEqual([1, 2, 1, 1]);
  expect(mock.history.get.at(-1)?.params.after_id).toBe(104);
});

it('FR-025 keeps the draft after a timeout even if another dispatcher sent the same text', async () => {
  mock.onGet(path).replyOnce(200, page(item(40, 'Initial')));
  mock.onGet(path).reply(200, page(item(41, 'Same', 'dispatcher'), item(42, 'Same', 'dispatcher')));
  mock.onPost(path).timeoutOnce();
  mount();
  await screen.findByText('Initial');
  const user = userEvent.setup();
  const box = screen.getByRole('textbox');
  await user.click(box);
  await user.keyboard('Same{Tab}{Enter}');
  expect(await screen.findByText(translations.unknown)).toBeVisible();
  expect(screen.getAllByText('Same', { selector: 'p' })).toHaveLength(2);
  expect(box).toHaveValue('Same');
  expect(mock.history.get.at(-1)?.params.after_id).toBe(40);
  expect(mock.history.post).toHaveLength(1);
});

it('NFR-013 ignores a late read from a prior session and removes the thread when permission changes', async () => {
  let complete!: () => void;
  mock.onGet(path).replyOnce(
    () =>
      new Promise((resolve) => {
        complete = () => resolve([200, page(item(12, 'Previous'))]);
      }),
  );
  mock.onGet(path).reply(200, page(item(13, 'New session')));
  mount();
  await waitFor(() => expect(mock.history.get).toHaveLength(1));
  act(() => {
    client.setQueryData(['me'], me('Dispatcher', { id: 'second', permissions: ['chat.use'] }));
  });
  await screen.findByText('New session');
  await act(async () => {
    complete();
  });
  expect(screen.queryByText('Previous')).toBeNull();
  act(() => {
    client.setQueryData(['me'], me('Dispatcher', { id: 'second', permissions: [] }));
  });
  await waitFor(() => expect(screen.queryByText('New session')).toBeNull());
  expect(screen.queryByRole('textbox')).toBeNull();
});
