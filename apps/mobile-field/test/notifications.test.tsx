// S6 P3: field notification centre (FR-011, NFR-013, NFR-022; design 10), against a mocked API client
// in the contract shape (listMyNotifications, markNotificationRead, markAllNotificationsRead).
// No notification target can be opened in the field app before S7, so every tap shows the gentle
// notice (owner Q5).
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import type { ReactNode } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import TabsLayout from '../app/(tabs)/_layout';
import NotificationsRoute from '../app/(tabs)/notifications';
import { NotificationsScreen, textDirection } from '../src/features/notifications';
import { notificationsApi } from '../src/features/notifications/api/notifications.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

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
    // Runs on mount like the real hook when the screen is focused; kept for a later re-focus.
    useFocusEffect: (effect: () => void | (() => void)) => {
      if (!mockFocusEffects.includes(effect)) mockFocusEffects.push(effect);
      useEffect(() => effect(), [effect]);
    },
  };
});

type Notification = Schema<'Notification'>;

const ar = resources.ar.mobile.notifications;
const en = resources.en.mobile.notifications;
const light = colorsFor('light', 'field');
// The type icon is decorative and hidden from screen readers; tests look it up anyway.
const HIDDEN = { includeHiddenElements: true };

// Today at a fixed local time, and a day of the current year that is never today.
const today = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const earlierThisYear = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() === 0 ? 1 : 0, 12, 14, 20).toISOString();
};

function note(n: number, extra: Partial<Notification> = {}): Notification {
  return {
    id: `6d2f1b8c-0000-4000-8000-${String(n).padStart(12, '0')}`,
    type: 'assignment',
    report_id: `1c0a3d5b-0000-4000-8000-${String(n).padStart(12, '0')}`,
    alert_id: null,
    title: `إشعار ${n}`,
    body: `نص ${n}`,
    is_read: true,
    created_at: today(10, n),
    ...extra,
  };
}

// Rows like design 10 (a field rep receives `assignment` notifications, D-21/D-22b).
const GAS = note(1, {
  title: 'مهمة جديدة: تسرب غاز',
  body: 'خطورة عالية · المزة، قرب ساحة المواساة.',
  is_read: false,
  created_at: today(22, 52),
});
const FIRE = note(2, {
  title: 'مهمة جديدة: حريق',
  body: 'خطورة حرجة · المزة، فيلات غربية، بناء 14.',
  is_read: false,
  created_at: today(22, 45),
});
const AREA = note(3, {
  type: 'geographic_alert',
  report_id: null,
  alert_id: '9a8b7c6d-0000-4000-8000-000000000003',
  title: 'تنبيه منطقة: تسرب غاز في المزة',
  body: 'ابتعد عن محيط ساحة المواساة ولا تُشعل أي لهب.',
  created_at: today(20, 10),
});
const CANCELLED = note(4, {
  title: 'أُلغي إسناد مهمة: انهيار',
  body: 'أُعيد إسناد بلاغ كفرسوسة إلى وحدة أخرى.',
  created_at: earlierThisYear(),
});

type Options = { query?: Record<string, unknown>; path?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
let items: Notification[];
let listResult: (query: Record<string, unknown>) => Promise<unknown>;
let markResult: (id: string) => Promise<void>;
let markAllResult: () => Promise<void>;

function page(data: Notification[], pageNo = 1, total = data.length) {
  return {
    data,
    meta: {
      page: pageNo,
      per_page: 20,
      total,
      unread_count: data.filter((n) => !n.is_read).length,
    },
  };
}

// The mock server keeps its own read state, so a refetch after a mutation returns the truth.
function mockApi() {
  items = [GAS, FIRE, AREA, CANCELLED];
  listResult = async () => page(items);
  markResult = async (id) => {
    items = items.map((n) => (n.id === id ? { ...n, is_read: true } : n));
  };
  markAllResult = async () => {
    items = items.map((n) => ({ ...n, is_read: true }));
  };
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/me/notifications') return listResult(options?.query ?? {});
    if (method === 'post' && path === '/me/notifications/{notificationId}/read')
      return markResult(String(options?.path?.notificationId));
    if (method === 'post' && path === '/me/notifications/read-all') return markAllResult();
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const calls = (path: string) => request.mock.calls.filter((c: Call) => c[1] === path);
const listCalls = () => calls('/me/notifications').map((c: Call) => c[2]?.query);
const markCalls = () =>
  calls('/me/notifications/{notificationId}/read').map((c: Call) => c[2]?.path?.notificationId);

// The layout may render more than once; each tab is listed once, in declaration order.
const declaredTabs = () => [...new Map(mockTabScreens.map((s) => [s.name, s])).values()];

const row = (n: Notification) => screen.getByTestId(`notification-${n.id}`);
const dot = (n: Notification) => screen.queryByTestId(`unread-dot-${n.id}`);

// Every AppState listener is kept (TanStack Query's focus manager and any other subscriber).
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
  mockRouter.replace.mockClear();
  mockTabScreens.length = 0;
  mockFocusEffects.length = 0;
  setAppState('active');
  appStateListeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.add(fn);
    return { remove: () => appStateListeners.delete(fn) } as never;
  });
  await signInAs('Field Unit Representative');
  mockApi();
});

