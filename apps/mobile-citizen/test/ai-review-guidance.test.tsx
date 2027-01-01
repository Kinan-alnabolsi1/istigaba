// Huawei follow-up H1-H3 (docs/plans/huawei-followup-mobile.md): the draft review leads the citizen to
// the first field that blocks Confirm, asks for a look at the severity and the description when the
// type was missing or changed, and shows the original of a voice draft (FR-014..FR-017, FR-009,
// NFR-022). The layout itself (keyboard, RTL, font scale) is checked on a device; here the native
// measuring is played by the test, so the scroll target and the focus can be asserted.
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, Keyboard, ScrollView } from 'react-native';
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
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ draftId: '5e0c8f1a-2b3c-4d5e-8f60-718293a4b5c6' }),
}));

const ar = resources.ar.mobile.aiDraft.review;
const en = resources.en.mobile.aiDraft.review;
const sevAr = resources.ar.mobile.reports.severity;
const errorsAr = resources.ar.errors;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

const TYPES: Schema<'ReportType'>[] = [
  { id: 3, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
  { id: 4, category: 'الطوارئ المدنية', name: 'تسرب غاز', responsible_authority: 'الدفاع المدني' },
];

/** The instance methods React Native's Jest mocks share between all host components. */
const native = jest.requireActual<{ default: Record<'measureLayout' | 'focus', jest.Mock> }>(
  '@react-native/jest-preset/jest/MockNativeMethods',
).default;

/** Where each field starts inside the scrolled content, in screen order, and how tall it is. */
const LAYOUT: Record<string, { y: number; height: number }> = {
  'review-field-type': { y: 100, height: 90 },
  'review-field-severity': { y: 210, height: 90 },
  'review-field-location_text': { y: 320, height: 90 },
  'review-field-description': { y: 600, height: 160 },
  'review-field-is_anonymous': { y: 900, height: 90 },
};
const VIEWPORT = 500;

type Mounted = { props: { testID?: string; accessibilityLabel?: string } };
let update: jest.SpyInstance;
let confirm: jest.SpyInstance;
let get: jest.SpyInstance;
let a11yFocus: jest.SpyInstance;
let dismissKeyboard: jest.SpyInstance;
const scrollTo = () => screen.getByTestId('review-scroll');
let scrolled: { y?: number; animated?: boolean }[] = [];
let focused: (string | undefined)[] = [];

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  await signInAs('Citizen');
  jest.spyOn(api, 'request').mockImplementation((async (method: string, path: string) => {
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    throw new Error(`unexpected ${method} ${path}`);
  }) as never);
  get = jest.spyOn(aiDraftsApi, 'get').mockResolvedValue(draft());
  update = jest.spyOn(aiDraftsApi, 'update').mockResolvedValue(draft({ status: 'edited' }));
  confirm = jest.spyOn(aiDraftsApi, 'confirm').mockResolvedValue(confirmedDraft());
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  dismissKeyboard = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  a11yFocus = jest
    .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    .mockImplementation((handle) => {
      focused.push((handle as unknown as Mounted).props.testID);
    });
  // Already a shared mock in React Native's Jest setup: the calls of the last test must go.
  a11yFocus.mockClear();
  focused = [];
  scrolled = [];
  native.measureLayout.mockReset().mockImplementation(function measure(
    this: Mounted,
    _relativeTo: unknown,
    onSuccess: (x: number, y: number, width: number, height: number) => void,
  ) {
    const box = LAYOUT[this.props.testID ?? ''];
    if (box) onSuccess(0, box.y, 340, box.height);
  });
  native.focus.mockReset().mockImplementation(function focus(this: Mounted) {
    focused.push(this.props.accessibilityLabel);
  });
});

async function renderReview(copy: typeof ar | typeof en = ar) {
  await renderApp(<DraftReviewScreen />);
  await screen.findByRole('button', { name: copy.confirm });
  await fireEvent(scrollTo(), 'layout', { nativeEvent: { layout: { height: VIEWPORT } } });
  const calls = (ScrollView.prototype as unknown as { scrollTo: jest.Mock }).scrollTo;
  calls.mockReset().mockImplementation((to: { y?: number; animated?: boolean }) => {
    scrolled.push(to);
  });
}

const confirmButton = (copy: typeof ar | typeof en = ar) =>
  screen.getByRole('button', { name: copy.confirm });
const chooseType = async (name: string) => {
  await fireEvent.press(screen.getByTestId('review-type-select'));
  await fireEvent.press(await screen.findByRole('radio', { name: new RegExp(`^${name}`) }));
};

