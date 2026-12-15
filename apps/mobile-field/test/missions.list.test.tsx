// S7 P1 + close-out (TB-S7-2, TB-S7-3): tabs, missions list, History tab and the header availability
// chip (FR-031, FR-021, NFR-013, NFR-022; designs 02, 08, 10 (tab bar)), against a mocked API client
// in the contract shape (listFieldAssignments with active=true/false, FieldAssignmentSummary with
// completed_at/cancelled_at, getMyFieldUnit). The server orders both lists (S7-G3): Active by
// severity then oldest assignment, History newest first; the app keeps that order. Realtime is
// covered in missions.realtime.test.tsx; here the lists refetch on tab focus, foreground and pull.
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import MissionsRoute from '../app/(tabs)/index';
import TabsLayout from '../app/(tabs)/_layout';
import UnitRoute from '../app/(tabs)/unit';
import { MissionsScreen } from '../src/features/missions';
import { missionsApi } from '../src/features/missions/api/missions.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { LRI, PDI, apiError, countOf, isolated, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockTabScreens: { name: string; title: string }[] = [];
// The last focus callback each screen registered; calling it again simulates a return to the tab.
const mockFocusEffects: (() => void | (() => void))[] = [];
jest.mock('expo-router', () => {
  // Records the tabs the layout declares (Tabs renders its screens, Tabs.Screen draws nothing).
  function Tabs({ children }: { children: ReactNode }) {
    return children;
  }
  Tabs.Screen = function TabScreen({
    name,
    options,
  }: {
    name: string;
    options: { title: string };
  }) {
    mockTabScreens.push({ name, title: options.title });
    return null;
  };
  const { useEffect } = jest.requireActual<typeof ReactModule>('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({}),
    Tabs,
    useFocusEffect: (effect: () => void | (() => void)) => {
      if (!mockFocusEffects.includes(effect)) mockFocusEffects.push(effect);
      useEffect(() => effect(), [effect]);
    },
  };
});

type Summary = Schema<'FieldAssignmentSummary'>;
type Severity = NonNullable<Summary['report']['severity']>;

const ar = resources.ar.mobile.missions;
const en = resources.en.mobile.missions;
const sevAr = resources.ar.mobile.reports.severity;
const light = colorsFor('light', 'field');
const dark = colorsFor('dark', 'field');

const today = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const earlierThisYear = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() === 0 ? 1 : 0, 14, 16, 22).toISOString();
};

function mission(
  n: number,
  severity: Severity | null,
  extra: Partial<Summary> = {},
  report: Partial<Summary['report']> = {},
): Summary {
  return {
    id: `4a1e0c2d-0000-4000-8000-${String(n).padStart(12, '0')}`,
    report_id: `0b9f2c4a-${String(n).padStart(4, '0')}-4000-8000-000000000000`,
    mission_status: 'assigned',
    assigned_at: today(9, n),
    report: {
      report_type: { id: n, category: 'الطوارئ المدنية', name: `مهمة ${n}` },
      severity,
      status: 'assigned',
      location_text: `موقع ${n}`,
      location: { latitude: 33.5138, longitude: 36.2765 },
      ...report,
    },
    ...extra,
  };
}

// Design 02: an en-route fire (critical) and an assigned gas leak (high).
const FIRE = mission(
  1,
  'critical',
  {
    mission_status: 'en_route',
    assigned_at: today(22, 45),
    report_id: '0b9f2c4a-1111-4000-8000-000000000001',
  },
  {
    report_type: { id: 1, category: 'الطوارئ المدنية', name: 'حريق' },
    status: 'en_route',
    location_text: 'المزة، فيلات غربية، بناء 14، الطابق الثالث',
  },
);
const GAS = mission(
  2,
  'high',
  { assigned_at: today(22, 52), report_id: 'c41e77a2-2222-4000-8000-000000000002' },
  {
    report_type: { id: 2, category: 'الطوارئ المدنية', name: 'تسرب غاز' },
    location_text: 'المزة، قرب ساحة المواساة، بناء الياسمين',
  },
);

