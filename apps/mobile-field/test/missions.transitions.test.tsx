// S7 P3: mission status transitions (FR-032, FR-038, NFR-013, NFR-022; designs 03, 04, 05), against a
// mocked API client in the contract shape (markEnRoute, markOnSite, markMissionCompleted →
// MissionUpdateResult; 404; 409 invalid_state_transition / assignment_not_active,
// STATE_TRANSITIONS.md §1.3). The server is a stateful fake of the strict chain
// assigned → en_route → on_site → mission_completed (Prism keeps no state, plan §5 P3).
// Owner Q5: no confirmation for en route / on site; a confirmation only for "Mission completed".
// Not in P3: the field action report button (P4), the location send after a transition (P5a),
// realtime (P7, blocked by RT-G1..G3).
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';
import MissionDetailRoute from '../app/missions/[assignmentId]';
import { AppProviders } from '../src/components/AppProviders';
import { missionsApi } from '../src/features/missions/api/missions.api';
import { useMissionTransition } from '../src/features/missions/hooks/useMissionTransition';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof ReactModule>('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(() => effect(), [effect]);
    },
  };
});

type Detail = Schema<'FieldAssignment'>;
type Summary = Schema<'FieldAssignmentSummary'>;
type Update = Schema<'MissionUpdateResult'>;
type Status = Schema<'MissionStatus'>;

const ar = resources.ar.mobile.missions;
const tr = ar.transition;
const en = resources.en.mobile.missions.transition;
const errAr = resources.ar.errors;
const light = colorsFor('light', 'field');
const dark = colorsFor('dark', 'field');

const EN_ROUTE = '/field/assignments/{assignmentId}/en-route';
const ON_SITE = '/field/assignments/{assignmentId}/on-site';
const COMPLETE = '/field/assignments/{assignmentId}/complete';
type TransitionPath = typeof EN_ROUTE | typeof ON_SITE | typeof COMPLETE;
const RULE: Record<TransitionPath, { from: Status; to: Status; stamp: keyof Detail }> = {
  [EN_ROUTE]: { from: 'assigned', to: 'en_route', stamp: 'en_route_at' },
  [ON_SITE]: { from: 'en_route', to: 'on_site', stamp: 'on_site_at' },
  [COMPLETE]: { from: 'on_site', to: 'mission_completed', stamp: 'completed_at' },
};

const today = (h: number, m: number) => {
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toISOString();
};

// Design 03: a new mission, identified reporter (the reporter is not what P3 tests).
const NEW: Detail = {
  id: 'a0000000-0000-4000-8000-00000000000a',
  report_id: 'c41e77a2-2222-4000-8000-000000000002',
  mission_status: 'assigned',
  assigned_at: today(22, 52),
  en_route_at: null,
  on_site_at: null,
  completed_at: null,
  cancelled_at: null,
  report: {
    report_type: { id: 2, category: 'الطوارئ المدنية', name: 'تسرب غاز' },
    severity: 'high',
    status: 'assigned',
    location_text: 'المزة، قرب ساحة المواساة، بناء الياسمين',
    location: { latitude: 33.5061, longitude: 36.2578 },
  },
  description: 'رائحة غاز قوية في مدخل البناء.',
  reporter: { is_anonymous: false, display_name: 'سارة الأحمد' },
  attachments: [],
};
const at = (status: Status, extra: Partial<Detail> = {}): Detail => ({
  ...NEW,
  mission_status: status,
  report: { ...NEW.report, status: status === 'cancelled' ? 'assigned' : status },
  ...extra,
});
const EN_ROUTE_MISSION = at('en_route', { en_route_at: today(22, 54) });
const ON_SITE_MISSION = at('on_site', { en_route_at: today(22, 54), on_site_at: today(22, 58) });
const COMPLETED_MISSION = at('mission_completed', {
  en_route_at: today(22, 54),
  on_site_at: today(22, 58),
  completed_at: today(23, 20),
});
const CANCELLED_MISSION = at('cancelled', { cancelled_at: today(22, 55) });

