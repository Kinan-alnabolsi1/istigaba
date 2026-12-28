// S7 P4: field action report (FR-033, D-04, NFR-013, NFR-022; designs 05, 06, 07), against a mocked API
// client in the contract shape: submitFieldAction (POST multipart/form-data, `action_taken` minLength 1,
// optional single `attachment`) → 201 FieldAction; 404, 409, 422, 429; listFieldActions → { data:
// FieldAction[] }. Actions are allowed while the mission is on_site or mission_completed (D-04); the
// server still decides (409).
// Photo attachment (owner Q11, until S7-G7): one image from the library only (expo-image-picker,
// mocked), `exif: false`, no camera; jpeg/png/webp up to 10 MB. Picking is not uploading: the photo is
// sent with the report and counts only on the server's 201.
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import type * as ReactModule from 'react';
import FieldActionRoute from '../app/missions/[assignmentId]/action';
import MissionDetailRoute from '../app/missions/[assignmentId]';
import { fieldActionsApi } from '../src/features/missions/api/actions.api';
import { api } from '../src/lib/api';
import appJson from '../app.json';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { LRI, PDI, apiError, countOf, isolated, renderApp, resetAll, signInAs } from './fixtures';

// Multipart bodies: React Native's FormData (as on the device), which keeps its entries in `_parts`.
(globalThis as { FormData: unknown }).FormData =
  require('react-native/Libraries/Network/FormData').default;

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
jest.mock('expo-linking', () => ({
  ...jest.requireActual<object>('expo-linking'),
  openURL: jest.fn(async () => true),
}));
const openURL = Linking.openURL as jest.Mock;
const launch = ImagePicker.launchImageLibraryAsync as jest.Mock;

type Detail = Schema<'FieldAssignment'>;
type Status = Schema<'MissionStatus'>;
type FieldAction = Schema<'FieldAction'>;
type Parts = { fieldName: string; string?: string; uri?: string; name?: string; type?: string }[];

const ar = resources.ar.mobile.missions;
const a = ar.action;
const en = resources.en.mobile.missions.action;
const errAr = resources.ar.errors;
const light = colorsFor('light', 'field');
const dark = colorsFor('dark', 'field');

const today = (h: number, m: number) => {
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toISOString();
};

const ID = 'a0000000-0000-4000-8000-00000000000a';
const OTHER_ID = 'b0000000-0000-4000-8000-00000000000b';
const BASE: Detail = {
  id: ID,
  report_id: '0b9f2c4a-1111-4000-8000-000000000001',
  mission_status: 'on_site',
  assigned_at: today(22, 45),
  en_route_at: today(22, 47),
  on_site_at: today(22, 56),
  completed_at: null,
  cancelled_at: null,
  report: {
    report_type: { id: 1, category: 'الطوارئ المدنية', name: 'حريق' },
    severity: 'critical',
    status: 'on_site',
    location_text: 'المزة، فيلات غربية، بناء 14',
    location: { latitude: 33.5024, longitude: 36.2493 },
  },
  description: 'حريق في مطبخ شقة سكنية.',
  reporter: { is_anonymous: false, display_name: 'سارة الأحمد' },
  attachments: [],
};
const at = (status: Status, extra: Partial<Detail> = {}): Detail => ({
  ...BASE,
  mission_status: status,
  report: { ...BASE.report, status: status === 'cancelled' ? 'assigned' : status },
  ...extra,
});
const ON_SITE = at('on_site');
const COMPLETED = at('mission_completed', { completed_at: today(23, 28) });

const ACTION_TEXT =
  'تمت السيطرة على الحريق في المطبخ خلال 18 دقيقة. أُخلي ثلاثة أطفال وامرأة من الشقة دون إصابات.';
const ACTION: FieldAction = {
  id: 'f0000000-0000-4000-8000-0000000000f1',
  assignment_id: ID,
  submitted_by: { id: '7d1c2b8e-3f4a-4c55-9a11-0e5c6a1b2c3d', full_name: 'خالد العلي' },
  action_taken: ACTION_TEXT,
  attachment_download_url: 'https://files.example.test/actions/f1.jpg?signature=abc',
  submitted_at: today(23, 31),
};

