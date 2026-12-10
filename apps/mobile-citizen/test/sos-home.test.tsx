// S5 P4 (T7): the home "Emergency now" banner (design 01, Q2, Q3) and the full-width security report
// card (owner decision 6). The banner reads the countdown length from the shared public settings
// query, never waits for it, and only opens /sos: the countdown itself belongs to the SOS screen.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppProviders } from '../src/components/AppProviders';
import { HomeScreen } from '../src/components/HomeScreen';
import { sosApi } from '../src/features/sos/api/sos.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { settleInAct } from './area-alerts-fixtures';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  // S10: home refetches the area alerts badge on focus; focus is not driven in this suite.
  useFocusEffect: () => undefined,
}));

const ar = resources.ar.mobile;
const en = resources.en.mobile;
const fill = (s: string, count: number) => s.replace('{{count}}', String(count));
const never = <T,>() => new Promise<T>(() => {});

let settingsSpy: jest.SpyInstance;

async function renderHome(language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  const view = await renderApp(<HomeScreen />);
  await screen.findByText(language === 'ar' ? ar.reports.home.welcome : en.reports.home.welcome);
  return view;
}

const banner = () => screen.getByTestId('sos-banner');

type Element = ReturnType<typeof screen.getByTestId>;

function ancestors(node: Element): Element[] {
  const list: Element[] = [];
  for (let current = node.parent; current; current = current.parent) list.push(current);
  return list;
}

const classOf = (node: Element): string =>
  typeof node.props.className === 'string' ? node.props.className : '';

beforeEach(async () => {
  await resetAll();
  mockRouter.push.mockClear();
  await signInAs('Citizen');
  // The active report card reads GET /me/reports; no open report here.
  jest
    .spyOn(api, 'request')
    .mockResolvedValue({ data: [], meta: { page: 1, per_page: 1, total: 0 } } as never);
  // Settings never answer unless a test says so: the banner must not wait for them.
  settingsSpy = jest.spyOn(sosApi, 'getPublicSettings').mockImplementation(() => never());
  jest.mocked(Location.getCurrentPositionAsync).mockClear();
  jest.mocked(Location.getForegroundPermissionsAsync).mockClear();
});

describe('FR-006 home SOS banner', () => {
  // S10: let the area alerts badge request finish inside act before RNTL cleanup.
  afterEach(settleInAct);

  it('FR-006 home shows the "Emergency now" banner with the SOS button before the security card', async () => {
    await renderHome();

    expect(within(banner()).getByText(ar.sos.home.title)).toBeTruthy();
    expect(within(banner()).getByText('SOS')).toBeTruthy();
    // The header bell (S6 P2) comes first; the banner is the first control below the header.
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toBe(screen.getByTestId('notification-bell'));
    expect(buttons[1]).toBe(screen.getByRole('button', { name: ar.sos.home.title }));
    expect(buttons[2]).toBe(screen.getByRole('button', { name: ar.reports.home.securityTitle }));
  });

  it('FR-006 the whole banner is one button that opens /sos', async () => {
    await renderHome();

    await fireEvent.press(screen.getByRole('button', { name: ar.sos.home.title }));

    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith('/sos');
  });

  it('FR-006 the banner tells assistive tech what it does', async () => {
    await renderHome();
    const button = screen.getByRole('button', { name: ar.sos.home.title });
    expect(button.props.accessibilityHint).toContain(ar.sos.home.hint);
    expect(button.props.accessibilityHint).toContain(fill(ar.sos.home.body_few, 5));
  });

  it('FR-006 FR-036 the banner shows the countdown length from sos_cancel_timeout_seconds', async () => {
    settingsSpy.mockResolvedValue({ sos_cancel_timeout_seconds: 8 });
    await renderHome();

    expect(await screen.findByText(fill(ar.sos.home.body_few, 8))).toBeTruthy();
  });

  it('FR-006 FR-036 a value of 12 uses the Arabic "many" plural form', async () => {
    settingsSpy.mockResolvedValue({ sos_cancel_timeout_seconds: 12 });
    await renderHome();

    expect(await screen.findByText(fill(ar.sos.home.body_many, 12))).toBeTruthy();
  });

  it('FR-006 the banner shows 5 s and the SOS button works while the settings are still loading', async () => {
    await renderHome();

    expect(screen.getByText(fill(ar.sos.home.body_few, 5))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.sos.home.title }));
    expect(mockRouter.push).toHaveBeenCalledWith('/sos');
  });

  it('FR-006 a failed settings request keeps 5 s and the SOS button available', async () => {
    settingsSpy.mockRejectedValue(new Error('offline'));
    await renderHome();
    await waitFor(() => expect(settingsSpy).toHaveBeenCalled());

    expect(screen.getByText(fill(ar.sos.home.body_few, 5))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.sos.home.title }));
    expect(mockRouter.push).toHaveBeenCalledWith('/sos');
  });

  it.each([
    ['zero (Prism)', 0],
    ['below the range', 2],
    ['above the range', 31],
    ['a fraction', 7.5],
    ['a string', '8'],
    ['null', null],
    ['missing', undefined],
  ])(
    'FR-006 an unusable value (%s) shows the 5 s fallback, as the countdown does (Q2)',
    async (_label, value) => {
      settingsSpy.mockResolvedValue(
        value === undefined ? {} : ({ sos_cancel_timeout_seconds: value } as never),
      );
      await renderHome();
      await waitFor(() => expect(settingsSpy).toHaveBeenCalled());
      await act(async () => {});

      expect(screen.getByText(fill(ar.sos.home.body_few, 5))).toBeTruthy();
    },
  );

  it('FR-006 home prefetches the public settings once through usePublicSettings and caches them', async () => {
    settingsSpy.mockResolvedValue({ sos_cancel_timeout_seconds: 8 });
    const view = await renderHome();
    await screen.findByText(fill(ar.sos.home.body_few, 8));

    // Same providers (same query client): a home re-render reads the cache, no second request.
    await view.rerender(
      <AppProviders>
        <HomeScreen />
      </AppProviders>,
    );
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await screen.findByText(fill(en.sos.home.body_other, 8));

    expect(settingsSpy).toHaveBeenCalledTimes(1);
    // The settings go through the SOS api only: home makes no parallel GET /settings/public.
    expect(jest.mocked(api.request).mock.calls.map((c) => c[1])).not.toContain('/settings/public');
  });

  it('FR-006 Q3 the copy promises the location only when it is available', async () => {
    await renderHome();
    expect(screen.getByText(/مع موقعك إن توفّر/)).toBeTruthy();
    expect(screen.queryByText(/موقعك الحالي/)).toBeNull();

    await act(async () => useLanguageStore.getState().setLanguage('en'));
    expect(await screen.findByText(/with your location when it is available/)).toBeTruthy();
    expect(screen.queryByText(/your current location/)).toBeNull();
  });

  it('NFR-022 English: LTR copy and the English plural', async () => {
    settingsSpy.mockResolvedValue({ sos_cancel_timeout_seconds: 8 });
    await renderHome('en');

    expect(screen.getByRole('button', { name: en.sos.home.title })).toBeTruthy();
    expect(await screen.findByText(fill(en.sos.home.body_other, 8))).toBeTruthy();
    expect(within(banner()).getByText('SOS')).toBeTruthy();
  });

  it('NFR-022 the banner layout uses logical direction only, so RTL mirrors it as in page 01 ar', async () => {
    await renderHome();

    expect(classOf(banner())).toMatch(/\bflex-row\b/);
    expect(classOf(banner())).not.toMatch(/row-reverse/);
    expect(classOf(screen.getByText(ar.sos.home.title))).toMatch(/\btext-start\b/);
    expect(classOf(screen.getByText(fill(ar.sos.home.body_few, 5)))).toMatch(/\btext-start\b/);
    // "SOS" is Latin in both languages (sos-label type, Inter).
    expect(within(banner()).getByText('SOS').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontSize: 32 })]),
    );
  });
});