const summaryOf = (detail: Detail): Summary => ({
  id: detail.id,
  report_id: detail.report_id,
  mission_status: detail.mission_status,
  assigned_at: detail.assigned_at,
  report: detail.report,
});

type Options = { path?: Record<string, string>; query?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
/** The server's current assignment (stateful fake of the strict chain). */
let server: Detail;
let getDetail: () => Promise<Detail>;
let post: (path: TransitionPath) => Promise<Update>;
const STAMP_TIMES: Record<TransitionPath, string> = {
  [EN_ROUTE]: today(22, 54),
  [ON_SITE]: today(22, 58),
  [COMPLETE]: today(23, 20),
};

/** STATE_TRANSITIONS.md rows 3–5: only the next step is allowed; a cancelled mission is not active. */
async function advance(path: TransitionPath): Promise<Update> {
  const rule = RULE[path];
  if (server.mission_status === 'cancelled') throw apiError(409, 'assignment_not_active');
  if (server.mission_status !== rule.from) throw apiError(409, 'invalid_state_transition');
  server = {
    ...server,
    mission_status: rule.to,
    [rule.stamp]: STAMP_TIMES[path],
    report: { ...server.report, status: rule.to as Detail['report']['status'] },
  };
  return { assignment: summaryOf(server), report_status: server.report.status };
}

function mockApi(initial: Detail) {
  server = initial;
  getDetail = async () => server;
  post = advance;
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/field/assignments/{assignmentId}') {
      expect(options?.path?.assignmentId).toBe(initial.id);
      return getDetail();
    }
    if (method === 'get' && path === '/field/assignments') {
      return { data: [summaryOf(server)], meta: { page: 1, per_page: 20, total: 1 } };
    }
    if (method === 'post' && path in RULE) {
      expect(options).toEqual({ path: { assignmentId: initial.id } });
      return post(path as TransitionPath);
    }
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const postCalls = () => request.mock.calls.filter((c: Call) => c[0] === 'post');
const detailCalls = () =>
  request.mock.calls.filter((c: Call) => c[1] === '/field/assignments/{assignmentId}');

async function open(detail: Detail) {
  mockApi(detail);
  mockParams = { assignmentId: detail.id };
  await renderApp(<MissionDetailRoute />);
  await screen.findByText(detail.report.report_type.name);
}

const LABELS = [tr.enRoute, tr.onSite, tr.complete];
const transitionButtons = () => LABELS.flatMap((name) => screen.queryAllByRole('button', { name }));
const header = (name: string) => screen.findByRole('header', { name });
const stepState = (name: 'assigned' | 'en_route' | 'on_site' | 'completed') =>
  String(screen.getByTestId(`mission-step-${name}`).props.accessibilityLabel);

let alertSpy: jest.SpyInstance;
/** Presses a button of the last Alert (the completion confirmation, owner Q5). */
async function pressAlertButton(index: number) {
  const buttons = alertSpy.mock.calls.at(-1)?.[2] as AlertButton[] | undefined;
  await act(async () => {
    buttons?.[index]?.onPress?.();
  });
}

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await signInAs('Field Unit Representative', {
    field_unit: { id: 3, name: 'إطفاء المزة 3', unit_type: 'الدفاع المدني' },
  });
  mockApi(NEW);
});

describe('FR-032 mission transition api', () => {
  it.each([
    ['markEnRoute', EN_ROUTE],
    ['markOnSite', ON_SITE],
    ['markMissionCompleted', COMPLETE],
  ] as const)('FR-032 %s is a POST on its contract path with no body', async (fn, path) => {
    server = at(RULE[path].from);
    await missionsApi[fn](NEW.id);
    expect(request.mock.calls.map((c: Call) => [c[0], c[1], c[2]])).toEqual([
      ['post', path, { path: { assignmentId: NEW.id } }],
    ]);
  });

  it('FR-032 the app has the three explicit operations only (no generic status call)', () => {
    expect(Object.keys(missionsApi).sort()).toEqual([
      'get',
      'list',
      'markEnRoute',
      'markMissionCompleted',
      'markOnSite',
    ]);
  });
});