const yesterday = (h: number, m: number) => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

// Design 08: finished missions of the unit, newest first as the server returns them (S7-G3/G4).
const DONE_TODAY = mission(
  71,
  'critical',
  {
    mission_status: 'mission_completed',
    assigned_at: today(22, 45),
    completed_at: today(23, 28),
    report_id: '0b9f2c4a-7171-4000-8000-000000000071',
  },
  {
    report_type: { id: 1, category: 'الطوارئ المدنية', name: 'حريق منتهٍ' },
    status: 'mission_completed',
  },
);
const CANCELLED_TODAY = mission(
  72,
  'high',
  {
    mission_status: 'cancelled',
    assigned_at: today(18, 50),
    cancelled_at: today(19, 14),
    report_id: '3a77d0e5-7272-4000-8000-000000000072',
  },
  { report_type: { id: 3, category: 'الطوارئ المدنية', name: 'انهيار ملغى' }, status: 'assigned' },
);
const DONE_YESTERDAY = mission(
  73,
  'medium',
  { mission_status: 'mission_completed', completed_at: yesterday(9, 40) },
  { report_type: { id: 4, category: 'الطوارئ المدنية', name: 'فيضان منتهٍ' }, status: 'closed' },
);
const DONE_OLDER = mission(
  74,
  'low',
  { mission_status: 'mission_completed', completed_at: earlierThisYear() },
  { report_type: { id: 5, category: 'الطوارئ المدنية', name: 'حاوية منتهية' }, status: 'closed' },
);

type Options = { query?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
let items: Summary[];
/** The unit's finished missions: what `active=false` returns, newest first. */
let history: Summary[];
let listResult: (query: Record<string, unknown>) => Promise<unknown>;
/** The server's answer to GET /field/unit (getMyFieldUnit, TB-S7-2). */
let unitResult: () => Promise<unknown>;
const unitFromServer = (availability: 'available' | 'busy' | 'offline') => ({
  id: 3,
  name: 'إطفاء المزة 3',
  unit_type: 'الدفاع المدني',
  availability,
  location: null,
  location_updated_at: null,
});

function page(data: Summary[], pageNo = 1, total = data.length) {
  return { data, meta: { page: pageNo, per_page: 20, total } };
}

function mockApi() {
  items = [GAS, FIRE];
  history = [DONE_TODAY, CANCELLED_TODAY, DONE_YESTERDAY, DONE_OLDER];
  listResult = async (query) => page(query.active === false ? history : items);
  unitResult = async () => unitFromServer('busy');
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/field/assignments') return listResult(options?.query ?? {});
    if (method === 'get' && path === '/field/unit') return unitResult();
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const listCalls = () =>
  request.mock.calls
    .filter((c: Call) => c[1] === '/field/assignments')
    .map((c: Call) => c[2]?.query);
const card = (m: Summary) => screen.getByTestId(`mission-${m.id}`);
const cardIds = () =>
  screen.getAllByTestId(/^mission-[0-9a-f-]+$/).map((c) => String(c.props.testID).slice(8));
const declaredTabs = () => [...new Map(mockTabScreens.map((s) => [s.name, s])).values()];

let appStateListeners: Set<(state: AppStateStatus) => void>;
function setAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}
async function moveAppTo(state: AppStateStatus) {
  setAppState(state);
  await act(async () => {
    for (const listener of [...appStateListeners]) listener(state);
  });
}

beforeEach(async () => {
  await resetAll();
  mockRouter.push.mockClear();
  mockTabScreens.length = 0;
  mockFocusEffects.length = 0;
  setAppState('active');
  appStateListeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.add(fn);
    return { remove: () => appStateListeners.delete(fn) } as never;
  });
  await signInAs('Field Unit Representative', {
    field_unit: { id: 3, name: 'إطفاء المزة 3', unit_type: 'الدفاع المدني' },
  });
  mockApi();
});

