// S9 P2: entry points to the chat (plan §7 P2). "Chat with the operations room" on report tracking
// (design 05) and on "SOS sent" (design 07) opens /chat/[reportId] with that report's id; the chat
// route checks the id before any request. The thread UI itself is covered by chat-screen.test.tsx.
// RNTL 14 events are async (they run in an async act), so every fireEvent is awaited.
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useQueryClient } from '@tanstack/react-query';
import type * as ReactModule from 'react';
import { useState, type ReactNode } from 'react';
import { BackHandler } from 'react-native';
import { ChatScreen } from '../src/features/chat';
import { chatApi } from '../src/features/chat/api/chat.api';
import { parseReportId } from '../src/features/chat/screens/ChatScreen';
import { ReportDetailScreen } from '../src/features/my-reports';
import { myReportsApi } from '../src/features/my-reports/api/myReports.api';
import { SosSentScreen } from '../src/features/sos';
import { useLanguageStore } from '../src/stores/language.store';
import { CHAT_REPORT_ID, chatPage, thread } from './chat-fixtures';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string | string[] | undefined> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof ReactModule>('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});

type Report = Schema<'CitizenReport'>;

const ar = resources.ar;
const en = resources.en;
const SOS_ID = '5e2a91c7-1111-4222-8333-444455556666';

function report(extra: Partial<Report> = {}): Report {
  return {
    id: CHAT_REPORT_ID,
    source: 'manual',
    report_type: { id: 4, name: 'نشاط مشبوه', category: 'أمن' },
    is_anonymous: true,
    status: 'under_review',
    location_text: 'المزة',
    created_at: new Date().toISOString(),
    description: 'شخص يحاول فتح أبواب السيارات.',
    severity: 'medium',
    location: null,
    timeline: [{ status: 'received', changed_at: new Date().toISOString() }],
    attachments: [],
    ...extra,
  } as Report;
}

/** Puts the report in the cache the way the SOS countdown does after a 201. */
function Seeded({ data, children }: { data: Report; children: ReactNode }) {
  const client = useQueryClient();
  useState(() => client.setQueryData(['my-reports', 'detail', data.id], data));
  return <>{children}</>;
}

let getSpy: jest.SpyInstance;
let listSpy: jest.SpyInstance;

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  mockParams = {};
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  getSpy = jest.spyOn(myReportsApi, 'get').mockResolvedValue(report());
  listSpy = jest.spyOn(chatApi, 'list').mockResolvedValue(chatPage(thread));
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation(() => ({ remove: () => undefined }) as never);
});

describe('FR-025 FR-010 chat button on report tracking (design 05)', () => {
  it('FR-025 FR-010 opens /chat/[reportId] with the tracked report id', async () => {
    mockParams = { id: CHAT_REPORT_ID };
    await renderApp(<ReportDetailScreen />);

    const button = await screen.findByRole('button', { name: ar.mobile.chat.open });
    await fireEvent.press(button);

    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/chat/[reportId]',
      params: { reportId: CHAT_REPORT_ID },
    });
  });

  it('FR-025 D-18 Q7 is shown for a closed report too (the chat is read-only there)', async () => {
    getSpy.mockResolvedValue(report({ status: 'closed', closed_at: new Date().toISOString() }));
    mockParams = { id: CHAT_REPORT_ID };
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByRole('button', { name: ar.mobile.chat.open })).toBeTruthy();
  });

  it('FR-025 is not shown while the report loads or when it is not found', async () => {
    getSpy.mockImplementation(() => new Promise(() => {}));
    mockParams = { id: CHAT_REPORT_ID };
    const view = await renderApp(<ReportDetailScreen />);
    expect(screen.queryByTestId('open-chat')).toBeNull();
    await view.unmount();

    getSpy.mockRejectedValue(apiError(404, 'not_found'));
    await renderApp(<ReportDetailScreen />);
    expect(await screen.findByText(ar.mobile.reports.detail.notFound)).toBeTruthy();
    expect(screen.queryByTestId('open-chat')).toBeNull();
  });

  it('FR-025 NFR-022 reads "Chat with the operations room" in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    mockParams = { id: CHAT_REPORT_ID };
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByRole('button', { name: en.mobile.chat.open })).toBeTruthy();
  });

  it('FR-010 the rest of tracking is unchanged: Back still goes back', async () => {
    mockParams = { id: CHAT_REPORT_ID };
    await renderApp(<ReportDetailScreen />);
    await screen.findByRole('button', { name: ar.mobile.chat.open });

    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('FR-025 FR-006 chat button on "SOS sent" (design 07)', () => {
  async function renderSent(language: 'ar' | 'en' = 'ar') {
    useLanguageStore.getState().setLanguage(language);
    const sos = report({ id: SOS_ID, source: 'sos', is_anonymous: false, severity: 'critical' });
    mockParams = { id: SOS_ID };
    return renderApp(
      <Seeded data={sos}>
        <SosSentScreen />
      </Seeded>,
    );
  }

  it('FR-025 FR-006 opens /chat/[reportId] with the SOS report id', async () => {
    await renderSent();

    await fireEvent.press(screen.getByRole('button', { name: ar.mobile.chat.open }));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/chat/[reportId]',
      params: { reportId: SOS_ID },
    });
  });

  it('FR-025 FR-006 sits above "Track report status", which still opens tracking', async () => {
    await renderSent();
    const buttons = screen
      .getAllByRole('button')
      .map((button) => button.props.accessibilityLabel as string | undefined);
    const chat = buttons.indexOf(ar.mobile.chat.open);
    const track = buttons.indexOf(ar.mobile.sos.sent.track);
    expect(chat).toBeGreaterThanOrEqual(0);
    expect(chat).toBeLessThan(track);

    await fireEvent.press(screen.getByRole('button', { name: ar.mobile.sos.sent.track }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: SOS_ID },
    });
  });

  it('FR-025 FR-006 is not shown without a report id (as "Track report status")', async () => {
    mockParams = {};
    await renderApp(<SosSentScreen />);
    expect(screen.queryByTestId('open-chat')).toBeNull();
    expect(screen.queryByRole('button', { name: ar.mobile.sos.sent.track })).toBeNull();
  });

  it('FR-006 Back on "SOS sent" still goes home, not to the chat', async () => {
    await renderSent('en');
    expect(screen.getByRole('button', { name: en.mobile.chat.open })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: en.mobile.sos.errors.backHome }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });
});