describe('FR-011 field notifications api', () => {
  it('FR-011 lists, marks one read and marks all read on the contract paths (204 is success)', async () => {
    await expect(notificationsApi.list({ page: 2, per_page: 20 })).resolves.toEqual(page(items));
    await expect(notificationsApi.markRead(GAS.id)).resolves.toBeUndefined();
    await expect(notificationsApi.markAllRead()).resolves.toBeUndefined();

    expect(request.mock.calls.map((c: Call) => [c[0], c[1], c[2]])).toEqual([
      ['get', '/me/notifications', { query: { page: 2, per_page: 20 } }],
      ['post', '/me/notifications/{notificationId}/read', { path: { notificationId: GAS.id } }],
      ['post', '/me/notifications/read-all', undefined],
    ]);
  });
});

describe('FR-011 field notifications tab', () => {
  it('FR-011 the notifications tab sits third, after Missions and Unit (S7 owner Q1)', async () => {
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
  });

  it('FR-011 the notifications route renders the notifications screen', async () => {
    await renderApp(<NotificationsRoute />);

    expect(await screen.findByText(GAS.title)).toBeTruthy();
    expect(screen.getByRole('header', { name: ar.title })).toBeTruthy();
  });

  it('FR-011 the field notifications tab lists my notifications newest first with an unread marker', async () => {
    await renderApp(<NotificationsScreen />);

    expect(await screen.findByText(GAS.title)).toBeTruthy();
    // The order the server returns (newest first) is the order on screen.
    const rows = screen.getAllByTestId(/^notification-[0-9a-f-]+$/);
    expect(rows.map((r) => r.props.testID)).toEqual(
      [GAS, FIRE, AREA, CANCELLED].map((n) => `notification-${n.id}`),
    );
    expect(listCalls()[0]).toEqual({ page: 1, per_page: 20 });

    const first = within(row(GAS));
    expect(first.getByText(GAS.body as string)).toBeTruthy();
    expect(first.getByText(/^اليوم 22:52$/)).toBeTruthy();
    // Not today: day and time, Latin digits.
    expect(within(row(CANCELLED)).getByText(/^12 .+ 14:20$/)).toBeTruthy();

    expect(dot(GAS)).toBeTruthy();
    expect(dot(FIRE)).toBeTruthy();
    expect(dot(AREA)).toBeNull();
    expect(dot(CANCELLED)).toBeNull();

    // Icons (design 10, plan §5.2 / N-G4): document for every assignment, triangle for area alerts.
    expect(within(row(GAS)).getByTestId('notification-icon-assignment', HIDDEN)).toBeTruthy();
    expect(within(row(CANCELLED)).getByTestId('notification-icon-assignment', HIDDEN)).toBeTruthy();
    expect(
      within(row(AREA)).getByTestId('notification-icon-geographic_alert', HIDDEN),
    ).toBeTruthy();
  });

  it('FR-011 the next page loads on scroll and pull-to-refresh refetches', async () => {
    const first = [note(11), note(12)];
    const second = [note(21), note(22)];
    listResult = async (query) => (query.page === 1 ? page(first, 1, 22) : page(second, 2, 22));
    await renderApp(<NotificationsScreen />);
    await screen.findByText('إشعار 11');

    await act(async () => {
      fireEvent(screen.getByTestId('notifications-list'), 'endReached');
    });
    expect(await screen.findByText('إشعار 22')).toBeTruthy();
    expect(listCalls()[1]).toEqual({ page: 2, per_page: 20 });

    // 22 of 22 loaded: no third page.
    await act(async () => {
      fireEvent(screen.getByTestId('notifications-list'), 'endReached');
    });
    expect(listCalls()).toHaveLength(2);

    await act(async () => {
      fireEvent(screen.getByTestId('notifications-list'), 'refresh');
    });
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(2));
  });

  it('FR-011 tapping marks read, navigates nowhere in S6 and shows the gentle notice; mark all read', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);
    expect(screen.queryByText(ar.notOpenable)).toBeNull();

    // An unread row with a report_id: marked read, no navigation (missions are S7), gentle notice.
    await fireEvent.press(row(GAS));
    expect(markCalls()).toEqual([GAS.id]);
    expect(await screen.findByText(ar.notOpenable)).toBeTruthy();
    await waitFor(() => expect(dot(GAS)).toBeNull());
    expect(dot(FIRE)).toBeTruthy();

    // A read row: no mark read request, still the notice and no navigation.
    await fireEvent.press(row(AREA));
    expect(markCalls()).toEqual([GAS.id]);
    expect(screen.getByText(ar.notOpenable)).toBeTruthy();

    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    // An in-app info callout, not a native dialog (it follows the app theme).
    expect(alertSpy).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: ar.markAllRead }));
    await waitFor(() => expect(dot(FIRE)).toBeNull());
    expect(calls('/me/notifications/read-all')).toHaveLength(1);
    // Nothing unread any more: the action is disabled.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: ar.markAllRead })).toBeDisabled(),
    );
  });

  it('FR-011 a failed mark read brings the unread marker back', async () => {
    let releaseFailure: () => void = () => {};
    markResult = () =>
      new Promise((_, reject) => {
        releaseFailure = () => reject(apiError(0, 'network_error'));
      });
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);

    await fireEvent.press(row(GAS));
    await waitFor(() => expect(dot(GAS)).toBeNull());

    // The refetch after the failure never answers here, so only the rollback can restore the dot.
    listResult = () => new Promise(() => {});
    await act(async () => releaseFailure());
    await waitFor(() => expect(dot(GAS)).toBeTruthy());
  });

  it('FR-011 a mark read answered 404 refetches the list', async () => {
    markResult = async (id) => {
      items = items.filter((n) => n.id !== id);
      throw apiError(404, 'not_found');
    };
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);
    const before = listCalls().length;

    await fireEvent.press(row(GAS));

    await waitFor(() => expect(listCalls().length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText(GAS.title)).toBeNull());
  });

  it('FR-011 a failed mark all read brings every unread marker back and shows a message', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);

    markAllResult = async () => {
      throw apiError(500, 'internal_error');
    };
    listResult = () => new Promise(() => {});
    await fireEvent.press(screen.getByRole('button', { name: ar.markAllRead }));
    expect(await screen.findByText(ar.markAllFailed)).toBeTruthy();
    expect(dot(GAS)).toBeTruthy();
    expect(dot(FIRE)).toBeTruthy();
  });

  it('FR-011 mark all read is disabled when nothing is unread', async () => {
    items = [AREA, CANCELLED];
    await renderApp(<NotificationsScreen />);
    await screen.findByText(AREA.title);

    const markAll = screen.getByRole('button', { name: ar.markAllRead });
    expect(markAll).toBeDisabled();
    await fireEvent.press(markAll);
    expect(calls('/me/notifications/read-all')).toHaveLength(0);
  });

  it('FR-011 title and body are shown exactly as the server returns them, with their own direction', async () => {
    const english = note(31, {
      title: 'New mission: gas leak',
      body: 'High severity · Mazzeh, near Al-Mouwasat Square.',
      is_read: false,
    });
    const mixed = note(32, {
      title: 'مهمة SOS في البرامكة',
      body: 'SOS mission in Baramkeh — أُلغي',
    });
    const noBody = note(33, { title: '  عنوان بمسافات  ', body: null });
    items = [english, mixed, noBody];
    await renderApp(<NotificationsScreen />);

    // Arabic UI: an English text is not reordered or translated, and it reads left to right.
    const title = await screen.findByText(english.title);
    expect(title).toHaveStyle({ writingDirection: 'ltr' });
    expect(screen.getByText(english.body as string)).toHaveStyle({ writingDirection: 'ltr' });
    // Mixed text follows its first strong character.
    expect(screen.getByText(mixed.title)).toHaveStyle({ writingDirection: 'rtl' });
    expect(screen.getByText(mixed.body as string)).toHaveStyle({ writingDirection: 'ltr' });
    // Exactly as returned (no trimming or rewriting); a null body draws no empty line.
    expect(screen.getByText(noBody.title, { normalizer: (s) => s })).toBeTruthy();
    const quiet = within(row(noBody));
    expect(quiet.queryByText('null')).toBeNull();
    expect(quiet.getAllByText(/./)).toHaveLength(2); // title and time only
    // Laid out from the UI start edge.
    expect(title.props.className).toContain('text-start');
  });

  it('FR-011 empty, loading and error-with-retry states', async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    listResult = () => new Promise((resolve) => (resolveFirst = resolve));
    const view = await renderApp(<NotificationsScreen />);
    expect(await screen.findByText(resources.ar.common.loading)).toBeTruthy();
    await act(async () => resolveFirst(page([])));
    expect(await screen.findByText(ar.emptyTitle)).toBeTruthy();
    expect(screen.getByText(ar.fieldEmptyBody)).toBeTruthy();
    // Nothing to mark: the app bar keeps its action, disabled.
    expect(screen.getByRole('button', { name: ar.markAllRead })).toBeDisabled();
    await view.unmount();

    let fail = true;
    listResult = async () => {
      if (fail) throw apiError(0, 'network_error');
      return page([GAS]);
    };
    await renderApp(<NotificationsScreen />);
    expect(await screen.findByText(ar.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText(GAS.title)).toBeTruthy();
  });

  it('FR-011 returning to the notifications tab refetches the list', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);
    // The first focus does not add a request on top of the initial load.
    expect(listCalls()).toHaveLength(1);

    items = [note(5, { title: 'مهمة جديدة: انهيار', is_read: false }), ...items];
    await act(async () => {
      for (const effect of mockFocusEffects) effect();
    });

    await waitFor(() => expect(listCalls()).toHaveLength(2));
    expect(await screen.findByText('مهمة جديدة: انهيار')).toBeTruthy();
  });

  it('FR-011 returning to the foreground refetches the notifications; nothing is fetched in the background', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);
    expect(listCalls()).toHaveLength(1);

    await moveAppTo('background');
    expect(listCalls()).toHaveLength(1);

    items = [note(6, { title: 'مهمة جديدة: حريق مستودع', is_read: false }), ...items];
    await moveAppTo('active');

    await waitFor(() => expect(listCalls()).toHaveLength(2));
    expect(await screen.findByText('مهمة جديدة: حريق مستودع')).toBeTruthy();
  });

  it('FR-011 the foreground listener stops after unmount (no refetch from a stale tree)', async () => {
    expect(appStateListeners.size).toBe(0);
    const app = await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);
    expect(appStateListeners.size).toBe(1);
    await app.unmount();
    expect(appStateListeners.size).toBe(0);
  });
});