describe('FR-031 missions api', () => {
  it('FR-031 lists the unit assignments on the contract path with active, page and per_page', async () => {
    await expect(missionsApi.list({ active: true, page: 1, per_page: 20 })).resolves.toEqual(
      page(items),
    );
    expect(request.mock.calls.map((c: Call) => [c[0], c[1], c[2]])).toEqual([
      ['get', '/field/assignments', { query: { active: true, page: 1, per_page: 20 } }],
    ]);
  });
});

describe('FR-031 field tab bar', () => {
  it('FR-031 the tab bar is Missions, Unit, Notifications, Account (owner Q1; Home is gone)', async () => {
    await renderApp(<TabsLayout />);
    expect(declaredTabs().map((s) => s.name)).toEqual([
      'index',
      'unit',
      'notifications',
      'profile',
    ]);
    expect(declaredTabs().map((s) => s.title)).toEqual([
      resources.ar.mobile.tabs.missions,
      resources.ar.mobile.tabs.unit,
      resources.ar.mobile.tabs.notifications,
      resources.ar.mobile.tabs.profile,
    ]);
    expect(resources.ar.mobile.tabs.missions).toBe('المهام');
    expect(resources.ar.mobile.tabs.unit).toBe('الوحدة');
  });

  it('NFR-022 the tab labels read in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<TabsLayout />);
    expect(declaredTabs().map((s) => s.title)).toEqual([
      'Missions',
      'Unit',
      'Notifications',
      'My account',
    ]);
  });

  it('FR-031 the first tab route renders the missions list', async () => {
    await renderApp(<MissionsRoute />);
    expect(await screen.findByText('حريق')).toBeTruthy();
  });

  // P5a replaced P1's interim notice with the unit screen (test/unit.test.tsx); TB-S7-2 reads the
  // unit's state when the tab opens (getMyFieldUnit).
  it('FR-031 FR-021 the unit tab exists with its app bar and reads only GET /field/unit', async () => {
    await renderApp(<UnitRoute />);
    expect(screen.getByRole('header', { name: resources.ar.mobile.unit.title })).toBeTruthy();
    expect(screen.getByText(resources.ar.mobile.unit.availabilityTitle)).toBeTruthy();
    expect(screen.queryByText(resources.ar.mobile.unit.notYet)).toBeNull();
    await act(async () => undefined);
    expect(request.mock.calls.map((c: Call) => [c[0], c[1]])).toEqual([['get', '/field/unit']]);
  });
});