describe('FR-016 FR-017 H1 Confirm leads to the first field that blocks it', () => {
  it('FR-015 FR-017 a missing type is scrolled to, focused and named near the button; nothing is sent', async () => {
    get.mockResolvedValue(draft({ extracted_type: null, extracted_severity: 'low' }));
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.description), 'حريق في السوق');
    await fireEvent(screen.getByTestId('review-anonymous-switch'), 'valueChange', true);

    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('review-type-error')).toHaveTextContent(
      errorsAr.report_type_required,
    );
    expect(scrolled).toEqual([{ y: 100, animated: true }]);
    expect(focused).toEqual(['review-type-select']);
    // The picker is not a text field: an open keyboard would hide it.
    expect(dismissKeyboard).toHaveBeenCalledTimes(1);
    expect(screen.getByText(fill(ar.needsFix, { fields: ar.type }))).toBeTruthy();
    // Every edit is still there.
    expect(screen.getByLabelText(ar.description).props.value).toBe('حريق في السوق');
    expect(screen.getByTestId('review-anonymous-switch').props.value).toBe(true);
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-017 choosing the type clears the message and sends nothing by itself; the next press sends once', async () => {
    get.mockResolvedValue(draft({ extracted_type: null }));
    await renderReview();
    await fireEvent.press(confirmButton());
    await screen.findByTestId('review-type-error');

    await chooseType('حريق');

    await waitFor(() => expect(screen.queryByTestId('review-type-error')).toBeNull());
    expect(screen.queryByText(fill(ar.needsFix, { fields: ar.type }))).toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(scrolled).toHaveLength(1);

    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_type_id: 3 });
  });

  it('FR-016 pressing Confirm again on the same error leads there again', async () => {
    get.mockResolvedValue(draft({ extracted_type: null }));
    await renderReview();
    await fireEvent.press(confirmButton());
    await waitFor(() => expect(scrolled).toHaveLength(1));
    await fireEvent.press(confirmButton());
    await waitFor(() => expect(scrolled).toHaveLength(2));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 a text field gets the cursor without an animated scroll; the keyboard is left alone', async () => {
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.locationText), 'م'.repeat(256));

    await fireEvent.press(confirmButton());

    await waitFor(() => expect(scrolled).toEqual([{ y: 320, animated: false }]));
    expect(focused).toEqual([ar.locationText]);
    expect(dismissKeyboard).not.toHaveBeenCalled();
    expect(a11yFocus).not.toHaveBeenCalled();
    expect(screen.getByText(fill(ar.needsFix, { fields: ar.locationText }))).toBeTruthy();
  });

  it('FR-016 several errors: the first on screen is reached, all are named in screen order', async () => {
    get.mockResolvedValue(draft({ extracted_type: null }));
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.description), 'ح'.repeat(4001));

    await fireEvent.press(confirmButton());

    expect(
      await screen.findByText(fill(ar.needsFix, { fields: `${ar.type} · ${ar.description}` })),
    ).toBeTruthy();
    expect(scrolled).toEqual([{ y: 100, animated: true }]);
  });

  it('FR-016 a field taller than the screen is shown from its end, where its error is', async () => {
    LAYOUT['review-field-description'] = { y: 600, height: 1_200 };
    try {
      await renderReview();
      await fireEvent.changeText(screen.getByLabelText(ar.description), 'ح'.repeat(4001));
      await fireEvent.press(confirmButton());
      await waitFor(() => expect(scrolled).toHaveLength(1));
      // Its end (1,800) plus the content padding on both sides, less the visible height.
      expect(scrolled[0]?.y).toBe(1_800 + 32 - VIEWPORT);
    } finally {
      LAYOUT['review-field-description'] = { y: 600, height: 160 };
    }
  });

  it.each([
    ['report_type_required', 'confirm'],
    ['sos_type_not_allowed', 'update'],
  ])('FR-017 a server 422 %s (%s) leads to the type picker, once', async (code, call) => {
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.description), 'دخان في الدرج');
    (call === 'confirm' ? confirm : update).mockRejectedValueOnce(apiError(422, code));

    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('review-type-error')).toBeTruthy();
    expect(scrolled).toEqual([{ y: 100, animated: true }]);
    expect(focused).toEqual(['review-type-select']);
    expect(screen.getByText(fill(ar.needsFix, { fields: ar.type }))).toBeTruthy();
    expect(update).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledTimes(call === 'confirm' ? 1 : 0);
    expect(screen.getByLabelText(ar.description).props.value).toBe('دخان في الدرج');
  });

  it.each([
    ['extracted_severity', 210, 'review-severity-low'],
    ['is_anonymous', 900, 'review-anonymous-error'],
  ])('FR-016 a server 422 on %s is shown and reached', async (key, y, target) => {
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.description), 'دخان في الدرج');
    get.mockResolvedValue(draft({ extracted_severity: null }));
    update.mockRejectedValueOnce(
      apiError(422, 'validation_failed', { errors: { [key]: ['قيمة غير صالحة.'] } }),
    );

    await fireEvent.press(confirmButton());

    expect(await screen.findByText('قيمة غير صالحة.')).toBeTruthy();
    expect(scrolled).toEqual([{ y, animated: true }]);
    if (key === 'is_anonymous') expect(focused).toEqual([target]);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 a server 422 that also names a field this form does not have keeps the general message', async () => {
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.description), 'دخان في الدرج');
    update.mockRejectedValueOnce(
      apiError(422, 'validation_failed', {
        errors: { extracted_severity: ['قيمة غير صالحة.'], other_field: ['خطأ آخر.'] },
      }),
    );

    await fireEvent.press(confirmButton());

    expect(await screen.findByText(fill(ar.needsFix, { fields: ar.severity }))).toBeTruthy();
    expect(screen.getByText(errorsAr.validation_failed)).toBeTruthy();
  });

  it('FR-016 an error that belongs to no field stays above the button and scrolls nowhere', async () => {
    confirm.mockRejectedValueOnce(apiError(500, 'internal_error'));
    await renderReview();
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();
    expect(scrolled).toEqual([]);
    expect(focused).toEqual([]);
  });

  it('NFR-022 the message is in English in the English interface', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    get.mockResolvedValue(draft({ extracted_type: null }));
    await renderReview(en);
    await fireEvent.press(confirmButton(en));
    expect(await screen.findByText(fill(en.needsFix, { fields: en.type }))).toBeTruthy();
  });
});

