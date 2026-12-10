// S6 P2: the home notification bell and its unread badge (design 01, owner Q9, Q10) and the
// refetch on return to the foreground (owner Q4), against a mocked API client in the contract
// shape (listMyNotifications with `meta.unread_count`, markNotificationRead,
// markAllNotificationsRead; GET /me/reports for the home active card).
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import TabsLayout from '../app/(tabs)/_layout';
import { HomeScreen } from '../src/components/HomeScreen';
import { NotificationBell, NotificationsScreen } from '../src/features/notifications';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockTabScreens: string[] = [];
jest.mock('expo-router', () => {
  // Records the tabs the layout declares (Tabs renders its screens, Tabs.Screen draws nothing).
  function Tabs({ children }: { children: ReactNode }) {
    return children;
  }
  Tabs.Screen = function TabScreen({ name }: { name: string }) {
    mockTabScreens.push(name);
    return null;
  };
  // S10: home refetches the area alerts badge on focus; focus is not driven in this suite.
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({}),
    useFocusEffect: () => undefined,
    Tabs,
  };
});

type Notification = Schema<'Notification'>;
type Options = { query?: Record<string, unknown>; path?: Record<string, unknown> };
type Call = [string, string, Options | undefined];

const ar = resources.ar.mobile.notifications;
const en = resources.en.mobile.notifications;
const fill = (text: string, count: number) => text.replace('{{count}}', String(count));
// The badge is hidden from screen readers (the count is in the bell's name); tests look it up anyway.
const HIDDEN = { includeHiddenElements: true };

// Node's fs, typed locally (the app tsconfig has no Node types). Expo Router turns every file in
// app/(tabs) into a tab, so the folder itself is checked.
declare const __dirname: string;
const fs = jest.requireActual<{ readdirSync: (path: string) => string[] }>('fs');

function note(n: number, extra: Partial<Notification> = {}): Notification {
  return {
    id: `5c1e0a7b-0000-4000-8000-${String(n).padStart(12, '0')}`,
    type: 'status_update',
    report_id: `0b9f2c4a-0000-4000-8000-${String(n).padStart(12, '0')}`,
    alert_id: null,
    title: `إشعار ${n}`,
    body: `نص ${n}`,
    is_read: false,
    created_at: new Date(2026, 11, 6, 10, n).toISOString(),
    ...extra,
  };
}

let request: jest.Mock;
let items: Notification[];
/** Overrides `meta.unread_count` on every list answer; `'omit'` leaves the field out. */
let unreadOverride: number | 'omit' | undefined;
let listError: unknown;

function listPage(query: Record<string, unknown>) {
  const perPage = Number(query.per_page ?? 20);
  const unread = items.filter((n) => !n.is_read).length;
  const meta: Record<string, unknown> = { page: 1, per_page: perPage, total: items.length };
  if (unreadOverride !== 'omit') meta.unread_count = unreadOverride ?? unread;
  return { data: items.slice(0, perPage), meta };
}

// The mock server keeps its own read state, so a refetch after a mutation returns the truth.
function mockApi() {
  items = [note(1), note(2), note(3, { is_read: true })];
  unreadOverride = undefined;
  listError = undefined;
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/me/notifications') {
      if (listError) throw listError;
      return listPage(options?.query ?? {});
    }
    if (method === 'post' && path === '/me/notifications/{notificationId}/read') {
      items = items.map((n) =>
        n.id === options?.path?.notificationId ? { ...n, is_read: true } : n,
      );
      return undefined;
    }
    if (method === 'post' && path === '/me/notifications/read-all') {
      items = items.map((n) => ({ ...n, is_read: true }));
      return undefined;
    }
    if (method === 'get' && path === '/me/reports') {
      return { data: [], meta: { page: 1, per_page: 1, total: 0 } };
    }
    if (method === 'get' && path === '/settings/public') return {};
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const calls = (path: string) => request.mock.calls.filter((c: Call) => c[1] === path);
// The bell's count request (no filter). S10's area alerts badge also asks for one row, filtered by
// `type=geographic_alert`; it is counted apart.
const unreadCalls = () =>
  calls('/me/notifications').filter(
    (c: Call) => c[2]?.query?.per_page === 1 && c[2]?.query?.type === undefined,
  );
