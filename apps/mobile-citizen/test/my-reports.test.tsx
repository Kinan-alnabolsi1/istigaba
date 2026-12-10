// S3 P4: "My reports" list, report tracking and the home "active report" card (FR-010, FR-009),
// against a mocked API client.
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { HomeScreen } from '../src/components/HomeScreen';
import { MyReportsScreen, ReportDetailScreen } from '../src/features/my-reports';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  // S10: home refetches the area alerts badge on focus; focus is not driven in this suite.
  useFocusEffect: () => undefined,
}));

type Summary = Schema<'CitizenReportSummary'>;
type Report = Schema<'CitizenReport'>;

const ar = resources.ar.mobile.reports;
const en = resources.en.mobile.reports;
const status = resources.ar.reports.status;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

const OPEN_STATUSES = [
  'received',
  'under_review',
  'assigned',
  'en_route',
  'on_site',
  'mission_completed',
];

function summary(n: number, extra: Partial<Summary> = {}): Summary {
  return {
    id: `0b9f2c4a-0000-4000-8000-${String(n).padStart(12, '0')}`,
    source: 'manual',
    report_type: { id: n, category: 'الطوارئ المدنية', name: `بلاغ ${n}` },
    is_anonymous: false,
    status: 'received',
    location_text: `موقع ${n}`,
    created_at: '2026-11-12T10:00:00Z',
    ...extra,
  };
}

const FIRE: Summary = summary(1, {
  report_type: { id: 1, category: 'الطوارئ المدنية', name: 'حريق' },
  status: 'en_route',
  source: 'ai_bot',
  location_text: 'المزة، فيلات غربية',
});
const THEFT: Summary = summary(2, {
  report_type: { id: 6, category: 'البلاغات الأمنية', name: 'نشاط مشبوه' },
  status: 'under_review',
  is_anonymous: true,
  location_text: 'باب توما',
});
const ACCIDENT: Summary = summary(3, {
  report_type: { id: 5, category: 'الحوادث المرورية', name: 'حادث مروري' },
  status: 'closed',
  location_text: null,
});

function detail(extra: Partial<Report> = {}): Report {
  return {
    ...FIRE,
    id: '0b9f2c4a-1111-4222-8333-444455556666',
    description: 'حريق في مطبخ شقة سكنية',
    location: { latitude: 33.5138, longitude: 36.2765 },
    severity: 'critical',
    close_reason: null,
    closed_at: null,
    // Out of order on purpose: the screen shows them by time.
    timeline: [
      { status: 'under_review', changed_at: '2026-11-16T10:43:00Z' },
      { status: 'received', changed_at: '2026-11-16T10:42:00Z' },
      { status: 'en_route', changed_at: '2026-11-16T10:47:00Z' },
      { status: 'assigned', changed_at: '2026-11-16T10:45:00Z' },
    ],
    attachments: [
      {
        id: 'a1',
        file_type: 'image',
        mime_type: 'image/jpeg',
        size_bytes: 2_621_440,
        uploaded_at: '2026-11-16T10:42:00Z',
        download_url: 'https://files.test/a1',
      },
      {
        id: 'a2',
        file_type: 'video',
        mime_type: 'video/mp4',
        size_bytes: 512_000,
        uploaded_at: '2026-11-16T10:42:00Z',
        download_url: 'https://files.test/a2',
      },
    ],
    ...extra,
  };
}

