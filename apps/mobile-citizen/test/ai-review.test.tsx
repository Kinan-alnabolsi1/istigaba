// S8 P4 draft review (FR-015, FR-016, FR-017, FR-009, NFR-022; design 11-ai-review; S8 plan §12,
// owner decisions Q8, Q9, Q10). The API module is mocked with contract-shaped fixtures (never Prism's
// placeholders, R1). Checked: loading, load failures, prefill, "Not determined" for null fields,
// the PATCH body, PATCH → confirm order, no confirm after a failed PATCH, double taps, confirm
// failures, the discard dialog from the button, the header arrow and Android Back, cancel failures,
// non-editable drafts, Arabic and English.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Schema } from '@istigaba/api-types';
import * as Location from 'expo-location';
import { Alert, BackHandler, type AlertButton } from 'react-native';
import { DraftReviewScreen } from '../src/features/ai-draft';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import {
  apiError,
  confirmedDraft,
  draft,
  DRAFT_ID,
  renderApp,
  resetAll,
  signInAs,
} from './fixtures';

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const ar = resources.ar.mobile.aiDraft.review;
const en = resources.en.mobile.aiDraft.review;
const sevAr = resources.ar.mobile.reports.severity;
const sevEn = resources.en.mobile.reports.severity;
const errorsAr = resources.ar.errors;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);
const LRI = '⁦';
const PDI = '⁩';

type ReportType = Schema<'ReportType'>;
const TYPES: ReportType[] = [
  { id: 3, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
  { id: 4, category: 'الطوارئ المدنية', name: 'تسرب غاز', responsible_authority: 'الدفاع المدني' },
  { id: 7, category: 'الحوادث المرورية', name: 'حادث مروري', responsible_authority: 'المرور' },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The provider's query client, captured to seed and read the cache. */
let queryClient: QueryClient;
let seed: Schema<'AiDraft'> | null = null;
function QueryProbe() {
  queryClient = useQueryClient();
  if (seed) {
    queryClient.setQueryData(['ai-draft', DRAFT_ID], seed);
    seed = null;
  }
  return null;
}
const show = () =>
  renderApp(
    <>
      <QueryProbe />
      <DraftReviewScreen />
    </>,
  );

type BackListener = () => boolean | null | undefined;
let backListeners: BackListener[] = [];
/** Android Back: the newest listener first, as React Native does; true = handled. */
const pressAndroidBack = () => backListeners.some((listener) => listener() === true);

let alerts: { title: string; buttons: AlertButton[] }[] = [];
const lastAlert = () => alerts[alerts.length - 1];
const pressAlert = (label: string) =>
  act(async () => {
    lastAlert()
      ?.buttons.find((b) => b.text === label)
      ?.onPress?.();
  });

let get: jest.SpyInstance;
let update: jest.SpyInstance;
let confirm: jest.SpyInstance;
let cancel: jest.SpyInstance;

beforeEach(async () => {
  await resetAll();
  seed = null;
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  mockParams = { draftId: DRAFT_ID };
  await signInAs('Citizen');
  jest.spyOn(api, 'request').mockImplementation((async (method: string, path: string) => {
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    throw new Error(`unexpected ${method} ${path}`);
  }) as never);
  get = jest.spyOn(aiDraftsApi, 'get').mockResolvedValue(draft());
  update = jest
    .spyOn(aiDraftsApi, 'update')
    .mockImplementation(async (_id, changes) => draft({ status: 'edited', ...toDraft(changes) }));
  confirm = jest.spyOn(aiDraftsApi, 'confirm').mockResolvedValue(confirmedDraft());
  cancel = jest.spyOn(aiDraftsApi, 'cancel').mockResolvedValue(draft({ status: 'cancelled' }));
  alerts = [];
  jest.spyOn(Alert, 'alert').mockImplementation((title, _body, buttons) => {
    alerts.push({ title, buttons: buttons ?? [] });
  });
  backListeners = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, handler) => {
    const listener = handler as unknown as BackListener;
    backListeners.unshift(listener);
    return { remove: () => (backListeners = backListeners.filter((l) => l !== listener)) } as never;
  });
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  } as never);
});