describe('FR-032 one transition button per status (designs 03, 04, 05)', () => {
  it.each([
    [NEW, tr.enRoute, 'بدء التحرك · في الطريق'],
    [EN_ROUTE_MISSION, tr.onSite, 'وصلنا إلى الموقع'],
    [ON_SITE_MISSION, tr.complete, 'اكتملت المهمة'],
  ] as const)(
    'FR-032 FR-038 %#: the next step only, with the notified footnote',
    async (detail, label, arabic) => {
      await open(detail);
      expect(label).toBe(arabic);
      expect(transitionButtons().map((b) => b.props.accessibilityLabel)).toEqual([label]);
      // FR-038 is server side; the app only shows the design's note.
      expect(screen.getByText(tr.footnote)).toBeTruthy();
      expect(tr.footnote).toBe('يُشعَر المبلّغ وغرفة العمليات تلقائياً عند كل تحديث.');
    },
  );

  it.each([COMPLETED_MISSION, CANCELLED_MISSION])(
    'FR-032 a %# terminal mission (completed, cancelled) has no transition button and no footnote',
    async (detail) => {
      await open(detail);
      expect(transitionButtons()).toHaveLength(0);
      expect(screen.queryByText(tr.footnote)).toBeNull();
    },
  );
});

describe('FR-032 transitions update the mission from the server answer', () => {
  it('FR-032 "Start moving" sends markEnRoute once and shows the en route mission from the server', async () => {
    const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    await open(NEW);
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(alertSpy).not.toHaveBeenCalled();
    expect(await header(ar.detail.titleActive)).toBeTruthy();
    expect(postCalls().map((c: Call) => c[1])).toEqual([EN_ROUTE]);
    expect(within(screen.getByTestId('mission-status-badge')).getByText(ar.status.en_route));
    // The step time comes from the refetched FieldAssignment (MissionUpdateResult has none).
    await waitFor(() => expect(stepState('en_route')).toContain('22:54'));
    expect(stepState('en_route')).toContain(ar.detail.stepState.current);
    expect(stepState('assigned')).toContain(ar.detail.stepState.done);
    expect(screen.getByRole('button', { name: tr.onSite })).toBeTruthy();
    expect(detailCalls().length).toBeGreaterThanOrEqual(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['missions'] });
  });

  it('FR-032 the full chain assigned → en route → on site → completed (completion confirmed)', async () => {
    await open(NEW);
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    await fireEvent.press(await screen.findByRole('button', { name: tr.onSite }));
    await fireEvent.press(await screen.findByRole('button', { name: tr.complete }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    await pressAlertButton(1);
    expect(await header(ar.detail.titleCompleted)).toBeTruthy();
    expect(postCalls().map((c: Call) => c[1])).toEqual([EN_ROUTE, ON_SITE, COMPLETE]);
    await waitFor(() => expect(stepState('completed')).toContain('23:20'));
    expect(transitionButtons()).toHaveLength(0);
    expect(screen.queryByText(tr.footnote)).toBeNull();
  });

  it('FR-032 "Mission completed" asks first (owner Q5): cancel sends nothing, confirm sends once', async () => {
    await open(ON_SITE_MISSION);
    await fireEvent.press(screen.getByRole('button', { name: tr.complete }));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = alertSpy.mock.calls[0] as [string, string, AlertButton[]];
    expect(title).toBe(tr.confirmCompleteTitle);
    expect(body).toBe(tr.confirmCompleteBody);
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      [tr.confirmCancel, 'cancel'],
      [tr.confirmComplete, undefined],
    ]);
    await pressAlertButton(0);
    expect(postCalls()).toHaveLength(0);
    expect(screen.getByRole('header', { name: ar.detail.titleActive })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: tr.complete }));
    await pressAlertButton(1);
    expect(await header(ar.detail.titleCompleted)).toBeTruthy();
    expect(postCalls().map((c: Call) => c[1])).toEqual([COMPLETE]);
  });

  it('FR-032 two presses in the same tick (before the busy re-render) send one request', async () => {
    let finish: (value: Update) => void = () => undefined;
    post = () =>
      new Promise<Update>((resolve) => {
        finish = resolve;
      });
    const { result } = await renderHook(() => useMissionTransition(NEW.id), {
      wrapper: ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>,
    });
    await act(async () => {
      result.current.run('markEnRoute');
      result.current.run('markEnRoute');
    });
    expect(postCalls()).toHaveLength(1);
    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => finish(await advance(EN_ROUTE)));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    // After the answer the lock is released: a new press sends again (and the server decides).
    post = advance;
    await act(async () => result.current.run('markOnSite'));
    await waitFor(() => expect(postCalls()).toHaveLength(2));
  });

  it('FR-032 the button is busy and disabled while the request runs: a second press sends nothing', async () => {
    let finish: (value: Update) => void = () => undefined;
    await open(NEW);
    post = () =>
      new Promise<Update>((resolve) => {
        finish = resolve;
      });
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: tr.enRoute })).toHaveProp('accessibilityState', {
        disabled: true,
        busy: true,
      }),
    );
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(postCalls()).toHaveLength(1);
    // The mission does not move before the server answers.
    expect(screen.getByRole('header', { name: ar.detail.titleAssigned })).toBeTruthy();
    expect(stepState('assigned')).toContain(ar.detail.stepState.current);
    const result = await advance(EN_ROUTE);
    await act(async () => finish(result));
    expect(await header(ar.detail.titleActive)).toBeTruthy();
    expect(postCalls()).toHaveLength(1);
  });

  it('FR-032 the completion button is locked while it runs (no second confirmation sends)', async () => {
    let finish: (value: Update) => void = () => undefined;
    await open(ON_SITE_MISSION);
    post = () =>
      new Promise<Update>((resolve) => {
        finish = resolve;
      });
    await fireEvent.press(screen.getByRole('button', { name: tr.complete }));
    await pressAlertButton(1);
    await pressAlertButton(1);
    expect(postCalls()).toHaveLength(1);
    await act(async () => finish(await advance(COMPLETE)));
    expect(await header(ar.detail.titleCompleted)).toBeTruthy();
    expect(postCalls()).toHaveLength(1);
  });
});