describe('NFR-013 field notification privacy', () => {
  it('NFR-013 a field notification shows only title, body and time, even if the payload carries other fields', async () => {
    // H1: a payload with identity-like extra fields (a contract bug if it ever happens) must not
    // reach the screen or the row's accessible name.
    const leaky = {
      ...note(41, { title: 'مهمة جديدة: إسعاف', body: 'خطورة عالية · البرامكة.', is_read: false }),
      reporter_id: 'aa11bb22-0000-4000-8000-000000000041',
      reporter_name: 'Hidden Reporter',
      reporter_phone: '+963911111111',
      reporter_email: 'hidden@example.com',
      reporter: { full_name: 'Hidden Reporter', phone: '+963911111111' },
      reporter_location: { latitude: 33.5138, longitude: 36.2765 },
      device_info: 'Pixel 7',
    } as Notification;
    items = [leaky];
    await renderApp(<NotificationsScreen />);

    const leakyRow = within(await screen.findByTestId(`notification-${leaky.id}`));
    expect(leakyRow.getAllByText(/./).map((t) => t.props.children)).toEqual([
      leaky.title,
      leaky.body,
      expect.stringMatching(/^اليوم \d\d:\d\d$/),
    ]);
    for (const secret of [
      'Hidden Reporter',
      '+963911111111',
      'hidden@example.com',
      'aa11bb22',
      '33.5138',
      'Pixel 7',
    ]) {
      expect(screen.queryByText(new RegExp(secret.replace('+', '\\+')))).toBeNull();
      expect(row(leaky).props.accessibilityLabel).not.toContain(secret);
    }
  });
});

