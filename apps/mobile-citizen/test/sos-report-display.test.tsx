// S5 P4 (T7): SOS reports in "My reports", the home "Your active report" card and tracking.
// Owner decision 7: an SOS has no location_text, so tracking shows "Location attached" + coordinates
// or "No location", read only from CitizenReport.location. Q4: the list summary has no location
// field (gap S5-G3), so the list row and the active card show no location line at all.
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { HomeScreen } from '../src/components/HomeScreen';
import { MyReportsScreen, ReportDetailScreen } from '../src/features/my-reports';
import { sosApi } from '../src/features/sos/api/sos.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { renderApp, resetAll, signInAs } from './fixtures';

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
const arStatus = resources.ar.reports.status;
const enStatus = resources.en.reports.status;
const ID = '0b9f2c4a-1111-4222-8333-444455556666';
const POINT = { latitude: 33.51384, longitude: 36.27651 };
const COORDS = '‎33.5138, 36.2765';

const SOS: Summary = {
  id: ID,
  source: 'sos',
  // S3 D1: the stored Arabic type name in both languages.
  report_type: { id: 99, category: 'طلب طوارئ', name: 'SOS عام' },
  is_anonymous: false,
  status: 'received',
  location_text: null,
  created_at: '2026-11-12T10:00:00Z',
};

function sosDetail(extra: Partial<Report> = {}): Report {
  return {
    ...SOS,
    description: null,
    location: POINT,
    severity: 'critical',
    close_reason: null,
    closed_at: null,
    timeline: [{ status: 'received', changed_at: '2026-11-12T10:00:00Z' }],
    attachments: [],
    ...extra,
  };
}

let listResult: () => Promise<unknown>;
let getResult: () => Promise<unknown>;
const page = (data: Summary[]) => ({ data, meta: { page: 1, per_page: 20, total: data.length } });

beforeEach(async () => {
  await resetAll();
  mockParams = {};
  mockRouter.push.mockClear();
  await signInAs('Citizen');
  listResult = async () => page([SOS]);
  getResult = async () => sosDetail();
  jest.spyOn(api, 'request').mockImplementation((async (method: string, path: string) => {
    if (method === 'get' && path === '/me/reports') return listResult();
    if (method === 'get' && path === '/me/reports/{reportId}') return getResult();
    throw new Error(`unexpected ${method} ${path}`);
  }) as never);
  jest.spyOn(sosApi, 'getPublicSettings').mockResolvedValue({ sos_cancel_timeout_seconds: 5 });
});

type Element = ReturnType<typeof screen.getByTestId>;

/** Every rendered text inside `root`, flattened (host Text elements). */
function texts(root: Element): string[] {
  return within(root)
    .queryAllByText(/[\s\S]*/)
    .map((node) => {
      const children = ([] as unknown[]).concat(node.props.children);
      return children
        .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
        .join('');
    });
}

function expectNoEmptyOrNullText(root: Element) {
  for (const value of texts(root)) {
    expect(value.trim()).not.toBe('');
    expect(value).not.toMatch(/\b(null|undefined|NaN)\b/);
  }
}

const LOCATION_WORDS = [
  ar.location.attached,
  ar.location.none,
  en.location.attached,
  en.location.none,
];

function expectNoLocationLine(root: Element) {
  const all = texts(root).join('\n');
  for (const word of LOCATION_WORDS) expect(all).not.toContain(word);
  expect(all).not.toMatch(/\d+\.\d{3,}/);
}