describe('FR-032 failed transitions never show an unconfirmed status', () => {
  it('FR-032 D-01/D-03 409 assignment_not_active: localized message, refetch, the cancelled mission, no button', async () => {
    const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    await open(NEW);
    // Reassigned or closed by the operations room while the screen was open.
    server = CANCELLED_MISSION;
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(await screen.findByText(errAr.assignment_not_active)).toBeTruthy();
    expect(screen.getByText(tr.failed)).toBeTruthy();
    expect(await header(ar.detail.titleCancelled)).toBeTruthy();
    expect(screen.getByText(ar.detail.cancelledNotice)).toBeTruthy();
    expect(transitionButtons()).toHaveLength(0);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['missions'] });
    expect(postCalls()).toHaveLength(1);
  });

  it('FR-032 409 invalid_state_transition (moved by another representative): message and the refreshed state', async () => {
    await open(NEW);
    server = EN_ROUTE_MISSION;
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(await screen.findByText(errAr.invalid_state_transition)).toBeTruthy();
    expect(await header(ar.detail.titleActive)).toBeTruthy();
    expect(screen.getByRole('button', { name: tr.onSite })).toBeTruthy();
    expect(postCalls()).toHaveLength(1);
  });

  it.each([
    ['network failure', apiError(0, 'network_error'), errAr.network_error],
    ['server error', apiError(500, 'internal_error'), errAr.internal_error],
    ['403 forbidden', apiError(403, 'forbidden'), errAr.forbidden],
  ])(
    'FR-032 a %s keeps the confirmed status, shows the message and is never retried or queued',
    async (_name, error, message) => {
      await open(NEW);
      post = async () => {
        throw error;
      };
      await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.getByText(tr.failed)).toBeTruthy();
      expect(screen.getByRole('header', { name: ar.detail.titleAssigned })).toBeTruthy();
      expect(within(screen.getByTestId('mission-status-badge')).getByText(ar.status.assigned));
      expect(stepState('assigned')).toContain(ar.detail.stepState.current);
      expect(stepState('en_route')).toContain(ar.detail.stepState.pending);
      const button = screen.getByRole('button', { name: tr.enRoute });
      expect(button).toHaveProp('accessibilityState', { disabled: false, busy: false });
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(postCalls()).toHaveLength(1);
      expect(detailCalls()).toHaveLength(1);
    },
  );

  it('FR-032 pressing again after a failure sends a new request and clears the message on success', async () => {
    await open(NEW);
    post = async () => {
      throw apiError(0, 'network_error');
    };
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(await screen.findByText(errAr.network_error)).toBeTruthy();
    post = advance;
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(await header(ar.detail.titleActive)).toBeTruthy();
    expect(screen.queryByText(errAr.network_error)).toBeNull();
    expect(screen.queryByText(tr.failed)).toBeNull();
    expect(postCalls()).toHaveLength(2);
  });

  it("FR-032 a 404 (no longer this unit's) refreshes and shows not found with the way back", async () => {
    await open(NEW);
    post = async () => {
      throw apiError(404, 'not_found');
    };
    getDetail = async () => {
      throw apiError(404, 'not_found');
    };
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(
      await screen.findByRole('button', { name: ar.detail.backToMissions }, { timeout: 5000 }),
    ).toBeTruthy();
    expect(screen.getAllByText(errAr.not_found).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(NEW.report.report_type.name)).toBeNull();
    expect(transitionButtons()).toHaveLength(0);
  });
});