describe('FR-031 missions list (design 02)', () => {
  const chipName = (level: 'available' | 'busy' | 'offline') =>
    resources.ar.mobile.unit.chipLabel.replace(
      '{{level}}',
      resources.ar.mobile.unit.availability[level],
    );

  it('FR-031 FR-021 the header shows the unit type and name from /me and the availability chip from the read', async () => {
    await renderApp(<MissionsScreen />);
    expect(await screen.findByRole('header', { name: 'إطفاء المزة 3' })).toBeTruthy();
    expect(screen.getByText('الدفاع المدني')).toBeTruthy();
    // TB-S7-2 (designs 02/09): the chip says Busy, with a label (never colour alone).
    const busy = await screen.findByLabelText(chipName('busy'));
    expect(within(busy).getByText('مشغولة')).toBeTruthy();
    expect(busy).toHaveStyle({ backgroundColor: light['avail-busy-bg'] });
  });

  it('FR-021 no chip while the unit read is pending, failed or refused (403)', async () => {
    unitResult = async () => {
      throw apiError(403, 'forbidden');
    };
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await act(async () => undefined);
    for (const level of ['available', 'busy', 'offline'] as const) {
      expect(screen.queryByLabelText(chipName(level))).toBeNull();
    }
    for (const label of ['متاحة', 'مشغولة', 'غير متصلة']) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });

  it('FR-021 returning to the missions tab reads the unit again (a change made elsewhere shows)', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByLabelText(chipName('busy'));
    unitResult = async () => unitFromServer('available');
    await act(async () => {
      for (const effect of mockFocusEffects) effect();
    });
    expect(await screen.findByLabelText(chipName('available'))).toBeTruthy();
    expect(screen.queryByLabelText(chipName('busy'))).toBeNull();
  });

  it('FR-031 lists only active assignments, 20 per page, and shows the active total', async () => {
    listResult = async () => page(items, 1, 7);
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    expect(listCalls()[0]).toEqual({ active: true, page: 1, per_page: 20 });
    // Count from meta.total (7), not from the two loaded rows.
    expect(screen.getByRole('radio', { name: 'النشطة (7)' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'النشطة (7)' })).toBeSelected();
  });

  it('FR-031 a card shows type, category · short id, severity, location, mission status and assigned time', async () => {
    await renderApp(<MissionsScreen />);
    const fire = within(await screen.findByTestId(`mission-${FIRE.id}`));
    expect(fire.getByText('حريق')).toBeTruthy();
    expect(fire.getByText(`الطوارئ المدنية · ${isolated('#0B9F2C4A')}`)).toBeTruthy();
    expect(fire.getByText(`الخطورة: ${sevAr.critical}`)).toBeTruthy();
    expect(fire.getByText('المزة، فيلات غربية، بناء 14، الطابق الثالث')).toBeTruthy();
    expect(fire.getByText(ar.status.en_route)).toBeTruthy();
    expect(fire.getByText('أُسندت اليوم 22:45')).toBeTruthy();

    const gas = within(card(GAS));
    expect(gas.getByText(`الطوارئ المدنية · ${isolated('#C41E77A2')}`)).toBeTruthy();
    expect(gas.getByText(`الخطورة: ${sevAr.high}`)).toBeTruthy();
    expect(gas.getByText(ar.status.assigned)).toBeTruthy();
    expect(ar.status.assigned).toBe('مُسندة');
    expect(ar.status.en_route).toBe('في الطريق');
  });

  it('FR-031 S7-G3 Active keeps the server order (no client sort) and the "ordered by severity" note', async () => {
    // Deliberately not severity-sorted: whatever the server sends is drawn in that order.
    const low = mission(11, 'low', { assigned_at: today(8, 0) });
    const none = mission(12, null, { assigned_at: today(7, 0) });
    const critical = mission(13, 'critical', { assigned_at: today(10, 30) });
    items = [low, none, critical];
    await renderApp(<MissionsScreen />);
    await screen.findByText('مهمة 11');

    expect(cardIds()).toEqual([low, none, critical].map((m) => m.id));
    expect(screen.getByText(ar.orderNote)).toBeTruthy();
  });

  it('FR-031 a mission without severity says "not set" and a missing location draws no line', async () => {
    const bare = mission(31, null, {}, { location_text: null, location: null });
    const spaces = mission(32, 'low', {}, { location_text: '   ' });
    const older = mission(33, 'medium', { assigned_at: earlierThisYear() });
    items = [bare, spaces, older];
    await renderApp(<MissionsScreen />);

    const row = within(await screen.findByTestId(`mission-${bare.id}`));
    expect(row.getByText(ar.severityNone)).toBeTruthy();
    expect(row.queryByTestId('mission-location')).toBeNull();
    expect(row.queryByText('null')).toBeNull();
    expect(within(card(spaces)).queryByTestId('mission-location')).toBeNull();
    // Not today: "Assigned 14 <month> 16:22", Latin digits.
    expect(within(card(older)).getByText(/^أُسندت 14 .+ 16:22$/)).toBeTruthy();
  });

  it('FR-031 nothing asks for History until the History tab is opened', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await act(async () => undefined);
    expect(listCalls().every((q) => q?.active === true)).toBe(true);
    const history = screen.getByRole('radio', { name: ar.history });
    expect(history).not.toBeDisabled();
    expect(history).not.toBeSelected();
    expect(screen.queryByText(ar.historyUnavailable)).toBeNull();
  });

  it('FR-031 NFR-022 both tab labels stay on one line in either state (Android wrapped "(n)" in Arabic)', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    const labels = () =>
      [/^النشطة/, new RegExp(`^${ar.history}$`)].map((name) =>
        within(screen.getByRole('radio', { name })).getByText(name),
      );
    for (const label of labels()) expect(label.props.numberOfLines).toBe(1);
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    for (const label of labels()) expect(label.props.numberOfLines).toBe(1);
  });

  it('FR-031 TB-S7-3 History lists active=false on its own query, newest first as received; Active rows never mix in', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');

    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    expect(await screen.findByText('حريق منتهٍ')).toBeTruthy();
    expect(listCalls().at(-1)).toEqual({ active: false, page: 1, per_page: 20 });
    expect(screen.getByRole('radio', { name: ar.history })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'النشطة (2)' })).not.toBeSelected();
    expect(cardIds()).toEqual(history.map((m) => m.id));
    // The Active rows and the severity note belong to Active only.
    expect(screen.queryByText('تسرب غاز')).toBeNull();
    expect(screen.queryByText(ar.orderNote)).toBeNull();

    // Back to Active: its own cached list, its own order, the note again.
    await fireEvent.press(screen.getByRole('radio', { name: 'النشطة (2)' }));
    expect(await screen.findByText('تسرب غاز')).toBeTruthy();
    expect(cardIds()).toEqual([GAS, FIRE].map((m) => m.id));
    expect(screen.queryByText('حريق منتهٍ')).toBeNull();
    expect(screen.getByText(ar.orderNote)).toBeTruthy();
  });

  it('FR-031 TB-S7-3 a History card shows type, short id, severity, a labelled status and the end time (design 08)', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));

    const done = within(await screen.findByTestId(`mission-${DONE_TODAY.id}`));
    expect(done.getByText(`الطوارئ المدنية · ${isolated('#0B9F2C4A')}`)).toBeTruthy();
    expect(done.getByText(`الخطورة: ${sevAr.critical}`)).toBeTruthy();
    expect(done.getByText(ar.status.mission_completed)).toBeTruthy();
    expect(done.getByText(ar.endedToday.replace('{{time}}', '23:28'))).toBeTruthy();
    expect(done.queryByText(/أُسندت/)).toBeNull();
    expect(done.queryByText(ar.detail.cancelledNotice)).toBeNull();

    const cancelled = within(card(CANCELLED_TODAY));
    expect(cancelled.getByText(ar.status.cancelled)).toBeTruthy();
    expect(cancelled.getByText(ar.endedToday.replace('{{time}}', '19:14'))).toBeTruthy();
    // Q7: the neutral note (the cause may be a reassignment or an early close).
    expect(cancelled.getByText(ar.detail.cancelledNotice)).toBeTruthy();

    expect(
      within(card(DONE_YESTERDAY)).getByText(ar.endedYesterday.replace('{{time}}', '09:40')),
    ).toBeTruthy();
    expect(within(card(DONE_OLDER)).getByText(/^14 .+ 16:22$/)).toBeTruthy();

    // The accessible name reads the status and the end time too.
    const name = String(card(CANCELLED_TODAY).props.accessibilityLabel);
    expect(name).toContain(ar.status.cancelled);
    expect(name).toContain(ar.endedToday.replace('{{time}}', '19:14'));
  });

  it('FR-031 TB-S7-3 a history row without an end time falls back to its assigned time', async () => {
    history = [
      mission(75, 'low', { mission_status: 'mission_completed', assigned_at: today(9, 5) }),
    ];
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    expect(await screen.findByText('أُسندت اليوم 09:05')).toBeTruthy();
  });

  it('FR-031 TB-S7-3 History pages on scroll with active=false, and pull-to-refresh refetches History', async () => {
    const first = [DONE_TODAY, CANCELLED_TODAY];
    const second = [DONE_YESTERDAY];
    listResult = async (query) =>
      query.active === false
        ? query.page === 1
          ? page(first, 1, 21)
          : page(second, 2, 21)
        : page(items);
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    await screen.findByText('حريق منتهٍ');

    await act(async () => {
      fireEvent(screen.getByTestId('missions-list'), 'endReached');
    });
    expect(await screen.findByText('فيضان منتهٍ')).toBeTruthy();
    expect(listCalls().at(-1)).toEqual({ active: false, page: 2, per_page: 20 });
    expect(cardIds()).toEqual([...first, ...second].map((m) => m.id));

    await act(async () => {
      fireEvent(screen.getByTestId('missions-list'), 'endReached');
    });
    const historyCalls = () => listCalls().filter((q) => q?.active === false);
    expect(historyCalls()).toHaveLength(2);

    await act(async () => {
      fireEvent(screen.getByTestId('missions-list'), 'refresh');
    });
    await waitFor(() => expect(historyCalls().length).toBeGreaterThan(2));
  });

  it('FR-031 TB-S7-3 empty History has its own empty state; a failure shows Retry', async () => {
    history = [];
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    expect(await screen.findByText(ar.historyEmptyTitle)).toBeTruthy();
    expect(screen.getByText(ar.historyEmptyBody)).toBeTruthy();
    expect(screen.queryByText(ar.emptyTitle)).toBeNull();
  });

  it('FR-031 TB-S7-3 a History load error shows the cause and Retry loads it', async () => {
    let fail = true;
    listResult = async (query) => {
      if (query.active === false && fail) throw apiError(0, 'network_error');
      return page(query.active === false ? history : items);
    };
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    expect(await screen.findByText(ar.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText('حريق منتهٍ')).toBeTruthy();
  });

  it('FR-031 TB-S7-3 returning to the tab refetches the list on screen (History)', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    await screen.findByText('حريق منتهٍ');
    const historyCalls = () => listCalls().filter((q) => q?.active === false);
    expect(historyCalls()).toHaveLength(1);
    history = [
      mission(
        76,
        'high',
        { mission_status: 'cancelled', cancelled_at: today(23, 50) },
        {
          report_type: { id: 9, category: 'x', name: 'مهمة ألغيت للتو' },
        },
      ),
      ...history,
    ];
    await act(async () => {
      for (const effect of mockFocusEffects) effect();
    });
    expect(await screen.findByText('مهمة ألغيت للتو')).toBeTruthy();
    expect(historyCalls()).toHaveLength(2);
  });

  it('FR-031 TB-S7-3 a History card opens the mission detail', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await fireEvent.press(screen.getByRole('radio', { name: ar.history }));
    await fireEvent.press(await screen.findByTestId(`mission-${CANCELLED_TODAY.id}`));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/missions/[assignmentId]',
      params: { assignmentId: CANCELLED_TODAY.id },
    });
  });

  it('FR-031 the next page loads on scroll, pages keep the server order, and pull-to-refresh refetches', async () => {
    const low = mission(41, 'low');
    const medium = mission(42, 'medium');
    const critical = mission(43, 'critical');
    const none = mission(44, null);
    const first = [low, medium];
    const second = [critical, none];
    listResult = async (query) => (query.page === 1 ? page(first, 1, 22) : page(second, 2, 22));
    await renderApp(<MissionsScreen />);
    await screen.findByText('مهمة 41');

    await act(async () => {
      fireEvent(screen.getByTestId('missions-list'), 'endReached');
    });
    expect(await screen.findByText('مهمة 43')).toBeTruthy();
    expect(listCalls()[1]).toEqual({ active: true, page: 2, per_page: 20 });
    expect(cardIds()).toEqual([low, medium, critical, none].map((m) => m.id));

    await act(async () => {
      fireEvent(screen.getByTestId('missions-list'), 'endReached');
    });
    expect(listCalls()).toHaveLength(2);

    await act(async () => {
      fireEvent(screen.getByTestId('missions-list'), 'refresh');
    });
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(2));
  });

  it('FR-031 loading, empty Active, and error-with-retry states', async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    listResult = () => new Promise((resolve) => (resolveFirst = resolve));
    const view = await renderApp(<MissionsScreen />);
    expect(await screen.findByText(resources.ar.common.loading)).toBeTruthy();
    // No count before the first answer.
    expect(screen.getByRole('radio', { name: ar.active })).toBeTruthy();
    await act(async () => resolveFirst(page([])));
    expect(await screen.findByText(ar.emptyTitle)).toBeTruthy();
    expect(screen.getByText(ar.emptyBody)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'النشطة (0)' })).toBeTruthy();
    await view.unmount();

    let fail = true;
    listResult = async () => {
      if (fail) throw apiError(0, 'network_error');
      return page([FIRE]);
    };
    await renderApp(<MissionsScreen />);
    expect(await screen.findByText(ar.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText('حريق')).toBeTruthy();
  });

  it('FR-031 a 403 shows the localized forbidden message', async () => {
    listResult = async () => {
      throw apiError(403, 'forbidden');
    };
    await renderApp(<MissionsScreen />);
    expect(await screen.findByText(ar.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.forbidden)).toBeTruthy();
  });

  it('FR-031 returning to the missions tab refetches the list (no polling)', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    expect(listCalls()).toHaveLength(1);

    items = [
      mission(51, 'high', {}, { report_type: { id: 9, category: 'x', name: 'انهيار' } }),
      ...items,
    ];
    await act(async () => {
      for (const effect of mockFocusEffects) effect();
    });
    await waitFor(() => expect(listCalls()).toHaveLength(2));
    expect(await screen.findByText('انهيار')).toBeTruthy();
  });

  it('FR-031 returning to the foreground refetches; nothing is fetched in the background', async () => {
    await renderApp(<MissionsScreen />);
    await screen.findByText('حريق');
    await moveAppTo('background');
    expect(listCalls()).toHaveLength(1);

    items = [
      mission(52, 'critical', {}, { report_type: { id: 9, category: 'x', name: 'فيضان' } }),
      ...items,
    ];
    await moveAppTo('active');
    await waitFor(() => expect(listCalls()).toHaveLength(2));
    expect(await screen.findByText('فيضان')).toBeTruthy();
  });
});