type Options = { path?: Record<string, string>; query?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
let post: jest.SpyInstance;
let mission: Detail;
let listActions: () => Promise<{ data: FieldAction[] }>;
let submitAction: () => Promise<FieldAction>;

function mockApi(initial: Detail, actions: FieldAction[] = []) {
  mission = initial;
  listActions = async () => ({ data: actions });
  submitAction = async () => ({ ...ACTION, id: 'f0000000-0000-4000-8000-0000000000f2' });
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/field/assignments/{assignmentId}') {
      expect(options?.path?.assignmentId).toBe(initial.id);
      return mission;
    }
    if (method === 'get' && path === '/field/assignments/{assignmentId}/actions') {
      expect(options).toEqual({ path: { assignmentId: initial.id } });
      return listActions();
    }
    if (method === 'get' && path === '/field/assignments') {
      return { data: [], meta: { page: 1, per_page: 20, total: 0 } };
    }
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
  post = jest
    .spyOn(api.http, 'post')
    .mockImplementation((async () => ({ data: await submitAction() })) as never);
}

const actionListCalls = () =>
  request.mock.calls.filter((c: Call) => c[1] === '/field/assignments/{assignmentId}/actions');
const detailCalls = () =>
  request.mock.calls.filter((c: Call) => c[1] === '/field/assignments/{assignmentId}');
const partsOf = (callIndex = 0): Parts =>
  (post.mock.calls[callIndex]?.[1] as { _parts: [string, unknown][] })._parts.map(
    ([fieldName, value]) =>
      typeof value === 'string'
        ? { fieldName, string: value }
        : { fieldName, ...(value as Record<string, string>) },
  );

async function openDetail(detail: Detail, actions: FieldAction[] = []) {
  mockApi(detail, actions);
  mockParams = { assignmentId: detail.id };
  await renderApp(<MissionDetailRoute />);
  await screen.findByText(detail.report.report_type.name);
}

async function openForm(detail: Detail = ON_SITE) {
  mockApi(detail);
  mockParams = { assignmentId: detail.id };
  await renderApp(<FieldActionRoute />);
  await screen.findByRole('header', { name: a.title });
  // The title is static; the form appears once the mission has loaded.
  await screen.findByLabelText(a.actionTaken);
}

const input = () => screen.getByLabelText(a.actionTaken);
const submit = () => screen.getByRole('button', { name: a.submit });

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  openURL.mockReset().mockResolvedValue(true);
  launch.mockReset().mockResolvedValue({ canceled: true, assets: null });
  await signInAs('Field Unit Representative', {
    field_unit: { id: 3, name: 'إطفاء المزة 3', unit_type: 'الدفاع المدني' },
  });
  mockApi(ON_SITE);
});

describe('FR-033 field action api (submitFieldAction, listFieldActions)', () => {
  it('FR-033 submit is one multipart POST on the contract path with action_taken only', async () => {
    const progress = jest.fn();
    const result = await fieldActionsApi.submit(ID, { action_taken: 'تم الإخلاء' }, progress);
    expect(post).toHaveBeenCalledTimes(1);
    const [path, , config] = post.mock.calls[0] as [string, unknown, Record<string, unknown>];
    expect(path).toBe(`/field/assignments/${ID}/actions`);
    expect(config.headers).toEqual({ 'Content-Type': 'multipart/form-data' });
    expect(partsOf()).toEqual([{ fieldName: 'action_taken', string: 'تم الإخلاء' }]);
    expect(result.assignment_id).toBe(ID);
    // Upload progress is reported from Axios' events (percent of the body sent).
    (config.onUploadProgress as (e: { loaded: number; total: number }) => void)({
      loaded: 50,
      total: 200,
    });
    expect(progress).toHaveBeenCalledWith(25);
  });

  it('FR-033 the optional single attachment is sent as the contract part "attachment"', async () => {
    await fieldActionsApi.submit(ID, {
      action_taken: 'تم الإخلاء',
      attachment: { uri: 'file:///kitchen.jpg', name: 'kitchen.jpg', mimeType: 'image/jpeg' },
    });
    expect(partsOf()).toEqual([
      { fieldName: 'action_taken', string: 'تم الإخلاء' },
      {
        fieldName: 'attachment',
        uri: 'file:///kitchen.jpg',
        name: 'kitchen.jpg',
        type: 'image/jpeg',
      },
    ]);
  });

  it('FR-033 the assignment id is encoded into the path', async () => {
    await fieldActionsApi.submit('a/b c', { action_taken: 'x' });
    expect(post.mock.calls[0]?.[0]).toBe('/field/assignments/a%2Fb%20c/actions');
  });

  it('FR-033 list is a GET on the contract path and returns the data array', async () => {
    mockApi(ON_SITE, [ACTION]);
    await expect(fieldActionsApi.list(ID)).resolves.toEqual([ACTION]);
    expect(actionListCalls()).toHaveLength(1);
  });

  it('FR-033 the api has exactly the two field action operations', () => {
    expect(Object.keys(fieldActionsApi).sort()).toEqual(['list', 'submit']);
  });
});