describe('FR-006 home SOS banner timing', () => {
  const START = Date.UTC(2026, 11, 6, 10, 0, 0);
  beforeEach(() => {
    jest.useFakeTimers({ now: START });
  });
  afterEach(async () => {
    jest.useRealTimers();
    await settleInAct();
  });

  async function flush() {
    for (let round = 0; round < 5; round += 1) {
      await act(() => jest.advanceTimersByTimeAsync(0));
    }
  }

  it('FR-006 a second tap while /sos is opening does nothing; the banner works again afterwards', async () => {
    useLanguageStore.getState().setLanguage('ar');
    await renderApp(<HomeScreen />);
    await flush();
    const button = screen.getByRole('button', { name: ar.sos.home.title });

    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);

    await act(() => jest.advanceTimersByTimeAsync(1500));
    await fireEvent.press(button);
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
  });

  it('FR-006 home never starts a countdown, reads the location or sends an SOS', async () => {
    const createSpy = jest.spyOn(sosApi, 'create');
    useLanguageStore.getState().setLanguage('ar');
    await renderApp(<HomeScreen />);
    await flush();

    await fireEvent.press(screen.getByRole('button', { name: ar.sos.home.title }));
    await act(() => jest.advanceTimersByTimeAsync(60_000));
    await flush();

    expect(createSpy).not.toHaveBeenCalled();
    expect(Location.getForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sos-countdown')).toBeNull();
    expect(screen.queryByText(ar.sos.countdown.heading)).toBeNull();
    // The body still shows the full length: nothing counts down on home.
    expect(screen.getByText(fill(ar.sos.home.body_few, 5))).toBeTruthy();
  });
});

describe('FR-008 home security report card (S5 owner decision 6, lifted by S10)', () => {
  afterEach(settleInAct);

  it('FR-008 FR-005 the security report and area alerts cards share one row at equal width (design 01)', async () => {
    await renderHome();
    const security = screen.getByRole('button', { name: ar.reports.home.securityTitle });
    const alerts = screen.getByRole('button', { name: ar.areaAlerts.homeTitle });

    expect(classOf(security)).toMatch(/\bflex-1\b/);
    expect(classOf(alerts)).toMatch(/\bflex-1\b/);
    expect(classOf(security)).not.toMatch(/\bw-full\b/);
    // Same parent row, security first (start side in RTL and LTR alike, design 01).
    const row = security.parent;
    expect(row).toBe(alerts.parent);
    expect(classOf(row as Element)).toMatch(/\bflex-row\b/);
    expect(ancestors(security).some((n) => classOf(n).includes('flex-row'))).toBe(true);
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names.indexOf(ar.areaAlerts.homeTitle)).toBe(
      names.indexOf(ar.reports.home.securityTitle) + 1,
    );
  });

  it('FR-008 FR-013 FR-005 home shows bell, SOS, security, area alerts, AI assistant, manual', async () => {
    await renderHome();

    // S6 P2 adds the header bell (no unread count here, so its name is the title); S8 P1 the AI
    // assistant card; S10 "My area alerts" beside the security card (design 01-home).
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names).toEqual([
      ar.notifications.title,
      ar.sos.home.title,
      ar.reports.home.securityTitle,
      ar.areaAlerts.homeTitle,
      ar.aiDraft.home.title,
      ar.reports.home.manualTitle,
    ]);
  });
});