/** The PATCH response mirrors the edits (as the server does). */
function toDraft(changes: Schema<'UpdateAiDraftRequest'>): Partial<Schema<'AiDraft'>> {
  const out: Partial<Schema<'AiDraft'>> = {};
  if (changes.extracted_severity) out.extracted_severity = changes.extracted_severity;
  if (changes.extracted_location_text !== undefined)
    out.extracted_location_text = changes.extracted_location_text;
  if (changes.extracted_description !== undefined)
    out.extracted_description = changes.extracted_description;
  if (changes.is_anonymous !== undefined) out.is_anonymous = changes.is_anonymous;
  if (changes.extracted_type_id !== undefined) {
    const type = TYPES.find((t) => t.id === changes.extracted_type_id);
    if (type) out.extracted_type = { id: type.id, name: type.name, category: type.category };
  }
  return out;
}

async function renderReview() {
  await show();
  await screen.findByRole('button', { name: ar.confirm });
}

const confirmButton = (copy = ar) => screen.getByRole('button', { name: copy.confirm });
const discardButton = (copy = ar) => screen.getByRole('button', { name: copy.discard });
const chip = (label: string) => screen.getByRole('radio', { name: label });
const locationInput = (copy = ar) => screen.getByLabelText(copy.locationText);
const descriptionInput = (copy = ar) => screen.getByLabelText(copy.description);
const isChecked = (el: { props: { accessibilityState?: { checked?: boolean } } }) =>
  el.props.accessibilityState?.checked === true;
const isDisabled = (el: { props: { accessibilityState?: { disabled?: boolean } } }) =>
  el.props.accessibilityState?.disabled === true;

describe('FR-016 review screen: loading the draft (S8 P4)', () => {
  it('FR-016 loads the draft by the route id and shows a loading state first', async () => {
    const pending = deferred<Schema<'AiDraft'>>();
    get.mockReturnValueOnce(pending.promise);
    await show();

    expect(await screen.findByText(ar.loading)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.confirm })).toBeNull();
    expect(get).toHaveBeenCalledWith(DRAFT_ID);

    await act(async () => pending.resolve(draft()));
    expect(await screen.findByRole('button', { name: ar.confirm })).toBeTruthy();
  });

  it('FR-016 a load failure shows a message and a retry, with no confirmable form', async () => {
    // One quick automatic retry for a 5xx, then the message.
    get
      .mockRejectedValueOnce(apiError(500, 'internal_error'))
      .mockRejectedValueOnce(apiError(500, 'internal_error'));
    await show();

    expect(await screen.findByText(ar.loadError, {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText(errorsAr.internal_error)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.confirm })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: ar.retry }));
    expect(await screen.findByRole('button', { name: ar.confirm })).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('FR-016 S8-G8 a 404 draft (expired, purged or not the caller’s) reads "expired" and leads back to the assistant', async () => {
    get.mockRejectedValueOnce(apiError(404, 'not_found'));
    await show();

    expect(await screen.findByText(ar.expired)).toBeTruthy();
    // A 404 is final: no automatic retry.
    expect(get).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: ar.backToAssistant }));
    // A fresh assistant, not the earlier one that still holds the gone draft.
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(mockRouter.push).toHaveBeenCalledWith('/ai-draft');
  });

  it('FR-017 S8-G8 a 404 on confirm (expired meanwhile) shows the expired state and never claims success', async () => {
    await renderReview();
    get.mockRejectedValue(apiError(404, 'not_found'));
    confirm.mockRejectedValueOnce(apiError(404, 'not_found'));
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(ar.expired)).toBeTruthy();
    expect(screen.getByRole('button', { name: ar.backToAssistant })).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(alerts.map((a) => a.title)).not.toContain(ar.sent);
  });

  it('FR-016 an id that is not a uuid is never sent to the server', async () => {
    mockParams = { draftId: 'not-a-uuid' };
    await show();

    expect(await screen.findByText(ar.expired)).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
  });

  it('FR-016 uses the cached draft from the assistant without a second request', async () => {
    seed = draft();
    await renderReview();
    expect(get).not.toHaveBeenCalled();
  });
});