describe('FR-033 D-04 entry from the mission detail (designs 05, 07)', () => {
  it('FR-033 an on-site mission shows "Add field action report" under "Mission completed"', async () => {
    await openDetail(ON_SITE);
    const bar = within(screen.getByTestId('mission-actions'));
    expect(bar.getByRole('button', { name: ar.transition.complete })).toBeTruthy();
    const add = bar.getByRole('button', { name: a.add });
    expect(a.add).toBe('إرفاق تقرير الإجراء الميداني');
    await fireEvent.press(add);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/missions/[assignmentId]/action',
      params: { assignmentId: ID },
    });
  });

  it.each([at('assigned'), at('en_route'), at('cancelled', { cancelled_at: today(22, 50) })])(
    'FR-033 D-04 %# no add button and no action list before on site or when cancelled',
    async (detail) => {
      await openDetail(detail);
      expect(screen.queryByRole('button', { name: a.add })).toBeNull();
      expect(screen.queryByRole('button', { name: a.addAnother })).toBeNull();
      expect(actionListCalls()).toHaveLength(0);
    },
  );

  it('FR-033 an on-site mission with no reports yet shows no empty block (design 05)', async () => {
    await openDetail(ON_SITE, []);
    await waitFor(() => expect(actionListCalls()).toHaveLength(1));
    expect(screen.queryByText(a.empty)).toBeNull();
    expect(screen.queryByTestId('field-action-card')).toBeNull();
  });
});