describe('NFR-013 missions list privacy', () => {
  it('NFR-013 a card never draws or announces identity-like fields, even if the payload carries them', async () => {
    const leaky = {
      ...mission(61, 'high', {}, { report_type: { id: 6, category: 'إسعاف', name: 'إصابة' } }),
      reporter_id: 'aa11bb22-0000-4000-8000-000000000061',
      reporter: {
        display_name: 'Hidden Reporter',
        phone: '+963911111111',
        email: 'hidden@example.com',
      },
      reporter_name: 'Hidden Reporter',
      reporter_location: { latitude: 33.9999, longitude: 36.9999 },
      device_info: 'Pixel 7',
    } as Summary;
    items = [leaky];
    await renderApp(<MissionsScreen />);
    const row = await screen.findByTestId(`mission-${leaky.id}`);

    for (const secret of [
      'Hidden Reporter',
      '+963911111111',
      'hidden@example.com',
      'aa11bb22',
      '33.9999',
      'Pixel 7',
    ]) {
      expect(screen.queryByText(new RegExp(secret.replace('+', '\\+')))).toBeNull();
      expect(String(row.props.accessibilityLabel)).not.toContain(secret);
    }
    // The incident coordinates of the summary are not drawn on the card either (detail is P2).
    expect(screen.queryByText(/33\.5138/)).toBeNull();
  });
});