const areaBadgeCalls = () =>
  calls('/me/notifications').filter((c: Call) => c[2]?.query?.type === 'geographic_alert');
const listCalls = () =>
  calls('/me/notifications').filter((c: Call) => c[2]?.query?.per_page === 20);

const bell = () => screen.getByTestId('notification-bell');
const badge = () => screen.queryByTestId('notification-badge', HIDDEN);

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
  mockTabScreens.length = 0;
  setAppState('active');
  appStateListeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.add(fn);
    return { remove: () => appStateListeners.delete(fn) } as never;
  });
  await signInAs('Citizen');
  mockApi();
});

describe('FR-011 home notification bell', () => {
  it('FR-011 the home bell shows the unread count from meta.unread_count and opens the notifications screen', async () => {
    unreadOverride = 4;
    await renderApp(<HomeScreen />);

    expect(await within(bell()).findByText('4', HIDDEN)).toBeTruthy();
    // One small request for the count: per_page=1, read from meta.unread_count (not from rows).
    expect(unreadCalls()[0]?.[2]).toEqual({ query: { per_page: 1 } });

    await fireEvent.press(bell());
    expect(mockRouter.push).toHaveBeenCalledWith('/notifications');
  });

  it('FR-011 no badge when unread_count is 0, missing or the request failed; 9+ above 9', async () => {
    unreadOverride = 0;
    const view = await renderApp(<NotificationBell />);
    await waitFor(() => expect(unreadCalls()).toHaveLength(1));
    expect(badge()).toBeNull();
    await view.unmount();

    // N-G2: unread_count is optional in PageMeta. Without it there is no count to show.
    unreadOverride = 'omit';
    const missing = await renderApp(<NotificationBell />);
    await waitFor(() => expect(unreadCalls()).toHaveLength(2));
    expect(badge()).toBeNull();
    await missing.unmount();

    listError = apiError(500, 'internal_error');
    const failed = await renderApp(<NotificationBell />);
    // The query retries once (QueryClient default) before it fails.
    await waitFor(() => expect(unreadCalls()).toHaveLength(4), { timeout: 4000 });
    expect(badge()).toBeNull();
    expect(bell().props.accessibilityLabel).toBe(ar.title);
    await failed.unmount();

    listError = undefined;
    unreadOverride = 9;
    const nine = await renderApp(<NotificationBell />);
    expect(await within(bell()).findByText('9', HIDDEN)).toBeTruthy();
    await nine.unmount();

    unreadOverride = 12;
    await renderApp(<NotificationBell />);
    expect(await within(bell()).findByText(ar.badgeMax, HIDDEN)).toBeTruthy();
    expect(within(bell()).queryByText('12', HIDDEN)).toBeNull();
  }, 10000);

  it('FR-011 a failed refresh of the count removes the badge instead of keeping a stale number', async () => {
    await renderApp(<NotificationBell />);
    expect(await within(bell()).findByText('2', HIDDEN)).toBeTruthy();

    listError = apiError(500, 'internal_error');
    await moveAppTo('background');
    await moveAppTo('active');

    await waitFor(() => expect(badge()).toBeNull(), { timeout: 4000 });
    expect(bell().props.accessibilityLabel).toBe(ar.title);
  }, 10000);

  it('FR-011 the bell is in the home header only; no notifications tab is added', async () => {
    await renderApp(<HomeScreen />);
    // First control on the screen, in the header row next to the welcome text.
    expect(await screen.findByTestId('notification-bell')).toBeTruthy();
    expect(screen.getAllByRole('button')[0]).toBe(bell());

    // Owner Q9: no notifications tab or route file. S10 (owner Q10) adds the Alerts tab 3rd of 4.
    await renderApp(<TabsLayout />);
    expect(mockTabScreens).toEqual(['index', 'reports', 'alerts', 'profile']);
    const tabRoutes = fs.readdirSync(`${__dirname}/../app/(tabs)`);
    expect(tabRoutes.some((file) => file.startsWith('notifications'))).toBe(false);
  });

  it('FR-011 the badge updates after mark read and mark all read', async () => {
    await renderApp(
      <>
        <NotificationBell />
        <NotificationsScreen />
      </>,
    );
    expect(await within(bell()).findByText('2', HIDDEN)).toBeTruthy();
    await screen.findByText('إشعار 1');

    await fireEvent.press(screen.getByTestId(`notification-${note(1).id}`));
    expect(await within(bell()).findByText('1', HIDDEN)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: ar.markAllRead }));
    await waitFor(() => expect(badge()).toBeNull());
    expect(bell().props.accessibilityLabel).toBe(ar.bell_zero);
  });

  it('NFR-022 the bell has an accessible name with the unread count in ar and en', async () => {
    unreadOverride = 5;
    await renderApp(<NotificationBell />);
    await within(bell()).findByText('5', HIDDEN);

    expect(bell().props.accessibilityRole).toBe('button');
    expect(bell().props.accessibilityLabel).toBe(fill(ar.bell_few, 5));
    // The label carries the count, so the badge text is not read twice.
    expect(badge()?.props.importantForAccessibility).toBe('no-hide-descendants');

    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await waitFor(() => expect(bell().props.accessibilityLabel).toBe(fill(en.bell_other, 5)));
  });

  it('NFR-022 Arabic bell labels use the right plural form; 9+ is the same in ar and en', async () => {
    for (const [count, form] of [
      [1, ar.bell_one],
      [2, ar.bell_two],
      [11, ar.bell_many],
    ] as const) {
      unreadOverride = count;
      const view = await renderApp(<NotificationBell />);
      await waitFor(() => expect(bell().props.accessibilityLabel).toBe(fill(form, count)));
      await view.unmount();
    }
    expect(ar.badgeMax).toBe('9+');
    expect(en.badgeMax).toBe('9+');
  });
});