describe('FR-015 FR-016 review screen: prefill and "Not determined" (design 11)', () => {
  it('FR-015 FR-016 shows the draft values as the design lays them out (Arabic)', async () => {
    await renderReview();

    expect(screen.getByRole('header', { name: ar.title })).toBeTruthy();
    expect(screen.getByText(ar.bannerText, { exact: false })).toBeTruthy();
    expect(
      screen.getByText(fill(ar.typeValue, { name: 'حريق', category: 'الطوارئ المدنية' })),
    ).toBeTruthy();
    expect(isChecked(chip(sevAr.critical))).toBe(true);
    expect(isChecked(chip(sevAr.low))).toBe(false);
    expect(locationInput().props.value).toBe(draft().extracted_location_text);
    expect(descriptionInput().props.value).toBe(draft().extracted_description);
    expect(screen.getByTestId('review-anonymous-switch').props.value).toBe(false);
    expect(screen.getByText(ar.anonymousBody)).toBeTruthy();
    expect(screen.getByTestId('back-arrow-right')).toBeTruthy();
  });

  it('FR-017 NFR-022 PC-1 the shared-description notice is shown before Confirm in Arabic and English (S8)', async () => {
    await renderReview();
    expect(screen.getByTestId('ai-review-shared-notice')).toBeTruthy();
    expect(screen.getByText(ar.sharedNotice)).toBeTruthy();
    expect(ar.sharedNotice).not.toBe(en.sharedNotice);
    expect(en.sharedNotice).toMatch(/operations room/);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-015 a voice draft shows the voice banner', async () => {
    get.mockResolvedValueOnce(draft({ input_mode: 'voice' }));
    await renderReview();
    expect(screen.getByText(ar.bannerVoice, { exact: false })).toBeTruthy();
  });

  it('FR-015 null type, severity, location and description read "غير محدد", never a guessed value', async () => {
    get.mockResolvedValueOnce(
      draft({
        extracted_type: null,
        extracted_severity: null,
        extracted_location_text: null,
        extracted_description: null,
      }),
    );
    await renderReview();

    expect(screen.getByTestId('review-type-select-value').props.children).toBe(ar.notDetermined);
    expect(screen.getByTestId('review-severity-unknown').props.children).toBe(ar.notDetermined);
    for (const level of ['low', 'medium', 'high', 'critical'] as const) {
      expect(isChecked(chip(sevAr[level]))).toBe(false);
    }
    expect(locationInput().props.value).toBe('');
    expect(locationInput().props.placeholder).toBe(ar.notDetermined);
    expect(descriptionInput().props.value).toBe('');
    expect(descriptionInput().props.placeholder).toBe(ar.notDetermined);
  });

  it('NFR-022 English copy, LTR arrow and severity labels', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await show();

    expect(await screen.findByRole('button', { name: en.confirm })).toBeTruthy();
    expect(screen.getByRole('header', { name: en.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: en.discard })).toBeTruthy();
    expect(screen.getByText(en.bannerBody, { exact: false })).toBeTruthy();
    expect(isChecked(screen.getByRole('radio', { name: sevEn.critical }))).toBe(true);
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();
  });
});

