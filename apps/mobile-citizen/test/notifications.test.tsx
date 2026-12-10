// S6 P1: citizen notification centre (FR-011, FR-038, NFR-022; design 08), against a mocked API
// client in the contract shape (listMyNotifications, markNotificationRead, markAllNotificationsRead).
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { NotificationsScreen, textDirection } from '../src/features/notifications';
import { notificationsApi } from '../src/features/notifications/api/notifications.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

type Notification = Schema<'Notification'>;

const ar = resources.ar.mobile.notifications;
const en = resources.en.mobile.notifications;
const light = colorsFor('light', 'citizen');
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
  const d = new Date(now.getFullYear(), now.getMonth() === 0 ? 1 : 0, 12, 14, 20);
  return d.toISOString();
};

function note(n: number, extra: Partial<Notification> = {}): Notification {
  return {
    id: `5c1e0a7b-0000-4000-8000-${String(n).padStart(12, '0')}`,
    type: 'status_update',
    report_id: `0b9f2c4a-0000-4000-8000-${String(n).padStart(12, '0')}`,
    alert_id: null,
    title: `إشعار ${n}`,
    body: `نص ${n}`,
    is_read: true,
    created_at: today(10, n),
    ...extra,
  };
}

const EN_ROUTE = note(1, {
  title: 'الوحدة في الطريق',
  body: 'بلاغ الحريق في المزة: الوحدة الميدانية متجهة إلى الموقع.',
  is_read: false,
  created_at: today(22, 47),
});
const ASSIGNED = note(2, {
  type: 'assignment',
  title: 'حُوّل بلاغك إلى وحدة ميدانية',
  body: 'بلاغ الحريق في المزة أُسند إلى وحدة مختصة.',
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
// FR-038: the closure of the citizen's own anonymous report. Nothing in a notification says the
// report was anonymous, and the app hides nothing.
const CLOSED = note(5, {
  type: 'closure',
  title: 'أُغلق بلاغك',
  body: 'بلاغ النشاط المشبوه في باب توما. سبب الإغلاق: تمت معالجة الحالة.',
  created_at: earlierThisYear(),
});

type Options = { query?: Record<string, unknown>; path?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
let items: Notification[];
let listResult: (query: Record<string, unknown>) => Promise<unknown>;
let markResult: (id: string) => Promise<void>;
let markAllResult: () => Promise<void>;

function page(data: Notification[], pageNo = 1, total = data.length, unread?: number) {
  return {
    data,
    meta: {
      page: pageNo,
      per_page: 20,
      total,
      unread_count: unread ?? data.filter((n) => !n.is_read).length,
    },
  };
}

// The mock server keeps its own read state, so a refetch after a mutation returns the truth.
function mockApi() {
  items = [EN_ROUTE, ASSIGNED, AREA, CLOSED];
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
    if (method === 'get' && path === '/me') return undefined;
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const calls = (path: string) => request.mock.calls.filter((c: Call) => c[1] === path);
const listCalls = () => calls('/me/notifications').map((c: Call) => c[2]?.query);
const markCalls = () =>
  calls('/me/notifications/{notificationId}/read').map((c: Call) => c[2]?.path?.notificationId);

const row = (title: string) => screen.getByTestId(`notification-${rowId(title)}`);
const rowId = (title: string) =>
  [EN_ROUTE, ASSIGNED, AREA, CLOSED, ...items].find((n) => n.title === title)?.id ?? 'missing';
const dot = (n: Notification) => screen.queryByTestId(`unread-dot-${n.id}`);

beforeEach(async () => {
  await resetAll();
  mockRouter.push.mockClear();
  await signInAs('Citizen');
  mockApi();
});

describe('FR-011 notifications api', () => {
  it('FR-011 lists, marks one read and marks all read on the contract paths (204 is success)', async () => {
    await expect(notificationsApi.list({ page: 2, per_page: 20 })).resolves.toEqual(page(items));
    await expect(notificationsApi.markRead(EN_ROUTE.id)).resolves.toBeUndefined();
    await expect(notificationsApi.markAllRead()).resolves.toBeUndefined();

    expect(request.mock.calls.map((c: Call) => [c[0], c[1], c[2]])).toEqual([
      ['get', '/me/notifications', { query: { page: 2, per_page: 20 } }],
      [
        'post',
        '/me/notifications/{notificationId}/read',
        { path: { notificationId: EN_ROUTE.id } },
      ],
      ['post', '/me/notifications/read-all', undefined],
    ]);
  });
});

describe('FR-011 notifications screen', () => {
  it('FR-011 the notifications screen lists my notifications newest first with title, body, time and an unread marker', async () => {
    await renderApp(<NotificationsScreen />);

    expect(await screen.findByText(EN_ROUTE.title)).toBeTruthy();
    expect(screen.getByRole('header', { name: ar.title })).toBeTruthy();
    // The order the server returns (newest first) is the order on screen.
    const rows = screen.getAllByTestId(/^notification-/);
    expect(rows.map((r) => r.props.testID)).toEqual(
      [EN_ROUTE, ASSIGNED, AREA, CLOSED].map((n) => `notification-${n.id}`),
    );
    expect(listCalls()[0]).toEqual({ page: 1, per_page: 20 });

    const first = within(row(EN_ROUTE.title));
    expect(first.getByText(EN_ROUTE.body as string)).toBeTruthy();
    expect(first.getByText(/^اليوم 22:47$/)).toBeTruthy();
    // Not today: day and time, Latin digits ("12 Nov 14:20" / «12 كانون الثاني 14:20»).
    expect(within(row(CLOSED.title)).getByText(/^12 .+ 14:20$/)).toBeTruthy();

    expect(dot(EN_ROUTE)).toBeTruthy();
    expect(dot(ASSIGNED)).toBeTruthy();
    expect(dot(AREA)).toBeNull();
    expect(dot(CLOSED)).toBeNull();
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

  it('FR-011 tapping an unread notification marks it read and opens its report', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);

    await fireEvent.press(row(EN_ROUTE.title));

    expect(markCalls()).toEqual([EN_ROUTE.id]);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: EN_ROUTE.report_id },
    });
    await waitFor(() => expect(dot(EN_ROUTE)).toBeNull());
    expect(dot(ASSIGNED)).toBeTruthy();
  });

  it('FR-011 tapping a read notification opens its report without a mark read request', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(CLOSED.title);

    await fireEvent.press(row(CLOSED.title));

    expect(markCalls()).toEqual([]);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: CLOSED.report_id },
    });
  });

  it('FR-011 FR-012 a notification without report_id or alert_id is marked read, stays on the list and shows the gentle notice', async () => {
    // S10 owner Q4: only an area alert notification *without* alert_id keeps the S6 notice.
    items = items.map((n) => (n.id === AREA.id ? { ...n, is_read: false, alert_id: null } : n));
    const alertSpy = jest.spyOn(Alert, 'alert');
    await renderApp(<NotificationsScreen />);
    await screen.findByText(AREA.title);
    expect(screen.queryByText(ar.noReport)).toBeNull();

    await fireEvent.press(row(AREA.title));

    expect(markCalls()).toEqual([AREA.id]);
    expect(mockRouter.push).not.toHaveBeenCalled();
    // An in-app info callout, not a native dialog (it follows the app theme).
    expect(await screen.findByText(ar.noReport)).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId(`unread-dot-${AREA.id}`)).toBeNull());
    expect(screen.getByText(EN_ROUTE.title)).toBeTruthy();
  });

  it('FR-012 FR-011 an area alert notification with alert_id is marked read and opens its alert (S10 Q4)', async () => {
    items = items.map((n) => (n.id === AREA.id ? { ...n, is_read: false } : n));
    await renderApp(<NotificationsScreen />);
    await screen.findByText(AREA.title);

    await fireEvent.press(row(AREA.title));

    expect(markCalls()).toEqual([AREA.id]);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/alerts/[alertId]',
      params: { alertId: AREA.alert_id },
    });
    expect(screen.queryByText(ar.noReport)).toBeNull();
    await waitFor(() => expect(screen.queryByTestId(`unread-dot-${AREA.id}`)).toBeNull());
  });

  it('FR-011 a failed mark read does not block opening the report and the unread marker comes back', async () => {
    let releaseFailure: () => void = () => {};
    markResult = () =>
      new Promise((_, reject) => {
        releaseFailure = () => reject(apiError(0, 'network_error'));
      });
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);

    await fireEvent.press(row(EN_ROUTE.title));

    // Opened at once, before the mark read answers; the marker is cleared optimistically.
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: EN_ROUTE.report_id },
    });
    await waitFor(() => expect(dot(EN_ROUTE)).toBeNull());

    // The refetch after the failure never answers here, so only the rollback can restore the dot.
    listResult = () => new Promise(() => {});
    await act(async () => releaseFailure());
    await waitFor(() => expect(dot(EN_ROUTE)).toBeTruthy());
  });

  it('FR-011 a mark read answered 404 refetches the list', async () => {
    markResult = async (id) => {
      items = items.filter((n) => n.id !== id);
      throw apiError(404, 'not_found');
    };
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);
    const before = listCalls().length;

    await fireEvent.press(row(EN_ROUTE.title));

    await waitFor(() => expect(listCalls().length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText(EN_ROUTE.title)).toBeNull());
  });

  it('FR-011 title and body are shown exactly as the server returns them, Arabic, English and mixed text keep their own direction', async () => {
    const english = note(31, {
      title: 'Unit en route',
      body: 'Fire report in Mazzeh: the field unit is heading to the location.',
      is_read: false,
    });
    const mixed = note(32, {
      title: 'نداء SOS في البرامكة',
      body: 'SOS request in Baramkeh — أُغلق',
    });
    const noBody = note(33, { title: '  عنوان بمسافات  ', body: null });
    items = [english, mixed, noBody];
    await renderApp(<NotificationsScreen />);

    // Arabic UI: an English text is not reordered or translated, and it reads left to right.
    const title = await screen.findByText('Unit en route');
    expect(title).toHaveStyle({ writingDirection: 'ltr' });
    expect(screen.getByText(english.body as string)).toHaveStyle({ writingDirection: 'ltr' });
    // Mixed text follows its first strong character.
    expect(screen.getByText('نداء SOS في البرامكة')).toHaveStyle({ writingDirection: 'rtl' });
    expect(screen.getByText('SOS request in Baramkeh — أُغلق')).toHaveStyle({
      writingDirection: 'ltr',
    });
    // Exactly as returned (no trimming or rewriting); a null body draws no empty line.
    expect(screen.getByText('  عنوان بمسافات  ', { normalizer: (s) => s })).toBeTruthy();
    const quiet = within(screen.getByTestId(`notification-${noBody.id}`));
    expect(quiet.queryByText('null')).toBeNull();
    expect(quiet.getAllByText(/./)).toHaveLength(2); // title and time only
    // Laid out from the UI start edge.
    expect(title.props.className).toContain('text-start');
  });

  it('FR-011 mark all read clears every unread marker and rolls back on failure', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);
    const markAll = screen.getByRole('button', { name: ar.markAllRead });

    let fail = true;
    markAllResult = async () => {
      if (fail) throw apiError(500, 'internal_error');
      items = items.map((n) => ({ ...n, is_read: true }));
    };
    // The refetch after the failure never answers, so only the rollback can restore the dots.
    listResult = () => new Promise(() => {});
    await fireEvent.press(markAll);
    expect(await screen.findByText(ar.markAllFailed)).toBeTruthy();
    expect(dot(EN_ROUTE)).toBeTruthy();
    expect(dot(ASSIGNED)).toBeTruthy();

    fail = false;
    listResult = async () => page(items);
    await fireEvent.press(markAll);
    await waitFor(() => expect(dot(EN_ROUTE)).toBeNull());
    expect(dot(ASSIGNED)).toBeNull();
    expect(calls('/me/notifications/read-all')).toHaveLength(2);
    await waitFor(() => expect(screen.queryByText(ar.markAllFailed)).toBeNull());
    // Nothing unread any more: the action is disabled.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: ar.markAllRead })).toBeDisabled(),
    );
  });

  it('FR-011 mark all read is disabled when nothing is unread', async () => {
    items = [AREA, CLOSED];
    await renderApp(<NotificationsScreen />);
    await screen.findByText(AREA.title);

    const markAll = screen.getByRole('button', { name: ar.markAllRead });
    expect(markAll).toBeDisabled();
    await fireEvent.press(markAll);
    expect(calls('/me/notifications/read-all')).toHaveLength(0);
  });

  it('FR-011 empty, loading and error-with-retry states', async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    listResult = () => new Promise((resolve) => (resolveFirst = resolve));
    const view = await renderApp(<NotificationsScreen />);
    expect(await screen.findByText(resources.ar.common.loading)).toBeTruthy();
    await act(async () => resolveFirst(page([])));
    expect(await screen.findByText(ar.emptyTitle)).toBeTruthy();
    expect(screen.getByText(ar.emptyBody)).toBeTruthy();
    await view.unmount();

    let fail = true;
    listResult = async () => {
      if (fail) throw apiError(0, 'network_error');
      return page([EN_ROUTE]);
    };
    await renderApp(<NotificationsScreen />);
    expect(await screen.findByText(ar.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText(EN_ROUTE.title)).toBeTruthy();
  });

  it('FR-011 the back arrow goes back', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);

    await fireEvent.press(screen.getByTestId('back-arrow-right'));

    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('FR-038 reporter notifications', () => {
  it('FR-038 a closure notification of my anonymous report is listed like any other', async () => {
    await renderApp(<NotificationsScreen />);

    const closed = within(await screen.findByTestId(`notification-${CLOSED.id}`));
    expect(closed.getByText(CLOSED.title)).toBeTruthy();
    expect(closed.getByText(CLOSED.body as string)).toBeTruthy();
    expect(closed.getByTestId('notification-icon-closure', HIDDEN)).toBeTruthy();
    // Every row the server returned is shown; none is filtered.
    expect(screen.getAllByTestId(/^notification-[0-9a-f-]+$/)).toHaveLength(items.length);

    await fireEvent.press(row(CLOSED.title));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: CLOSED.report_id },
    });
  });
});