describe('FR-010 foreground refetch', () => {
  it('FR-010 returning to the foreground refetches notifications and my reports', async () => {
    await renderApp(
      <>
        <HomeScreen />
        <NotificationsScreen />
      </>,
    );
    await within(bell()).findByText('2', HIDDEN);
    await waitFor(() => expect(calls('/me/reports')).toHaveLength(1));
    expect(listCalls()).toHaveLength(1);
    expect(unreadCalls()).toHaveLength(1);

    expect(areaBadgeCalls()).toHaveLength(1);

    await moveAppTo('background');
    // Nothing is fetched while the app is in the background.
    expect(calls('/me/reports')).toHaveLength(1);
    expect(unreadCalls()).toHaveLength(1);
    expect(areaBadgeCalls()).toHaveLength(1);

    items = [note(4), ...items];
    await moveAppTo('active');

    await waitFor(() => expect(calls('/me/reports')).toHaveLength(2));
    await waitFor(() => expect(unreadCalls()).toHaveLength(2));
    await waitFor(() => expect(listCalls()).toHaveLength(2));
    // S10 (FR-012): the home area alerts badge also refetches on return, never in the background.
    await waitFor(() => expect(areaBadgeCalls()).toHaveLength(2));
    expect(await within(bell()).findByText('3', HIDDEN)).toBeTruthy();
    expect(await screen.findByText('إشعار 4')).toBeTruthy();
  });

  it('FR-010 the foreground listener stops after unmount (no refetch from a stale tree)', async () => {
    expect(appStateListeners.size).toBe(0);
    const app = await renderApp(<NotificationBell />);
    await within(bell()).findByText('2', HIDDEN);
    expect(appStateListeners.size).toBe(1);
    await app.unmount();
    expect(appStateListeners.size).toBe(0);
  });
});