describe('FR-010 FR-006 SOS reports in my reports (design 04, Q4)', () => {
  it('FR-010 FR-006 an SOS row shows the type, category, status, date and the "SOS" source', async () => {
    await renderApp(<MyReportsScreen />);

    const row = await screen.findByRole('button', { name: `SOS عام، ${arStatus.received}` });
    expect(within(row).getByText('SOS عام')).toBeTruthy();
    expect(within(row).getByText('طلب طوارئ')).toBeTruthy();
    expect(within(row).getByText(arStatus.received)).toBeTruthy();
    expect(within(row).getByText(/· SOS$/)).toBeTruthy();
  });

  it('FR-010 Q4 an SOS row has no location line and never invents one', async () => {
    await renderApp(<MyReportsScreen />);
    const row = await screen.findByRole('button', { name: new RegExp('SOS عام') });

    expectNoLocationLine(row);
    expectNoEmptyOrNullText(row);
  });

  it('FR-010 Q4 an SOS row with location_text missing or blank shows no empty location line', async () => {
    const withoutKey: Partial<Summary> = { ...SOS };
    delete withoutKey.location_text;
    listResult = async () =>
      page([
        withoutKey as Summary,
        { ...SOS, id: '0b9f2c4a-2222-4222-8333-444455556666', location_text: '   ' },
      ]);
    await renderApp(<MyReportsScreen />);

    const rows = await screen.findAllByRole('button', { name: new RegExp('SOS عام') });
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expectNoLocationLine(row);
      expectNoEmptyOrNullText(row);
    }
  });

  it('FR-010 an SOS row follows its status (closed)', async () => {
    listResult = async () => page([{ ...SOS, status: 'closed' }]);
    await renderApp(<MyReportsScreen />);

    const row = await screen.findByRole('button', { name: `SOS عام، ${arStatus.closed}` });
    expect(within(row).getByText(arStatus.closed)).toBeTruthy();
  });

  it('NFR-022 an SOS row in English keeps the stored Arabic type name and localizes the rest', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<MyReportsScreen />);

    const row = await screen.findByRole('button', { name: `SOS عام, ${enStatus.received}` });
    expect(within(row).getByText(enStatus.received)).toBeTruthy();
    expect(within(row).getByText(/· SOS$/)).toBeTruthy();
    expectNoLocationLine(row);
  });
});

describe('FR-010 FR-006 home active report card with an SOS (Q4)', () => {
  it('FR-010 the active SOS card shows the type and the status and opens tracking', async () => {
    await renderApp(<HomeScreen />);

    const card = await screen.findByRole('button', { name: new RegExp(ar.home.activeReport) });
    expect(within(card).getByText('SOS عام')).toBeTruthy();
    expect(within(card).getByText(arStatus.received)).toBeTruthy();
    expect(within(card).getByText(ar.home.activeReport)).toBeTruthy();

    await fireEvent.press(card);
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/reports/[id]', params: { id: ID } });
  });

  it('FR-010 Q4 the active SOS card hides the location line: no separator, no status, no coordinates', async () => {
    await renderApp(<HomeScreen />);
    const card = await screen.findByRole('button', { name: new RegExp(ar.home.activeReport) });

    expect(texts(card).join('\n')).not.toContain(' · ');
    expectNoLocationLine(card);
    expectNoEmptyOrNullText(card);
    expect(card.props.accessibilityLabel).toBe(
      `${ar.home.activeReport}: SOS عام, ${arStatus.received}`,
    );
  });

  it('FR-010 Q4 the card reads only CitizenReportSummary: a location outside the summary contract is ignored', async () => {
    // Not a contract field of the summary: the card must not use it even if a server sent it.
    listResult = async () => page([{ ...SOS, location: POINT } as Summary]);
    await renderApp(<HomeScreen />);
    const card = await screen.findByRole('button', { name: new RegExp(ar.home.activeReport) });

    expectNoLocationLine(card);
  });

  it('FR-010 a blank location_text adds no separator to the active card title', async () => {
    listResult = async () => page([{ ...SOS, location_text: '  ' }]);
    await renderApp(<HomeScreen />);
    const card = await screen.findByRole('button', { name: new RegExp(ar.home.activeReport) });

    expect(within(card).getByText('SOS عام')).toBeTruthy();
    expect(texts(card).join('\n')).not.toContain(' · ');
  });
});