describe('FR-033 field action list on the mission (design 07)', () => {
  it('FR-033 a completed mission shows the report card, the done callout and its two buttons', async () => {
    await openDetail(COMPLETED, [ACTION]);
    const card = within(await screen.findByTestId('field-action-card'));
    expect(card.getByText(a.title)).toBeTruthy();
    expect(card.getByText(ACTION_TEXT)).toBeTruthy();
    expect(card.getByText('خالد العلي')).toBeTruthy();
    expect(card.getByText(resources.ar.mobile.notifications.today.replace('{{time}}', '23:31')));
    expect(card.getByRole('button', { name: a.oneAttachment })).toBeTruthy();
    expect(screen.getByText(a.doneNotice)).toBeTruthy();
    expect(a.doneNotice).toBe('انتهى دور الوحدة. البلاغ بانتظار الإغلاق من غرفة العمليات.');
    const bar = within(screen.getByTestId('mission-actions'));
    const buttons = bar.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(buttons).toEqual([a.addAnother, ar.detail.backToMissions]);
    // No transition and no footnote on a completed mission (P3 unchanged).
    expect(screen.queryByText(ar.transition.footnote)).toBeNull();
  });

  it('FR-031 TB-S7-3 a completed mission whose report is closed offers no "Add another action report"', async () => {
    await openDetail(
      at('mission_completed', {
        completed_at: today(23, 28),
        report: { ...BASE.report, status: 'closed' },
      }),
      [ACTION],
    );
    await screen.findByTestId('field-action-card');
    const bar = within(screen.getByTestId('mission-actions'));
    const buttons = bar.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(buttons).toEqual([ar.detail.backToMissions]);
    expect(screen.queryByRole('button', { name: a.addAnother })).toBeNull();
    // The submitted reports stay readable.
    expect(screen.getByText(ACTION_TEXT)).toBeTruthy();
  });

  it('FR-033 "Add another action report" opens the form and "Back to missions" returns to the list', async () => {
    await openDetail(COMPLETED, [ACTION]);
    await fireEvent.press(screen.getByRole('button', { name: a.addAnother }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/missions/[assignmentId]/action',
      params: { assignmentId: ID },
    });
    await fireEvent.press(screen.getByRole('button', { name: ar.detail.backToMissions }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('FR-033 the attachment opens its signed download URL in the system; a failure is shown', async () => {
    await openDetail(COMPLETED, [ACTION]);
    const link = await screen.findByRole('button', { name: a.oneAttachment });
    await fireEvent.press(link);
    expect(openURL).toHaveBeenCalledWith(ACTION.attachment_download_url);
    openURL.mockRejectedValueOnce(new Error('no app'));
    await fireEvent.press(link);
    expect(await screen.findByText(ar.detail.attachmentFailed)).toBeTruthy();
  });

  it('FR-033 a report without an attachment shows no attachment link', async () => {
    await openDetail(COMPLETED, [{ ...ACTION, attachment_download_url: null }]);
    await screen.findByTestId('field-action-card');
    expect(screen.queryByRole('button', { name: a.oneAttachment })).toBeNull();
  });

  it('FR-033 several reports are listed in the server order', async () => {
    const second = { ...ACTION, id: 'f2', action_taken: 'تقرير ثانٍ', submitted_at: today(23, 40) };
    await openDetail(COMPLETED, [ACTION, second]);
    await waitFor(() => expect(screen.getAllByTestId('field-action-card')).toHaveLength(2));
    const texts = screen.getAllByTestId('field-action-text').map((n) => n.props.children);
    expect(texts).toEqual([ACTION_TEXT, 'تقرير ثانٍ']);
  });

  it('FR-033 a completed mission with no report yet shows the empty line (no design)', async () => {
    await openDetail(COMPLETED, []);
    expect(await screen.findByText(a.empty)).toBeTruthy();
  });

  it('FR-033 the list never shows a report of another assignment', async () => {
    await openDetail(COMPLETED, [{ ...ACTION, assignment_id: OTHER_ID }, ACTION]);
    await waitFor(() => expect(screen.getAllByTestId('field-action-card')).toHaveLength(1));
  });

  it('FR-033 a load error shows a message and retry loads the list again', async () => {
    mockApi(COMPLETED);
    listActions = () => Promise.reject(apiError(500, 'internal_error'));
    mockParams = { assignmentId: ID };
    await renderApp(<MissionDetailRoute />);
    expect(await screen.findByText(a.loadError, {}, { timeout: 5000 })).toBeTruthy();
    const calls = actionListCalls().length;
    listActions = async () => ({ data: [ACTION] });
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText(ACTION_TEXT)).toBeTruthy();
    expect(actionListCalls().length).toBeGreaterThan(calls);
  });

  it('FR-033 NFR-013 identity-like extras in a FieldAction are never drawn', async () => {
    const leaky = {
      ...ACTION,
      reporter_name: 'LEAK-NAME',
      reporter_phone: '+963911111111',
      reporter_email: 'leak@example.com',
    } as FieldAction;
    await openDetail(COMPLETED, [leaky]);
    await screen.findByTestId('field-action-card');
    for (const value of ['LEAK-NAME', '+963911111111', 'leak@example.com']) {
      expect(screen.queryByText(value, { exact: false })).toBeNull();
    }
  });
});

describe('FR-033 field action form (design 06)', () => {
  it('FR-033 NFR-022 shows the mission card, the required text area with its note and the submit button', async () => {
    await openForm();
    expect(a.title).toBe('تقرير الإجراء الميداني');
    const card = within(screen.getByTestId('field-action-mission'));
    expect(card.getByText(`حريق · ${isolated('#0B9F2C4A')}`)).toBeTruthy();
    expect(card.getByText(BASE.report.location_text as string)).toBeTruthy();
    expect(card.getByText(ar.status.on_site)).toBeTruthy();
    expect(screen.getByText(a.actionTaken)).toBeTruthy();
    expect(a.actionTaken).toBe('الإجراء المتخذ (إلزامي)');
    expect(screen.getByText(a.actionTakenHelp)).toBeTruthy();
    expect(input().props.multiline).toBe(true);
    expect(submit()).toBeTruthy();
    expect(a.submit).toBe('إرسال التقرير');
  });

  it('FR-033 NFR-022 the form reads in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    mockApi(ON_SITE);
    mockParams = { assignmentId: ID };
    await renderApp(<FieldActionRoute />);
    expect(await screen.findByRole('header', { name: en.title })).toBeTruthy();
    expect(en.title).toBe('Field action report');
    expect(await screen.findByText(en.actionTaken)).toBeTruthy();
    expect(en.actionTaken).toBe('Action taken (required)');
    expect(screen.getByText(en.actionTakenHelp)).toBeTruthy();
    expect(screen.getByRole('button', { name: en.submit })).toBeTruthy();
    // The reference keeps the same LTR isolate in English (no LTR regression).
    const card = within(screen.getByTestId('field-action-mission'));
    expect(card.getByText(`حريق · ${isolated('#0B9F2C4A')}`)).toBeTruthy();
  });

  it('FR-033 NFR-022 the form card isolates "#0B9F2C4A" once and submits on the plain assignment id (P8a bidi)', async () => {
    await openForm();
    const reference = within(screen.getByTestId('field-action-mission')).getByText(/0B9F2C4A/);
    const text = String(reference.props.children);
    expect(text.endsWith(`${LRI}#0B9F2C4A${PDI}`)).toBe(true);
    expect(countOf(text, LRI)).toBe(1);
    expect(countOf(text, PDI)).toBe(1);
    await fireEvent.changeText(input(), 'Fire put out');
    await fireEvent.press(submit());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(post.mock.calls)).not.toMatch(/[\u2066\u2069]/);
    expect(JSON.stringify(post.mock.calls)).toContain(ID);
  });

  it.each(['', '   \n  '])(
    'FR-033 an empty or blank action (%j) is refused with a message and nothing is sent',
    async (value) => {
      await openForm();
      await fireEvent.changeText(input(), value);
      await fireEvent.press(submit());
      expect(await screen.findByText(a.actionTakenRequired)).toBeTruthy();
      expect(post).not.toHaveBeenCalled();
    },
  );

  it('FR-033 a valid action is sent once, trimmed; on 201 the list is refreshed and the form closes', async () => {
    await openForm();
    await fireEvent.changeText(input(), `  ${ACTION_TEXT}  `);
    const before = actionListCalls().length;
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledTimes(1);
    expect(partsOf()).toEqual([{ fieldName: 'action_taken', string: ACTION_TEXT }]);
    expect(post.mock.calls[0]?.[0]).toBe(`/field/assignments/${ID}/actions`);
    // The actions query of this mission is invalidated (refetched when the detail shows it again).
    expect(actionListCalls().length).toBeGreaterThanOrEqual(before);
  });

  it('FR-033 the submit button is busy while sending and a second press sends nothing', async () => {
    let release: (value: FieldAction) => void = () => undefined;
    await openForm();
    submitAction = () =>
      new Promise<FieldAction>((resolve) => {
        release = resolve;
      });
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    await waitFor(() => expect(submit().props.accessibilityState).toMatchObject({ busy: true }));
    await fireEvent.press(submit());
    expect(post).toHaveBeenCalledTimes(1);
    await act(async () => release(ACTION));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['assignment_not_active', errAr.assignment_not_active],
    ['invalid_state_transition', errAr.invalid_state_transition],
  ])(
    'FR-033 D-04 a 409 %s shows the localized cause, refetches the mission and keeps the text',
    async (code, message) => {
      await openForm();
      submitAction = () => Promise.reject(apiError(409, code));
      const before = detailCalls().length;
      await fireEvent.changeText(input(), ACTION_TEXT);
      await fireEvent.press(submit());
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.getByText(a.failed)).toBeTruthy();
      await waitFor(() => expect(detailCalls().length).toBeGreaterThan(before));
      expect(mockRouter.back).not.toHaveBeenCalled();
      expect(input().props.value).toBe(ACTION_TEXT);
    },
  );

  it('FR-033 a 422 on action_taken is shown under the text area', async () => {
    await openForm();
    submitAction = () =>
      Promise.reject(
        apiError(422, 'validation_failed', {
          errors: { action_taken: ['حقل الإجراء المتخذ مطلوب.'] },
        }),
      );
    await fireEvent.changeText(input(), 'x');
    await fireEvent.press(submit());
    expect(await screen.findByText('حقل الإجراء المتخذ مطلوب.')).toBeTruthy();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('FR-033 a 429 shows the rate-limit message with the Retry-After wait', async () => {
    await openForm();
    submitAction = () =>
      Promise.reject(
        Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 30 }) as Error,
      );
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    const expected = resources.ar.mobile.errors.rateLimitedRetry.replace('{{seconds}}', '30');
    expect(await screen.findByText(expected)).toBeTruthy();
  });

  it('FR-033 a network failure is reported, never resent by itself, and the user can send again', async () => {
    await openForm();
    submitAction = () => Promise.reject(apiError(0, 'network_error'));
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    expect(await screen.findByText(errAr.network_error)).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(post).toHaveBeenCalledTimes(1);
    expect(input().props.value).toBe(ACTION_TEXT);
    submitAction = async () => ACTION;
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledTimes(2);
  });

  it.each([
    [at('assigned'), a.notAllowed],
    [at('en_route'), a.notAllowed],
    [at('cancelled', { cancelled_at: today(22, 50) }), ar.detail.cancelledNotice],
  ])(
    'FR-033 D-04 %# the form is not offered outside on_site / mission_completed',
    async (detail, notice) => {
      mockApi(detail);
      mockParams = { assignmentId: detail.id };
      await renderApp(<FieldActionRoute />);
      expect(await screen.findByText(notice)).toBeTruthy();
      expect(screen.queryByLabelText(a.actionTaken)).toBeNull();
      expect(screen.queryByRole('button', { name: a.submit })).toBeNull();
    },
  );

  it('FR-033 the form is offered for a completed mission (D-04)', async () => {
    await openForm(COMPLETED);
    expect(input()).toBeTruthy();
  });

  it("FR-033 a mission that is not the unit's (404) shows not found and a way back", async () => {
    mockApi(ON_SITE);
    request.mockImplementation(async (...[method, path]: Call) => {
      if (method === 'get' && path === '/field/assignments/{assignmentId}') {
        throw apiError(404, 'not_found');
      }
      return { data: [], meta: { page: 1, per_page: 20, total: 0 } };
    });
    mockParams = { assignmentId: ID };
    await renderApp(<FieldActionRoute />);
    expect(await screen.findByText(errAr.not_found)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.detail.backToMissions }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('FR-033 NFR-013 the report text is never written to AsyncStorage', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    await openForm();
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    for (const call of setItem.mock.calls) expect(String(call[1])).not.toContain('السيطرة');
  });

  it('FR-033 NFR-022 the submit button and text area use the theme tokens in light and dark', async () => {
    await openForm();
    expect(screen.getByTestId('field-action-input')).toHaveStyle({ color: light.foreground });
    await act(async () => useThemeStore.getState().setPreference('dark'));
    await waitFor(() =>
      expect(screen.getByTestId('field-action-input')).toHaveStyle({ color: dark.foreground }),
    );
  });
});

// Platforms may leave fields out, so a test can set any of them to undefined.
type Asset = {
  [K in keyof ImagePicker.ImagePickerAsset]?: ImagePicker.ImagePickerAsset[K] | undefined;
};
const MB = 1024 * 1024;
const PHOTO: Asset = {
  uri: 'file:///cache/ImagePicker/kitchen-after-2331.jpg',
  fileName: 'kitchen-after-2331.jpg',
  mimeType: 'image/jpeg',
  fileSize: Math.round(1.8 * MB),
  width: 1200,
  height: 900,
};
const picked = (asset: Asset) => ({ canceled: false, assets: [{ ...PHOTO, ...asset }] });
const addPhoto = () => screen.getByRole('button', { name: a.addPhoto });
const removePhoto = () => screen.getByRole('button', { name: a.removeAttachment });

async function pick(asset: Asset = {}) {
  launch.mockResolvedValueOnce(picked(asset));
  await fireEvent.press(addPhoto());
}

describe('FR-033 photo attachment (design 06, owner Q11)', () => {
  it('FR-033 D-23 the picker plugin asks for photos only: no camera, no microphone', () => {
    type PluginEntry = string | [string, Record<string, unknown>];
    const entry = (appJson.expo.plugins as PluginEntry[]).find(
      (p) => Array.isArray(p) && p[0] === 'expo-image-picker',
    ) as [string, Record<string, unknown>] | undefined;
    expect(entry).toBeDefined();
    expect(entry?.[1].cameraPermission).toBe(false);
    expect(entry?.[1].microphonePermission).toBe(false);
    expect(typeof entry?.[1].photosPermission).toBe('string');
  });

  it('FR-033 NFR-022 the optional attachment section reads as in design 06', async () => {
    await openForm();
    expect(screen.getByText(a.attachment)).toBeTruthy();
    expect(a.attachment).toBe('مرفق واحد (اختياري)');
    expect(addPhoto()).toBeTruthy();
    expect(launch).not.toHaveBeenCalled();
  });

  it('FR-033 D-23 "Add a photo" opens the library for one image, without EXIF and without editing', async () => {
    await openForm();
    await pick();
    expect(launch).toHaveBeenCalledTimes(1);
    expect(launch.mock.calls[0]?.[0]).toMatchObject({
      mediaTypes: ['images'],
      exif: false,
      allowsMultipleSelection: false,
      allowsEditing: false,
    });
  });

  it('FR-033 a picked photo shows its name, size and a remove button; only one can be attached', async () => {
    await openForm();
    await pick();
    const row = within(await screen.findByTestId('field-action-attachment'));
    expect(row.getByText('kitchen-after-2331.jpg')).toBeTruthy();
    expect(row.getByText(a.sizeMb.replace('{{size}}', '1.8'))).toBeTruthy();
    expect(removePhoto()).toBeTruthy();
    expect(screen.queryByRole('button', { name: a.addPhoto })).toBeNull();
    // Picking is not sending: nothing went to the server yet.
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    [30 * 1024, 'sizeKb', '30'],
    [400, 'sizeKb', '1'],
    [Math.round(0.6 * MB), 'sizeKb', '614'],
    [MB, 'sizeMb', '1.0'],
  ] as const)(
    'FR-033 C3 a photo of %i bytes shows its size as %s %s (KB below 1 MB, never "0.0 MB")',
    async (fileSize, key, size) => {
      await openForm();
      await pick({ fileSize });
      const row = within(await screen.findByTestId('field-action-attachment'));
      expect(row.getByText(a[key].replace('{{size}}', size))).toBeTruthy();
      expect(row.queryByText(a.sizeMb.replace('{{size}}', '0.0'))).toBeNull();
    },
  );

  it('FR-033 the photo is sent with the report as the contract part "attachment"', async () => {
    await openForm();
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick();
    await screen.findByTestId('field-action-attachment');
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(partsOf()).toEqual([
      { fieldName: 'action_taken', string: ACTION_TEXT },
      {
        fieldName: 'attachment',
        uri: PHOTO.uri,
        name: 'kitchen-after-2331.jpg',
        type: 'image/jpeg',
      },
    ]);
  });

  it('FR-033 removing the photo sends the report text only', async () => {
    await openForm();
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick();
    await fireEvent.press(removePhoto());
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
    expect(addPhoto()).toBeTruthy();
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(partsOf()).toEqual([{ fieldName: 'action_taken', string: ACTION_TEXT }]);
  });

  it('FR-033 cancelling the picker attaches nothing and shows no error', async () => {
    await openForm();
    launch.mockResolvedValueOnce({ canceled: true, assets: null });
    await fireEvent.press(addPhoto());
    await waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
    expect(screen.queryByText(a.pickFailed)).toBeNull();
  });

  it('FR-033 a picker that cannot open (photo access refused) shows a message; the text can still be sent', async () => {
    await openForm();
    launch.mockRejectedValueOnce(new Error('E_NO_PERMISSIONS'));
    await fireEvent.press(addPhoto());
    expect(await screen.findByText(a.pickFailed)).toBeTruthy();
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(partsOf()).toEqual([{ fieldName: 'action_taken', string: ACTION_TEXT }]);
  });

  it.each([
    ['android', 28, true],
    ['android', 29, true],
    ['android', 30, false],
    ['android', 37, false],
    ['ios', '15.1', false],
  ] as const)(
    'FR-033 H4 %s %s: files app instead of the photo picker = %s',
    async (os, version, legacy) => {
      await openForm();
      jest.replaceProperty(Platform, 'OS', os);
      jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version as never);
      await pick();
      expect(launch.mock.calls[0]?.[0]?.legacy ?? false).toBe(legacy);
      expect(await screen.findByTestId('field-action-attachment')).toBeTruthy();
    },
  );

  it.each([
    ['no list', { canceled: false, assets: null }],
    ['a file without a location', picked({ uri: undefined })],
    ['nothing at all', undefined],
  ])('FR-033 H5 an answer with %s says so and attaches nothing', async (_name, answer) => {
    await openForm();
    launch.mockResolvedValueOnce(answer);
    await fireEvent.press(addPhoto());
    expect(await screen.findByText(a.pickFailed)).toBeTruthy();
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it('FR-033 an empty picker answer (no asset) attaches nothing', async () => {
    await openForm();
    launch.mockResolvedValueOnce({ canceled: false, assets: [] });
    await fireEvent.press(addPhoto());
    await waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
  });

  it.each([
    ['image/heic', 'IMG_1.heic'],
    ['image/gif', 'anim.gif'],
  ])('FR-033 a %s photo is refused with the allowed types', async (mimeType, fileName) => {
    await openForm();
    await pick({ mimeType, fileName });
    expect(await screen.findByText(a.imageType)).toBeTruthy();
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
  });

  it('FR-033 a photo over 10 MB is refused with the limit', async () => {
    await openForm();
    await pick({ fileSize: 10 * MB + 1 });
    expect(await screen.findByText(a.imageSize.replace('{{max}}', '10'))).toBeTruthy();
    expect(screen.queryByTestId('field-action-attachment')).toBeNull();
  });

  it('FR-033 a photo of exactly 10 MB is accepted', async () => {
    await openForm();
    await pick({ fileSize: 10 * MB });
    expect(await screen.findByTestId('field-action-attachment')).toBeTruthy();
  });

  it('FR-033 a missing MIME type is taken from the file name; a missing name from the URI', async () => {
    await openForm();
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick({ mimeType: undefined, fileName: null, uri: 'file:///cache/ImagePicker/abc.png' });
    const row = within(await screen.findByTestId('field-action-attachment'));
    expect(row.getByText('abc.png')).toBeTruthy();
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(partsOf()[1]).toMatchObject({
      fieldName: 'attachment',
      name: 'abc.png',
      type: 'image/png',
    });
  });

  it('FR-033 a photo with no reported size is attached without a size (the server still checks it)', async () => {
    await openForm();
    await pick({ fileSize: undefined });
    const row = within(await screen.findByTestId('field-action-attachment'));
    expect(row.getByText('kitchen-after-2331.jpg')).toBeTruthy();
    expect(row.queryByText(/MB|ميغابايت/)).toBeNull();
  });

  it('FR-033 the upload shows its progress; the photo cannot be removed or replaced while sending', async () => {
    let finish: (value: FieldAction) => void = () => undefined;
    await openForm();
    post.mockImplementation((async (
      _path: string,
      _form: unknown,
      config: { onUploadProgress: (e: { loaded: number; total: number }) => void },
    ) => {
      config.onUploadProgress({ loaded: 40, total: 100 });
      return { data: await new Promise<FieldAction>((resolve) => (finish = resolve)) };
    }) as never);
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick();
    await screen.findByTestId('field-action-attachment');
    await fireEvent.press(submit());
    expect(await screen.findByText(a.sending.replace('{{percent}}', '40'))).toBeTruthy();
    expect(removePhoto().props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => finish(ACTION));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  });

  it('FR-033 a failed upload is not a success: the photo stays attached and can be sent again', async () => {
    await openForm();
    submitAction = () => Promise.reject(apiError(0, 'network_error'));
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick();
    await screen.findByTestId('field-action-attachment');
    await fireEvent.press(submit());
    expect(await screen.findByText(errAr.network_error)).toBeTruthy();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(screen.getByTestId('field-action-attachment')).toBeTruthy();
    expect(screen.queryByText(a.sending, { exact: false })).toBeNull();
    submitAction = async () => ACTION;
    await fireEvent.press(submit());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledTimes(2);
    expect(partsOf(1)[1]).toMatchObject({ fieldName: 'attachment', uri: PHOTO.uri });
  });

  it('FR-033 a 422 on the attachment is shown under the photo', async () => {
    await openForm();
    submitAction = () =>
      Promise.reject(
        apiError(422, 'validation_failed', { errors: { attachment: ['نوع الملف غير مسموح.'] } }),
      );
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick();
    await screen.findByTestId('field-action-attachment');
    await fireEvent.press(submit());
    expect(await screen.findByText('نوع الملف غير مسموح.')).toBeTruthy();
    expect(screen.getByTestId('field-action-attachment')).toBeTruthy();
  });

  it('FR-033 C3 a 422 on a nested attachment key (attachment.0) is shown under the photo', async () => {
    await openForm();
    submitAction = () =>
      Promise.reject(
        apiError(422, 'validation_failed', {
          errors: { 'attachment.0': ['تعذر رفع المرفق.'] },
        }),
      );
    await fireEvent.changeText(input(), ACTION_TEXT);
    await pick();
    await screen.findByTestId('field-action-attachment');
    await fireEvent.press(submit());
    expect(await screen.findByText('تعذر رفع المرفق.')).toBeTruthy();
    expect(screen.queryByText(resources.ar.errors.validation_failed)).toBeNull();
  });

  it('FR-033 C3 a 422 on a field the form does not show gives the server message, not the generic one', async () => {
    await openForm();
    submitAction = () =>
      Promise.reject(
        apiError(422, 'validation_failed', { errors: { assignment: ['المهمة لم تعد متاحة.'] } }),
      );
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    expect(await screen.findByText('المهمة لم تعد متاحة.')).toBeTruthy();
    expect(screen.getByText(a.failed)).toBeTruthy();
    expect(screen.queryByText(resources.ar.errors.validation_failed)).toBeNull();
  });

  it('FR-033 C3 a 422 without field details keeps the localized validation message', async () => {
    await openForm();
    submitAction = () => Promise.reject(apiError(422, 'validation_failed'));
    await fireEvent.changeText(input(), ACTION_TEXT);
    await fireEvent.press(submit());
    expect(await screen.findByText(resources.ar.errors.validation_failed)).toBeTruthy();
  });

  it('FR-033 NFR-022 the attachment section reads in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    mockApi(ON_SITE);
    mockParams = { assignmentId: ID };
    await renderApp(<FieldActionRoute />);
    expect(await screen.findByText(en.attachment)).toBeTruthy();
    expect(en.attachment).toBe('One attachment (optional)');
    launch.mockResolvedValueOnce(picked({}));
    await fireEvent.press(screen.getByRole('button', { name: en.addPhoto }));
    expect(await screen.findByText(en.sizeMb.replace('{{size}}', '1.8'))).toBeTruthy();
    expect(screen.getByRole('button', { name: en.removeAttachment })).toBeTruthy();
  });
});