describe('FR-015 FR-016 H2 a look at the severity when the type was missing or changed', () => {
  const hint = () => screen.queryByTestId('review-check');

  it('FR-015 FR-016 reminds on an unchanged type and offers a direct return after a severity edit', async () => {
    get.mockResolvedValue(draft({ extracted_severity: 'medium' }));
    await renderReview();
    expect(
      screen.getByText(fill(ar.checkSeveritySuggested, { severity: sevAr.medium })),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.goToSeverity }));
    await fireEvent.press(screen.getByRole('radio', { name: sevAr.high }));
    expect(screen.getByText(fill(ar.checkSeverity, { severity: sevAr.high }))).toBeTruthy();
    const back = jest.spyOn(ScrollView.prototype, 'scrollToEnd');
    await fireEvent.press(screen.getByTestId('review-return'));
    expect(back).toHaveBeenCalledWith({ animated: true });
    back.mockRestore();
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_severity: 'high' });
  });

  it('FR-015 unchanged type and unknown severity remain submittable without guessing', async () => {
    get.mockResolvedValue(draft({ extracted_severity: null }));
    await renderReview();
    expect(screen.getByText(ar.checkSeverityNone)).toBeTruthy();
    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).not.toHaveBeenCalled();
  });

  it('FR-015 an untouched type shows no type correction hint', async () => {
    await renderReview();
    expect(hint()).toBeNull();
  });

  it('FR-015 the Huawei case: no type, "Low" suggested, Fire chosen; the hint shows Low and changes nothing', async () => {
    get.mockResolvedValue(draft({ extracted_type: null, extracted_severity: 'low' }));
    await renderReview();
    expect(screen.getByText(ar.checkTypeMissing)).toBeTruthy();

    await chooseType('حريق');

    expect(await screen.findByText(ar.checkTypeChanged)).toBeTruthy();
    expect(screen.getByText(fill(ar.checkSeveritySuggested, { severity: sevAr.low }))).toBeTruthy();
    // Not required and not changed: Confirm sends the type only.
    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_type_id: 3 });
  });

  it('FR-016 the hint follows a severity the citizen picks and goes when the type is put back', async () => {
    await renderReview();
    await chooseType('تسرب غاز');
    await fireEvent.press(screen.getByRole('radio', { name: sevAr.high }));
    expect(await screen.findByText(fill(ar.checkSeverity, { severity: sevAr.high }))).toBeTruthy();

    await chooseType('حريق');
    await waitFor(() => expect(hint()).toBeNull());
  });

  it('FR-015 Q8 a severity that is not determined stays optional', async () => {
    get.mockResolvedValue(draft({ extracted_type: null, extracted_severity: null }));
    await renderReview();
    await chooseType('حريق');
    expect(await screen.findByText(ar.checkSeverityNone)).toBeTruthy();

    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_type_id: 3 });
  });

  it('FR-016 the hint leads to the severity and to the description', async () => {
    get.mockResolvedValue(draft({ extracted_type: null, extracted_severity: 'low' }));
    await renderReview();

    await fireEvent.press(screen.getByRole('button', { name: ar.goToSeverity }));
    await fireEvent.press(screen.getByRole('button', { name: ar.goToDescription }));

    expect(scrolled).toEqual([
      { y: 210, animated: true },
      { y: 600, animated: false },
    ]);
    expect(focused).toEqual(['review-severity-low', ar.description]);
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('FR-014 FR-016 H3 the original of a voice draft', () => {
  const heard = 'في حريق عند مدخل السوق الأديم والدخان كتير';
  const voice = (extra: Partial<Schema<'AiDraft'>> = {}) =>
    draft({
      input_mode: 'voice',
      input_text: heard,
      extracted_description: heard,
      extracted_location_text: 'عند مدخل السوق القديم',
      ...extra,
    });

  it('FR-014 FR-016 the original stands beside the two editable fields, with the note', async () => {
    get.mockResolvedValue(voice());
    await renderReview();

    expect(screen.getByText(ar.originalTitle)).toBeTruthy();
    expect(screen.getByText(ar.originalNote)).toBeTruthy();
    expect(screen.getByTestId('review-original-text')).toHaveTextContent(heard);
    expect(screen.getByLabelText(ar.locationText).props.value).toBe('عند مدخل السوق القديم');
    expect(screen.getByLabelText(ar.description).props.value).toBe(heard);
  });

  it('FR-016 editing the location changes neither the original nor the description, and only the location is sent', async () => {
    get.mockResolvedValue(voice());
    await renderReview();
    await fireEvent.changeText(screen.getByLabelText(ar.locationText), 'مدخل سوق الحميدية');

    expect(screen.getByTestId('review-original-text')).toHaveTextContent(heard);
    expect(screen.getByLabelText(ar.description).props.value).toBe(heard);

    await fireEvent.press(confirmButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(DRAFT_ID, { extracted_location_text: 'مدخل سوق الحميدية' });
    expect(confirm).toHaveBeenCalledWith(DRAFT_ID, {});
    expect(JSON.stringify([update.mock.calls, confirm.mock.calls])).not.toContain('input_text');
  });

  it('FR-014 FR-016 a long original expands in full and never overwrites the edited description', async () => {
    const long = heard.repeat(12);
    get.mockResolvedValue(voice({ input_text: long, extracted_description: long }));
    await renderReview();
    const toggle = screen.getByTestId('review-original-toggle');
    expect(toggle.props.accessibilityState.expanded).toBe(false);
    expect(screen.getByTestId('review-original-text').props.numberOfLines).toBe(2);
    await fireEvent.changeText(screen.getByLabelText(ar.description), 'عدّلت الوصف');
    await fireEvent.press(toggle);
    expect(screen.getByTestId('review-original-text')).toHaveTextContent(long);
    expect(screen.getByTestId('review-original-text').props.numberOfLines).toBeUndefined();
    await fireEvent.press(toggle);
    expect(screen.getByDisplayValue('عدّلت الوصف')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('FR-016 a corrected description leaves the original to compare with', async () => {
    get.mockResolvedValue(voice());
    await renderReview();
    await fireEvent.changeText(
      screen.getByLabelText(ar.description),
      'حريق عند مدخل السوق القديم والدخان كثيف',
    );
    expect(screen.getByTestId('review-original-text')).toHaveTextContent(heard);
  });

  it.each([
    ['a text draft', draft()],
    ['a voice draft without a transcript', voice({ input_text: '  ' })],
  ])('FR-014 %s shows no original', async (_name, value) => {
    get.mockResolvedValue(value);
    await renderReview();
    expect(screen.queryByText(ar.originalTitle)).toBeNull();
  });

  it('NFR-022 the note is in English in the English interface; the original keeps its own direction', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    get.mockResolvedValue(voice());
    await renderReview(en);
    expect(screen.getByText(en.originalNote)).toBeTruthy();
    expect(screen.getByTestId('review-original-text')).toHaveStyle({ writingDirection: 'rtl' });
  });
});