describe('NFR-013 transition privacy (H1)', () => {
  it('NFR-013 identity-like extras in a MissionUpdateResult are never drawn or kept', async () => {
    const secrets = ['Hidden Reporter', '+963911111111', 'hidden@example.com'];
    await open(
      at('assigned', {
        reporter: {
          is_anonymous: true,
          display_name: 'Anonymous Reporter',
        } as unknown as Detail['reporter'],
      }),
    );
    post = async (path) => {
      const result = await advance(path);
      return {
        ...result,
        assignment: {
          ...result.assignment,
          reporter_name: secrets[0],
          reporter_phone: secrets[1],
          reporter_email: secrets[2],
        } as Summary,
      };
    };
    // The refetched detail stays anonymous (H1 is the server's projection).
    await fireEvent.press(screen.getByRole('button', { name: tr.enRoute }));
    expect(await header(ar.detail.titleActive)).toBeTruthy();
    const tree = JSON.stringify(screen.toJSON());
    for (const secret of secrets) expect(tree).not.toContain(secret);
    expect(screen.getByText(ar.detail.anonymousReporter)).toBeTruthy();
  });
});

describe('NFR-022 transition language and theme', () => {
  it('NFR-022 the buttons, footnote and confirmation read in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    await open(NEW);
    expect(screen.getByRole('button', { name: 'Start moving · En route' })).toBeTruthy();
    expect(
      screen.getByText(
        'The reporter and the operations room are notified automatically on every update.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: en.enRoute }));
    expect(await screen.findByRole('button', { name: 'We are on site' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: en.onSite }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Mission completed' }));
    const [title, body] = alertSpy.mock.calls[0] as [string, string];
    expect([title, body]).toEqual([en.confirmCompleteTitle, en.confirmCompleteBody]);
  });

  it('NFR-022 the action bar uses the card and border tokens in light and dark mode', async () => {
    await open(NEW);
    expect(screen.getByTestId('mission-actions')).toHaveStyle({
      backgroundColor: light.card,
      borderColor: light.border,
    });
    await act(async () => useThemeStore.getState().setPreference('dark'));
    expect(screen.getByTestId('mission-actions')).toHaveStyle({
      backgroundColor: dark.card,
      borderColor: dark.border,
    });
    expect(screen.getByText(tr.footnote)).toHaveStyle({ color: dark['text-secondary'] });
  });

  it('NFR-022 every transition string exists in ar and en and differs between them', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(tr) as (keyof typeof tr)[]) {
      expect(tr[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect(tr[key]).not.toBe(en[key]);
    }
  });
});