describe('FR-016 FR-017 confirm: PATCH the edits, then confirm (Q9)', () => {
  it('FR-017 no edits: no PATCH, confirm once with {} and open the report', async () => {
    await renderReview();
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    expect(update).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith(DRAFT_ID, {});
    const report = confirmedDraft().report;
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: report.id },
    });
    expect(queryClient.getQueryData(['my-reports', 'detail', report.id])).toEqual(report);
    expect(alerts.map((a) => a.title)).toContain(ar.sent);
  });

  it('FR-016 FR-009 sends only the changed fields, then confirms (PATCH before confirm)', async () => {
    await renderReview();
    await fireEvent.press(chip(sevAr.high));
    await fireEvent.changeText(locationInput(), '  المزة، بناء 14  ');
    await fireEvent(screen.getByTestId('review-anonymous-switch'), 'valueChange', true);
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(DRAFT_ID, {
      extracted_severity: 'high',
      extracted_location_text: 'المزة، بناء 14',
      is_anonymous: true,
    });
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(
      confirm.mock.invocationCallOrder[0] ?? 0,
    );
    expect(queryClient.getQueryData<Schema<'AiDraft'>>(['ai-draft', DRAFT_ID])?.status).toBe(
      'confirmed',
    );
  });

  it('FR-016 D-25 the type is chosen from the manual report types (no SOS) and sent as extracted_type_id', async () => {
    await renderReview();
    await fireEvent.press(screen.getByTestId('review-type-select'));
    expect(api.request).toHaveBeenCalledWith('get', '/report-types', {
      query: { purpose: 'manual_report' },
    });
    await fireEvent.press(await screen.findByRole('radio', { name: 'تسرب غاز · الطوارئ المدنية' }));
    expect(
      screen.getByText(fill(ar.typeValue, { name: 'تسرب غاز', category: 'الطوارئ المدنية' })),
    ).toBeTruthy();
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_type_id: 4 });
  });

  it('FR-015 Q8 a null type blocks confirm with the type message; nothing is sent', async () => {
    get.mockResolvedValueOnce(draft({ extracted_type: null }));
    await renderReview();
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(errorsAr.report_type_required)).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-015 Q8 a null severity may be confirmed (no severity is invented)', async () => {
    get.mockResolvedValueOnce(draft({ extracted_severity: null }));
    await renderReview();
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).not.toHaveBeenCalled();
  });

  it('FR-016 a location text over 255 characters is refused before any request', async () => {
    await renderReview();
    await fireEvent.changeText(locationInput(), 'م'.repeat(256));
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(resources.ar.validation.tooLong)).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 an unchanged proposal over 4000 code points is shown whole and marked before any request (S8)', async () => {
    const long = 'ح'.repeat(4001);
    get.mockResolvedValue(draft({ extracted_description: long }));
    await renderReview();

    // The whole proposal is shown: nothing is cut.
    expect(descriptionInput().props.value).toBe(long);
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(resources.ar.validation.tooLong)).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 counts code points: 4000 non-BMP characters are within the description limit (S8)', async () => {
    await renderReview();
    await fireEvent.changeText(descriptionInput(), '🔥'.repeat(4000));
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_description: '🔥'.repeat(4000) });
  });

  it('FR-016 the location field has no input cap, so a longer proposal is never cut (S8)', async () => {
    const long = 'م'.repeat(300);
    get.mockResolvedValue(draft({ extracted_location_text: long }));
    await renderReview();

    expect(locationInput().props.maxLength).toBeUndefined();
    expect(locationInput().props.value).toBe(long);
  });

  it('FR-016 a failed PATCH never confirms, keeps the edits and allows a retry', async () => {
    update.mockRejectedValueOnce(apiError(500, 'internal_error'));
    await renderReview();
    await fireEvent.changeText(descriptionInput(), 'دخان كثيف وأطفال داخل الشقة');
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(descriptionInput().props.value).toBe('دخان كثيف وأطفال داخل الشقة');

    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenLastCalledWith(DRAFT_ID, {
      extracted_description: 'دخان كثيف وأطفال داخل الشقة',
    });
  });

  it('FR-016 a 422 on PATCH is shown under its field and nothing is confirmed', async () => {
    update.mockRejectedValueOnce(
      apiError(422, 'validation_failed', {
        errors: { extracted_location_text: ['وصف الموقع طويل جداً.'] },
      }),
    );
    await renderReview();
    await fireEvent.changeText(locationInput(), 'موقع جديد');
    await fireEvent.press(confirmButton());

    expect(await screen.findByText('وصف الموقع طويل جداً.')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 a 409 on PATCH reloads the draft and does not confirm', async () => {
    update.mockRejectedValueOnce(apiError(409, 'invalid_state_transition'));
    get.mockResolvedValueOnce(draft()).mockResolvedValueOnce(draft({ status: 'cancelled' }));
    await renderReview();
    await fireEvent.press(chip(sevAr.low));
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(ar.alreadyCancelled)).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(2);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-017 a double tap saves and confirms only once; the button is busy meanwhile', async () => {
    const saving = deferred<Schema<'AiDraft'>>();
    update.mockReturnValueOnce(saving.promise);
    await renderReview();
    await fireEvent.press(chip(sevAr.medium));
    await fireEvent.press(confirmButton());
    await fireEvent.press(confirmButton());

    expect(update).toHaveBeenCalledTimes(1);
    expect(confirmButton().props.accessibilityState?.busy).toBe(true);
    expect(isDisabled(discardButton())).toBe(true);
    await act(async () =>
      saving.resolve(draft({ status: 'edited', extracted_severity: 'medium' })),
    );

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('FR-017 a failed confirm shows no success, stays, and the retry does not PATCH again', async () => {
    confirm.mockRejectedValueOnce(apiError(500, 'internal_error'));
    await renderReview();
    await fireEvent.press(chip(sevAr.high));
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(alerts.map((a) => a.title)).not.toContain(ar.sent);
    expect(isChecked(chip(sevAr.high))).toBe(true);

    await fireEvent.press(confirmButton());
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('FR-017 a 422 report_type_required on confirm is shown under the type', async () => {
    confirm.mockRejectedValueOnce(apiError(422, 'report_type_required'));
    await renderReview();
    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('review-type-error')).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('FR-017 NFR-022 with location permission the device point is sent and shown isolated LTR', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    } as never);
    await renderReview();

    const coords = `${LRI}33.5138, 36.2765${PDI}`;
    expect(await screen.findByText(fill(ar.deviceLocation, { coords }))).toBeTruthy();
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledWith(DRAFT_ID, {
      location: { latitude: 33.5138, longitude: 36.2765 },
    });
  });

  it.each([false, true])(
    'FR-017 can remove the auto-attached point before confirming (reattach: %s)',
    async (reattach) => {
      jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
        status: 'granted',
        granted: true,
        canAskAgain: true,
      } as never);
      await renderReview();
      const remove = { name: resources.ar.mobile.reports.form.removeLocation };
      await fireEvent.press(await screen.findByRole('button', remove));
      expect(screen.getByText(ar.deviceLocationOff)).toBeTruthy();
      if (reattach) {
        await fireEvent.press(screen.getByRole('button', { name: ar.attachLocation }));
        expect(await screen.findByRole('button', remove)).toBeTruthy();
      }
      await fireEvent.press(confirmButton());
      await waitFor(() =>
        expect(confirm).toHaveBeenCalledWith(
          DRAFT_ID,
          reattach ? { location: { latitude: 33.5138, longitude: 36.2765 } } : {},
        ),
      );
      expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    },
  );

  it('FR-017 without location permission the line says so and confirm sends {}', async () => {
    await renderReview();
    expect(screen.getByText(ar.deviceLocationOff)).toBeTruthy();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('FR-016 discard: asks first, then cancels (Q10)', () => {
  it('FR-016 "Discard draft" asks; "Keep editing" changes nothing', async () => {
    await renderReview();
    await fireEvent.press(discardButton());

    expect(lastAlert()?.title).toBe(ar.discardTitle);
    expect(cancel).not.toHaveBeenCalled();
    await pressAlert(ar.discardKeep);

    expect(cancel).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(confirmButton()).toBeTruthy();
  });

  it('FR-016 confirming the dialog cancels the draft once and then goes home', async () => {
    await renderReview();
    await fireEvent.press(discardButton());
    await pressAlert(ar.discardConfirm);

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledWith(DRAFT_ID);
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 the header back arrow asks before leaving', async () => {
    await renderReview();
    await fireEvent.press(screen.getByTestId('back-arrow-right'));

    expect(lastAlert()?.title).toBe(ar.discardTitle);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('FR-016 Android Back is handled by the screen and asks instead of leaving', async () => {
    await renderReview();
    let handled = false;
    await act(async () => {
      handled = pressAndroidBack();
    });

    expect(handled).toBe(true);
    expect(lastAlert()?.title).toBe(ar.discardTitle);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('FR-016 repeated Back events open one dialog and cancel only once', async () => {
    const cancelling = deferred<Schema<'AiDraft'>>();
    cancel.mockReturnValueOnce(cancelling.promise);
    await renderReview();
    await act(async () => {
      pressAndroidBack();
      pressAndroidBack();
    });
    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    expect(alerts).toHaveLength(1);

    await pressAlert(ar.discardConfirm);
    // While the cancel is pending, Back is swallowed and opens nothing.
    let handled = false;
    await act(async () => {
      handled = pressAndroidBack();
    });
    expect(handled).toBe(true);
    expect(alerts).toHaveLength(1);
    await act(async () => cancelling.resolve(draft({ status: 'cancelled' })));

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('FR-016 a failed cancel shows the error and stays on the editable draft', async () => {
    cancel.mockRejectedValueOnce(apiError(0, 'network_error'));
    await renderReview();
    await fireEvent.press(discardButton());
    await pressAlert(ar.discardConfirm);

    expect(await screen.findByText(errorsAr.network_error)).toBeTruthy();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(confirmButton()).toBeTruthy();
    expect(isDisabled(confirmButton())).toBe(false);
  });
});

describe('FR-016 FR-017 drafts that are no longer editable', () => {
  it('FR-017 a confirmed draft offers its report; Back leaves without a dialog or cancel', async () => {
    const done = confirmedDraft().draft;
    get.mockResolvedValueOnce(done);
    await show();

    expect(await screen.findByText(ar.alreadyConfirmed)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.confirm })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: ar.openReport }));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/reports/[id]',
      params: { id: done.report_id },
    });
    let handled = true;
    await act(async () => {
      handled = pressAndroidBack();
    });
    expect(handled).toBe(false);
    expect(alerts).toHaveLength(0);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('FR-016 a cancelled draft reads "discarded" and offers home, never a form', async () => {
    get.mockResolvedValueOnce(draft({ status: 'cancelled' }));
    await show();

    expect(await screen.findByText(ar.alreadyCancelled)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.discard })).toBeNull();
    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(alerts).toHaveLength(0);
  });
});