type Options = { query?: Record<string, unknown>; path?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
let listResult: (query: Record<string, unknown>) => Promise<unknown>;
let getResult: () => Promise<unknown>;

function page(data: Summary[], pageNo = 1, total = data.length, perPage = 20) {
  return { data, meta: { page: pageNo, per_page: perPage, total } };
}

function mockApi() {
  listResult = async () => page([FIRE, THEFT, ACCIDENT]);
  getResult = async () => detail();
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/me/reports') return listResult(options?.query ?? {});
    if (method === 'get' && path === '/me/reports/{reportId}') return getResult();
    if (method === 'get' && path === '/me') return undefined;
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const listCalls = () =>
  request.mock.calls.filter((c: Call) => c[1] === '/me/reports').map((c: Call) => c[2]?.query);

beforeEach(async () => {
  await resetAll();
  mockParams = {};
  mockRouter.push.mockClear();
  await signInAs('Citizen');
  mockApi();
});

describe('FR-010 my reports list', () => {
  it('FR-010 my reports lists newest first with type, category, a status label and the source', async () => {
    await renderApp(<MyReportsScreen />);

    const fire = await screen.findByRole('button', { name: `حريق، ${status.en_route}` });
    expect(within(fire).getByText('الطوارئ المدنية')).toBeTruthy();
    expect(within(fire).getByText(status.en_route)).toBeTruthy();
    expect(within(fire).getByText('المزة، فيلات غربية')).toBeTruthy();
    expect(within(fire).getByText(new RegExp(ar.source.ai_bot))).toBeTruthy();
    expect(screen.getByText(status.closed)).toBeTruthy();
    // Status is never colour alone: each badge carries its localized label.
    expect(screen.getByText(status.under_review)).toBeTruthy();
    // Default sort is newest first; the first page is requested.
    expect(listCalls()[0]).toEqual({ sort: '-created_at', page: 1, per_page: 20 });
  });

  it('FR-009 an anonymous report shows the "identity hidden" badge to its owner', async () => {
    await renderApp(<MyReportsScreen />);

    const theft = await screen.findByRole('button', { name: `نشاط مشبوه، ${status.under_review}` });
    expect(within(theft).getByText(ar.list.identityHidden)).toBeTruthy();
    const fire = screen.getByRole('button', { name: `حريق، ${status.en_route}` });
    expect(within(fire).queryByText(ar.list.identityHidden)).toBeNull();
  });

  it('FR-010 shows the empty state when there are no reports', async () => {
    listResult = async () => page([]);
    await renderApp(<MyReportsScreen />);

    expect(await screen.findByText(ar.list.emptyTitle)).toBeTruthy();
    expect(screen.getByText(ar.list.emptyBody)).toBeTruthy();
  });

  it('FR-010 the next page loads on scroll and stops at the total', async () => {
    // Short pages keep every row rendered (FlatList virtualizes past 10 rows without a layout);
    // the meta says 22 reports at 20 per page, so a second page exists.
    const first = [summary(1), summary(2)];
    const second = [summary(21), summary(22)];
    listResult = async (query) => (query.page === 1 ? page(first, 1, 22) : page(second, 2, 22));
    await renderApp(<MyReportsScreen />);
    await screen.findByText('بلاغ 1');

    await act(async () => {
      fireEvent(screen.getByTestId('my-reports-list'), 'endReached');
    });
    expect(await screen.findByText('بلاغ 22')).toBeTruthy();
    expect(listCalls()[1]).toEqual({ sort: '-created_at', page: 2, per_page: 20 });

    await act(async () => {
      fireEvent(screen.getByTestId('my-reports-list'), 'endReached');
    });
    expect(listCalls()).toHaveLength(2);
  });

  it('FR-010 the In progress and Closed chips filter by status', async () => {
    await renderApp(<MyReportsScreen />);
    await screen.findByText('حريق');

    await fireEvent.press(screen.getByRole('radio', { name: ar.list.filterOpen }));
    await waitFor(() =>
      expect(listCalls()).toContainEqual({
        status: OPEN_STATUSES,
        sort: '-created_at',
        page: 1,
        per_page: 20,
      }),
    );
    expect(screen.getByRole('radio', { name: ar.list.filterOpen })).toBeSelected();

    await fireEvent.press(screen.getByRole('radio', { name: ar.list.filterClosed }));
    await waitFor(() =>
      expect(listCalls()).toContainEqual({
        status: ['closed'],
        sort: '-created_at',
        page: 1,
        per_page: 20,
      }),
    );
    expect(screen.getByRole('radio', { name: ar.list.filterAll })).not.toBeSelected();
  });

  it('FR-010 pull to refresh reloads the list', async () => {
    await renderApp(<MyReportsScreen />);
    await screen.findByText('حريق');
    const before = listCalls().length;

    await act(async () => {
      fireEvent(screen.getByTestId('my-reports-list'), 'refresh');
    });

    await waitFor(() => expect(listCalls().length).toBeGreaterThan(before));
  });

  it('FR-010 a card opens its tracking screen', async () => {
    await renderApp(<MyReportsScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: `حريق، ${status.en_route}` }));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: FIRE.id },
    });
  });

  it('FR-010 a failed load shows the localized error and retries', async () => {
    let fail = true;
    listResult = async () => {
      if (fail) throw apiError(0, 'network_error');
      return page([FIRE]);
    };
    await renderApp(<MyReportsScreen />);

    expect(await screen.findByText(ar.list.loadError, {}, { timeout: 5000 })).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: ar.form.retry }));
    expect(await screen.findByText('حريق')).toBeTruthy();
  });
});