describe('NFR-022 missions list language, direction and theme', () => {
  it('NFR-022 severity and status carry text (never colour alone) and the accessible name reads the card', async () => {
    await renderApp(<MissionsScreen />);
    const fire = await screen.findByTestId(`mission-${FIRE.id}`);
    const name = String(fire.props.accessibilityLabel);
    for (const part of [
      'حريق',
      `الخطورة: ${sevAr.critical}`,
      ar.status.en_route,
      'أُسندت اليوم 22:45',
    ]) {
      expect(name).toContain(part);
    }
    // Severity has an icon shape per level (DESIGN_TOKENS.md §5.9); status has a dot + label (§5.5).
    expect(
      within(fire).getByTestId('severity-icon-critical', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(within(fire).getByTestId('severity-badge')).toHaveStyle({
      backgroundColor: light['sev-critical-bg'],
    });
    expect(within(fire).getByTestId('mission-status-badge')).toHaveStyle({
      backgroundColor: light['status-progress-bg'],
    });
  });

  it('NFR-022 the short report id "#0B9F2C4A" is isolated LTR once on the card and in its accessible name (P8a bidi)', async () => {
    await renderApp(<MissionsScreen />);
    const card = await screen.findByTestId(`mission-${FIRE.id}`);
    const reference = within(card).getByText(/0B9F2C4A/);
    const text = String(reference.props.children);
    // "#" stays before the id inside one LRI … PDI run, so Arabic text cannot move it to the end.
    expect(text.endsWith(`${LRI}#0B9F2C4A${PDI}`)).toBe(true);
    expect(countOf(text, LRI)).toBe(1);
    expect(countOf(text, PDI)).toBe(1);
    const name = String(card.props.accessibilityLabel);
    expect(name).toContain(isolated('#0B9F2C4A'));
    expect(countOf(name, LRI)).toBe(1);
    // The data keeps the plain id: the card's test id and route use the full assignment id.
    expect(FIRE.report_id).not.toContain(LRI);
    expect(card.props.testID).toBe(`mission-${FIRE.id}`);
  });

  it('NFR-022 dark mode uses the dark tokens for the chips and the navy bar', async () => {
    await act(async () => useThemeStore.getState().setPreference('dark'));
    await renderApp(<MissionsScreen />);
    const fire = await screen.findByTestId(`mission-${FIRE.id}`);
    expect(within(fire).getByTestId('severity-badge')).toHaveStyle({
      backgroundColor: dark['sev-critical-bg'],
    });
    expect(within(fire).getByTestId('mission-status-badge')).toHaveStyle({
      backgroundColor: dark['status-progress-bg'],
    });
    expect(screen.getByRole('header', { name: 'إطفاء المزة 3' })).toHaveStyle({
      color: dark['field-header-foreground'],
    });
  });

  it('NFR-022 the list reads in English (LTR) with the English strings', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<MissionsScreen />);
    const fire = within(await screen.findByTestId(`mission-${FIRE.id}`));
    expect(fire.getByText('Severity: Critical')).toBeTruthy();
    expect(fire.getByText('En route')).toBeTruthy();
    expect(fire.getByText('Assigned today 22:45')).toBeTruthy();
    // The reference keeps the same LTR isolate in English (no regression of the LTR layout).
    expect(fire.getByText(`الطوارئ المدنية · ${isolated('#0B9F2C4A')}`)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Active (2)' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'History' })).not.toBeDisabled();
    expect(screen.getByText(en.orderNote)).toBeTruthy();
    // Text is laid out from the start edge (logical alignment for RTL/LTR).
    expect(fire.getByText('حريق').props.className).toContain('text-start');
  });

  it('NFR-022 every missions string exists in ar and en and differs between them', () => {
    const keys = [
      'title',
      'tabsLabel',
      'active',
      'activeCount',
      'history',
      'historyEmptyTitle',
      'historyEmptyBody',
      'endedToday',
      'endedYesterday',
      'assignedToday',
      'assignedOn',
      'orderNote',
      'emptyTitle',
      'emptyBody',
      'loadError',
      'loadingMore',
      'severity',
      'severityNone',
    ] as const;
    for (const key of keys) {
      expect(ar[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect(ar[key]).not.toBe(en[key]);
    }
    for (const status of [
      'assigned',
      'en_route',
      'on_site',
      'mission_completed',
      'cancelled',
    ] as const) {
      expect(ar.status[status]).not.toBe(en.status[status]);
    }
    expect(resources.ar.mobile.unit.title).not.toBe(resources.en.mobile.unit.title);
    expect(resources.ar.mobile.unit.notYet).not.toBe(resources.en.mobile.unit.notYet);
  });
});