describe('FR-025 chat route /chat/[reportId]', () => {
  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['not a UUID', 'abc'],
    ['an array', [CHAT_REPORT_ID, CHAT_REPORT_ID]],
  ])('FR-025 a %s report id shows "cannot open" and sends no request', async (_label, value) => {
    mockParams = { reportId: value };
    await renderApp(<ChatScreen />);

    expect(screen.getByText(ar.mobile.chat.invalidLink)).toBeTruthy();
    expect(screen.getByText(ar.mobile.chat.title)).toBeTruthy();
    expect(getSpy).not.toHaveBeenCalled();
    expect(listSpy).not.toHaveBeenCalled();
  });

  it('FR-025 parseReportId accepts a UUID only', () => {
    expect(parseReportId(CHAT_REPORT_ID)).toBe(CHAT_REPORT_ID);
    expect(parseReportId(CHAT_REPORT_ID.toUpperCase())).toBe(CHAT_REPORT_ID.toUpperCase());
    expect(parseReportId(`${CHAT_REPORT_ID}x`)).toBeUndefined();
    expect(parseReportId(undefined)).toBeUndefined();
  });

  it('FR-025 a valid id loads the report and the thread for that id', async () => {
    mockParams = { reportId: CHAT_REPORT_ID };
    await renderApp(<ChatScreen />);

    expect(await screen.findByTestId('chat-list')).toBeTruthy();
    expect(getSpy).toHaveBeenCalledWith(CHAT_REPORT_ID);
    expect(listSpy).toHaveBeenCalledWith(CHAT_REPORT_ID, { page: 1, per_page: 100 });
  });

  it('FR-025 shows the loading state until both have loaded', async () => {
    listSpy.mockImplementation(() => new Promise(() => {}));
    mockParams = { reportId: CHAT_REPORT_ID };
    await renderApp(<ChatScreen />);

    expect(screen.getByText(ar.mobile.chat.loading)).toBeTruthy();
    // The report loads (its status pill appears in the header) while the thread is still pending:
    // still loading, no thread yet.
    expect(await screen.findByText(ar.reports.status.under_review)).toBeTruthy();
    expect(screen.getByText(ar.mobile.chat.loading)).toBeTruthy();
    expect(screen.queryByTestId('chat-list')).toBeNull();
  });

  it('FR-025 a report that is not the caller’s reads "not found"', async () => {
    getSpy.mockRejectedValue(apiError(404, 'not_found'));
    listSpy.mockRejectedValue(apiError(404, 'not_found'));
    mockParams = { reportId: CHAT_REPORT_ID };
    await renderApp(<ChatScreen />);

    expect(await screen.findByText(ar.mobile.chat.notFound)).toBeTruthy();
    expect(listSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-025 a load error offers "Try again", which loads again', async () => {
    listSpy.mockRejectedValue(apiError(403, 'forbidden'));
    mockParams = { reportId: CHAT_REPORT_ID };
    await renderApp(<ChatScreen />);

    expect(await screen.findByText(ar.mobile.chat.loadError)).toBeTruthy();
    expect(screen.getByText(ar.errors.forbidden)).toBeTruthy();

    listSpy.mockResolvedValue(chatPage(thread));
    await fireEvent.press(screen.getByRole('button', { name: ar.mobile.chat.retry }));
    expect(await screen.findByTestId('chat-list')).toBeTruthy();
  });

  it('FR-025 Back returns to the screen that opened the chat', async () => {
    mockParams = { reportId: CHAT_REPORT_ID };
    await renderApp(<ChatScreen />);
    await screen.findByTestId('chat-list');

    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('FR-025 NFR-022 English: title and "cannot open" state', async () => {
    useLanguageStore.getState().setLanguage('en');
    mockParams = {};
    await renderApp(<ChatScreen />);

    expect(screen.getByText(en.mobile.chat.title)).toBeTruthy();
    expect(screen.getByText(en.mobile.chat.invalidLink)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('back-arrow-left')).toBeTruthy());
  });
});