describe('FR-010 FR-006 SOS report tracking (design 05, owner decision 7)', () => {
  beforeEach(() => {
    mockParams = { id: ID };
  });

  async function renderTracking(language: 'ar' | 'en' = 'ar') {
    useLanguageStore.getState().setLanguage(language);
    await renderApp(<ReportDetailScreen />);
    return screen.findByTestId('report-summary');
  }

  it('FR-010 an SOS with a location shows "Location attached" with the coordinates', async () => {
    const card = await renderTracking();

    const line = within(card).getByTestId('report-location-attached');
    expect(within(line).getByText(ar.location.attached)).toBeTruthy();
    expect(within(line).getByText(COORDS)).toBeTruthy();
    expect(within(card).queryByText(ar.location.none)).toBeNull();
    expect(within(card).getByText(new RegExp(ar.severity.critical))).toBeTruthy();
  });

  it('FR-010 an SOS without a location shows "No location" and no coordinates', async () => {
    getResult = async () => sosDetail({ location: null });
    const card = await renderTracking();

    const line = within(card).getByTestId('report-location-none');
    expect(within(line).getByText(ar.location.none)).toBeTruthy();
    expect(within(card).queryByText(ar.location.attached)).toBeNull();
    expect(texts(card).join('\n')).not.toMatch(/\d+\.\d{3,}/);
  });

  it('FR-010 a location key missing from the response reads as "No location"', async () => {
    const withoutLocation: Partial<Report> = sosDetail();
    delete withoutLocation.location;
    getResult = async () => withoutLocation;
    const card = await renderTracking();

    expect(within(card).getByText(ar.location.none)).toBeTruthy();
  });

  it('FR-010 the location status is never inferred from a description or an address', async () => {
    getResult = async () =>
      sosDetail({ location: null, description: 'وصف', location_text: 'باب توما' });
    const card = await renderTracking();

    expect(within(card).getByText(ar.location.none)).toBeTruthy();
    expect(within(card).queryByText(ar.location.attached)).toBeNull();
    // The address and the description are still shown: they are real data, kept apart from the status.
    expect(within(card).getByText('باب توما')).toBeTruthy();
    expect(within(card).getByText('وصف')).toBeTruthy();
  });

  it('FR-010 a missing address is not read as a missing location', async () => {
    getResult = async () => sosDetail({ location_text: null, description: null });
    const card = await renderTracking();

    expect(within(card).getByText(ar.location.attached)).toBeTruthy();
    expect(within(card).getByText(COORDS)).toBeTruthy();
  });

  it.each([
    ['no description, an address', { description: null, location_text: 'المزة' }],
    ['a description, no address', { description: 'دخان كثيف', location_text: null }],
    ['neither', { description: null, location_text: null }],
    ['blank strings', { description: '   ', location_text: '' }],
  ])(
    'FR-010 with %s the summary shows only what exists, never null, undefined or an empty row',
    async (_label, extra) => {
      getResult = async () => sosDetail({ location: null, ...extra });
      const card = await renderTracking();

      expectNoEmptyOrNullText(card);
      expect(within(card).getByText(ar.location.none)).toBeTruthy();
      if (extra.location_text?.trim())
        expect(within(card).getByText(extra.location_text)).toBeTruthy();
      if (extra.description?.trim()) expect(within(card).getByText(extra.description)).toBeTruthy();
      if (!extra.location_text?.trim())
        expect(within(card).queryByTestId('report-address')).toBeNull();
    },
  );

  it('FR-010 a manual report keeps the S3 summary: its address line and no SOS location status', async () => {
    getResult = async () =>
      sosDetail({
        source: 'manual',
        report_type: { id: 1, category: 'الطوارئ المدنية', name: 'حريق' },
        location_text: 'المزة، فيلات غربية',
        description: 'حريق في مطبخ',
      });
    const card = await renderTracking();

    expect(within(card).getByText('المزة، فيلات غربية')).toBeTruthy();
    expect(within(card).queryByText(ar.location.attached)).toBeNull();
    expect(within(card).queryByText(ar.location.none)).toBeNull();
  });

  it('NFR-022 English: "Location attached" / "No location", coordinates stay left to right', async () => {
    const card = await renderTracking('en');
    expect(within(card).getByText(en.location.attached)).toBeTruthy();
    expect(within(card).getByText(COORDS)).toBeTruthy();
  });

  it('NFR-022 English without a location shows "No location"', async () => {
    getResult = async () => sosDetail({ location: null });
    const card = await renderTracking('en');
    await waitFor(() => expect(within(card).getByText(en.location.none)).toBeTruthy());
  });

  it('NFR-022 the location line uses logical alignment (RTL safe)', async () => {
    const card = await renderTracking();
    const label = within(card).getByText(ar.location.attached);
    expect(String(label.props.className)).toMatch(/\btext-start\b/);
  });
});