describe('FR-010 report tracking', () => {
  beforeEach(() => {
    mockParams = { id: '0b9f2c4a-1111-4222-8333-444455556666' };
  });

  it('FR-010 report detail shows the summary, short id, severity and the timeline in order', async () => {
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByText('حريق في مطبخ شقة سكنية')).toBeTruthy();
    expect(screen.getByText(ar.detail.tracking)).toBeTruthy();
    expect(screen.getByText('‎#0B9F2C4A')).toBeTruthy();
    expect(
      screen.getByText(fill(ar.detail.severity, { level: ar.severity.critical })),
    ).toBeTruthy();
    expect(
      screen.getByText(`الطوارئ المدنية · ${fill(ar.detail.via, { source: ar.source.ai_bot })}`),
    ).toBeTruthy();
    expect(request).toHaveBeenCalledWith('get', '/me/reports/{reportId}', {
      path: { reportId: '0b9f2c4a-1111-4222-8333-444455556666' },
    });

    const done = screen.getAllByTestId(/^timeline-(done|current)-/).map((n) => n.props.testID);
    expect(done).toEqual([
      'timeline-done-received',
      'timeline-done-under_review',
      'timeline-done-assigned',
      'timeline-current-en_route',
    ]);
    expect(
      within(screen.getByTestId('timeline-current-en_route')).getByText(ar.detail.currentStatus),
    ).toBeTruthy();
    // The forward states are listed greyed out, without a time.
    const pending = screen.getAllByTestId(/^timeline-pending-/).map((n) => n.props.testID);
    expect(pending).toEqual([
      'timeline-pending-on_site',
      'timeline-pending-mission_completed',
      'timeline-pending-closed',
    ]);
  });

  it('FR-010 report detail shows the close reason when closed and no forward states', async () => {
    getResult = async () =>
      detail({
        status: 'closed',
        severity: null,
        close_reason: 'تم إخماد الحريق',
        closed_at: '2026-11-16T12:00:00Z',
        timeline: [
          { status: 'received', changed_at: '2026-11-16T10:42:00Z' },
          { status: 'closed', changed_at: '2026-11-16T12:00:00Z' },
        ],
      });
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByText(ar.detail.closeReason)).toBeTruthy();
    expect(screen.getByText('تم إخماد الحريق')).toBeTruthy();
    expect(screen.getByTestId('timeline-current-closed')).toBeTruthy();
    expect(screen.queryAllByTestId(/^timeline-pending-/)).toHaveLength(0);
    expect(screen.queryByText(new RegExp(ar.detail.severity.split(':')[0]!))).toBeNull();
  });

  it('FR-010 report detail lists the attachments as metadata (kind and size)', async () => {
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByText(ar.detail.attachments)).toBeTruthy();
    expect(screen.getByText(fill(ar.detail.sizeMb, { size: '2.5' }))).toBeTruthy();
    expect(screen.getByText(fill(ar.detail.sizeKb, { size: 500 }))).toBeTruthy();
    expect(screen.getByText(ar.attachmentKind.image)).toBeTruthy();
    expect(screen.getByText(ar.attachmentKind.video)).toBeTruthy();
    // Metadata only: download_url is never shown.
    expect(screen.queryByText(/files\.test/)).toBeNull();
  });

  it('FR-010 report detail without attachments says so', async () => {
    getResult = async () => detail({ attachments: [] });
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByText(ar.detail.noAttachments)).toBeTruthy();
  });

  it('FR-009 an anonymous report shows the "identity hidden" badge on its tracking screen', async () => {
    getResult = async () => detail({ is_anonymous: true });
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByText(ar.list.identityHidden)).toBeTruthy();
  });

  it('FR-010 a report that is not the caller\'s (404) shows "not found"', async () => {
    getResult = async () => {
      throw apiError(404, 'not_found');
    };
    await renderApp(<ReportDetailScreen />);

    expect(await screen.findByText(ar.detail.notFound)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.form.retry })).toBeNull();
  });

  it('NFR-022 report tracking switches to English', async () => {
    await renderApp(<ReportDetailScreen />);
    await screen.findByText(ar.detail.tracking);

    await act(async () => useLanguageStore.getState().setLanguage('en'));

    expect(await screen.findByText(en.detail.tracking)).toBeTruthy();
    expect(screen.getByText(resources.en.reports.status.en_route)).toBeTruthy();
    expect(
      screen.getByText(fill(en.detail.severity, { level: en.severity.critical })),
    ).toBeTruthy();
    // Type and category names are stored Arabic data (S2 Q12).
    expect(screen.getByText('حريق')).toBeTruthy();
  });
});

describe('FR-010 home active report', () => {
  it('FR-010 home shows the newest open report and opens its tracking screen', async () => {
    listResult = async () => page([FIRE], 1, 3, 1);
    await renderApp(<HomeScreen />);

    const card = await screen.findByRole('button', { name: new RegExp(ar.home.activeReport) });
    expect(within(card).getByText(status.en_route)).toBeTruthy();
    expect(within(card).getByText('حريق · المزة، فيلات غربية')).toBeTruthy();
    expect(listCalls()).toContainEqual({
      status: OPEN_STATUSES,
      sort: '-created_at',
      page: 1,
      per_page: 1,
    });

    await fireEvent.press(card);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: FIRE.id },
    });
  });

  it('FR-010 home hides the active report card when every report is closed', async () => {
    listResult = async () => page([]);
    await renderApp(<HomeScreen />);
    await screen.findByText(ar.home.manualTitle);
    await waitFor(() => expect(listCalls()).toHaveLength(1));

    expect(screen.queryByText(ar.home.activeReport)).toBeNull();
  });
});