describe('NFR-022 notifications accessibility and language', () => {
  it('NFR-022 unread is shown by a dot, a light background and an accessible state, not colour alone; strings exist in ar and en', async () => {
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);

    // Each row is one button whose name has the title, body, time and (when unread) "unread".
    const unread = row(EN_ROUTE.title);
    expect(unread.props.accessibilityRole).toBe('button');
    expect(unread.props.accessibilityLabel).toContain(EN_ROUTE.title);
    expect(unread.props.accessibilityLabel).toContain(EN_ROUTE.body);
    expect(unread.props.accessibilityLabel).toMatch(/22:47/);
    expect(unread.props.accessibilityLabel).toContain(ar.unread);
    expect(unread).toHaveStyle({ backgroundColor: light['surface-raised'] });
    expect(dot(EN_ROUTE)).toHaveStyle({ backgroundColor: light.link });

    const read = row(CLOSED.title);
    expect(read.props.accessibilityLabel).not.toContain(ar.unread);
    expect(read).toHaveStyle({ backgroundColor: light.background });

    // One icon per type (design 08).
    expect(
      within(row(EN_ROUTE.title)).getByTestId('notification-icon-status_update', HIDDEN),
    ).toBeTruthy();
    expect(
      within(row(ASSIGNED.title)).getByTestId('notification-icon-assignment', HIDDEN),
    ).toBeTruthy();
    expect(
      within(row(AREA.title)).getByTestId('notification-icon-geographic_alert', HIDDEN),
    ).toBeTruthy();
  });

  it('NFR-022 the screen reads in English with the English strings', async () => {
    useLanguageStore.getState().setLanguage('en');
    await renderApp(<NotificationsScreen />);
    await screen.findByText(EN_ROUTE.title);

    expect(screen.getByRole('header', { name: en.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: en.markAllRead })).toBeTruthy();
    expect(screen.getByText(/^Today 22:47$/)).toBeTruthy();
    expect(row(EN_ROUTE.title).props.accessibilityLabel).toContain(en.unread);
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();
  });

  it('NFR-022 every notification string exists in Arabic and English', () => {
    const keys = [
      'title',
      'markAllRead',
      'markAllFailed',
      'unread',
      'emptyTitle',
      'emptyBody',
      'loadError',
      'loadingMore',
      'noReport',
    ] as const;
    for (const key of keys) {
      expect(ar[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect(ar[key]).not.toBe(en[key]);
    }
    expect(ar.title).toBe('الإشعارات');
    expect(ar.markAllRead).toBe('تعليم الكل كمقروء');
    expect(en.title).toBe('Notifications');
    expect(en.markAllRead).toBe('Mark all read');
  });

  it('FR-011 text direction follows the first strong character', () => {
    expect(textDirection('الوحدة في الطريق')).toBe('rtl');
    expect(textDirection('Unit en route')).toBe('ltr');
    expect(textDirection('نداء SOS')).toBe('rtl');
    expect(textDirection('SOS نداء')).toBe('ltr');
    expect(textDirection('12:30 — بلاغ')).toBe('rtl');
    expect(textDirection('  ')).toBe('auto');
    expect(textDirection('2026')).toBe('auto');
  });
});