describe('NFR-022 field notifications accessibility and language', () => {
  it('NFR-022 unread is shown by a dot, a light background and an accessible state; the app bar is navy', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);

    // Each row is one button whose name has the title, body, time and (when unread) "unread".
    const unread = row(GAS);
    expect(unread.props.accessibilityRole).toBe('button');
    expect(unread.props.accessibilityLabel).toContain(GAS.title);
    expect(unread.props.accessibilityLabel).toContain(GAS.body);
    expect(unread.props.accessibilityLabel).toMatch(/22:52/);
    expect(unread.props.accessibilityLabel).toContain(ar.unread);
    expect(unread).toHaveStyle({ backgroundColor: light['surface-raised'] });
    expect(dot(GAS)).toHaveStyle({ backgroundColor: light.link });

    const read = row(CANCELLED);
    expect(read.props.accessibilityLabel).not.toContain(ar.unread);
    expect(read).toHaveStyle({ backgroundColor: light.background });

    // Design 10: navy bar, white title, underlined "Mark all read" on the bar.
    const header = screen.getByRole('header', { name: ar.title });
    expect(header).toHaveStyle({ color: light['field-header-foreground'] });
    const markAll = within(screen.getByRole('button', { name: ar.markAllRead })).getByText(
      ar.markAllRead,
    );
    expect(markAll).toHaveStyle({
      color: light['field-header-foreground'],
      textDecorationLine: 'underline',
    });
  });

  it('NFR-022 the screen reads in English with the English strings', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<NotificationsScreen />);
    await screen.findByText(GAS.title);

    expect(screen.getByRole('header', { name: en.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: en.markAllRead })).toBeTruthy();
    expect(screen.getByText(/^Today 22:52$/)).toBeTruthy();
    expect(row(GAS).props.accessibilityLabel).toContain(en.unread);

    await fireEvent.press(row(GAS));
    expect(await screen.findByText(en.notOpenable)).toBeTruthy();
  });

  it('NFR-022 tab label and strings exist in ar and en', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<TabsLayout />);
    expect(declaredTabs().find((s) => s.name === 'notifications')?.title).toBe(
      resources.en.mobile.tabs.notifications,
    );

    const keys = [
      'title',
      'markAllRead',
      'markAllFailed',
      'unread',
      'emptyTitle',
      'fieldEmptyBody',
      'loadError',
      'loadingMore',
      'notOpenable',
      'today',
    ] as const;
    for (const key of keys) {
      expect(ar[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect(ar[key]).not.toBe(en[key]);
    }
    expect(resources.ar.mobile.tabs.notifications).toBe('الإشعارات');
    expect(resources.en.mobile.tabs.notifications).toBe('Notifications');
  });

  it('FR-011 text direction follows the first strong character', () => {
    expect(textDirection('مهمة جديدة')).toBe('rtl');
    expect(textDirection('New mission')).toBe('ltr');
    expect(textDirection('مهمة SOS')).toBe('rtl');
    expect(textDirection('SOS مهمة')).toBe('ltr');
    expect(textDirection('12:30 — بلاغ')).toBe('rtl');
    expect(textDirection('  ')).toBe('auto');
    expect(textDirection('2026')).toBe('auto');
  });
});
