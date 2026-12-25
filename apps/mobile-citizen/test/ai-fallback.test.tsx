// S8 P5 manual fallback (NFR-020, FR-014, FR-013, NFR-011, NFR-022; S8 plan §13.2, owner decisions
// Q12, Q13, Q14). Only 503 `ai_component_unavailable` hands over to the manual form: the typed text
// goes in the `description` route param (voice: no transcript exists, so the form opens empty), the
// form shows the notice as a banner and sends nothing by itself. Other errors stay on the screen;
// 429 offers a "Write a manual report" link that the citizen has to press.
import { resources } from '@istigaba/i18n';
import type { Schema } from '@istigaba/api-types';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Alert } from 'react-native';
import { AssistantScreen, VoiceMessageScreen } from '../src/features/ai-draft';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { NewReportScreen } from '../src/features/reports';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { files, recorder, resetVoiceHarness } from './ai-voice-harness';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const ai = resources.ar.mobile.aiDraft;
const aiEn = resources.en.mobile.aiDraft;
const form = resources.ar.mobile.reports.form;
const formEn = resources.en.mobile.reports.form;
const errorsAr = resources.ar.errors;
const errorsEn = resources.en.errors;
const TEXT = 'في حريق بمطبخ بيت جيراننا بالمزة فيلات غربية، بناء 14 الطابق التالت';

const TYPES: Schema<'ReportType'>[] = [
  { id: 1, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
];
let request: jest.Mock;

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  mockParams = {};
  resetVoiceHarness();
  request = jest.fn(async (method: string, path: string) => {
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
  jest.spyOn(api.http, 'post').mockRejectedValue(new Error('no upload expected'));
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  } as never);
  await signInAs('Citizen');
});

const reportCreates = () =>
  request.mock.calls.filter(([method, path]) => method === 'post' && path === '/me/reports');

async function sendText(
  text = TEXT,
  copy: { assistant: { placeholder: string; send: string } } = ai,
) {
  await fireEvent.changeText(screen.getByPlaceholderText(copy.assistant.placeholder), text);
  await fireEvent.press(screen.getByRole('button', { name: copy.assistant.send }));
}

describe('NFR-020 FR-013 text: 503 ai_component_unavailable → manual form with the text', () => {
  it('NFR-020 FR-013 hands the typed text to the manual form in the description param, once', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValue(apiError(503, 'ai_component_unavailable'));
    await renderApp(<AssistantScreen />);
    await sendText(`  ${TEXT}  `);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/reports/new',
      params: { fallback: 'ai', description: TEXT },
    });
    // The text stays in the composer as well (nothing is lost if the navigation is undone).
    expect(screen.getByPlaceholderText(ai.assistant.placeholder).props.value).toBe(TEXT);
    // A second failure in the same visit does not navigate again.
    await sendText();
    await waitFor(() => expect(aiDraftsApi.createFromText).toHaveBeenCalledTimes(2));
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(reportCreates()).toHaveLength(0);
  });

  it('NFR-020 S8-01 J7 the composer box keeps owning the text field while sending and at the hand-off', async () => {
    // Android (Fabric): a bordered box owns its text field only while it forms a stacking context.
    // `opacity-60` made it one just while sending, so the 503 moved the native field to another
    // parent in the same moment the stack removed the screen: "The specified child already has a
    // parent". `collapsable={false}` keeps the box a stacking context in every state.
    let fail: (error: unknown) => void = () => {};
    jest.spyOn(aiDraftsApi, 'createFromText').mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    await renderApp(<AssistantScreen />);
    const box = () => screen.getByTestId('ai-composer-box').props;
    expect(box().collapsable).toBe(false);
    await sendText();
    expect(screen.getByPlaceholderText(ai.assistant.placeholder).props.editable).toBe(false);
    expect(box().collapsable).toBe(false);

    await act(async () => fail(apiError(503, 'ai_component_unavailable')));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    expect(screen.getByPlaceholderText(ai.assistant.placeholder).props.editable).toBe(true);
    expect(box().collapsable).toBe(false);
  });

  it('NFR-020 FR-013 S8-01 rapid taps on Send make one request and one hand-over, never a report', async () => {
    const create = jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValue(apiError(503, 'ai_component_unavailable'));
    await renderApp(<AssistantScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText(ai.assistant.placeholder), TEXT);
    const send = screen.getByRole('button', { name: ai.assistant.send });
    await act(async () => {
      void fireEvent.press(send);
      void fireEvent.press(send);
      void fireEvent.press(send);
    });

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(reportCreates()).toHaveLength(0);
  });

  it.each([
    ['503 with another code', apiError(503, 'internal_error')],
    ['500', apiError(500, 'internal_error')],
    ['network error', apiError(0, 'network_error')],
    ['422', apiError(422, 'validation_failed')],
    ['400', apiError(400, 'malformed_request')],
    ['401 (session ended)', apiError(401, 'unauthenticated')],
    ['403', apiError(403, 'forbidden')],
    ['413', apiError(413, 'payload_too_large')],
  ])('NFR-020 a %s does not fall back: the assistant stays with the text', async (_name, error) => {
    jest.spyOn(aiDraftsApi, 'createFromText').mockRejectedValue(error);
    await renderApp(<AssistantScreen />);
    await sendText();

    await screen.findByTestId('ai-bubble-error');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText(ai.assistant.placeholder).props.value).toBe(TEXT);
  });

  it('NFR-011 Q14 429 shows the wait and a manual link; only pressing it opens the form with the text', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValue(Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 120 }));
    await renderApp(<AssistantScreen />);
    await sendText();

    const link = await screen.findByRole('button', { name: ai.fallback.manualLink });
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await fireEvent.press(link);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/new',
      params: { description: TEXT },
    });
  });

  it('FR-013 422 input_too_long keeps the full text, shows its message and offers the manual link (S8)', async () => {
    const long = `${TEXT} `.repeat(400).trim();
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValue(
        apiError(422, 'input_too_long', { errors: { input_text: ['Too long.'] } }),
      );
    await renderApp(<AssistantScreen />);
    await sendText(long);

    expect(await screen.findByText(errorsAr.input_too_long)).toBeTruthy();
    // Directly below the composer, not as a chat bubble.
    const below = screen.getByTestId('ai-composer-error');
    expect(within(below).getByText(errorsAr.input_too_long)).toBeTruthy();
    expect(screen.queryByTestId('ai-bubble-error')).toBeNull();
    // Never cut: the whole text is back in the composer, and nothing hands over by itself.
    expect(screen.getByPlaceholderText(ai.assistant.placeholder).props.value).toBe(long);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await fireEvent.press(within(below).getByRole('button', { name: ai.fallback.manualLink }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/new',
      params: { description: long },
    });
  });

  it('FR-013 J6 the Track A input "!" × 4600: 422 input_too_long keeps every character, shows below the composer, creates nothing', async () => {
    // Track A, 2026-12-21: this input reaches the real backend's 422 `input_too_long` with
    // `errors.input_text` (docs/plans/S8-mobile.md §21.2 J6).
    const input = '!'.repeat(4600);
    const create = jest.spyOn(aiDraftsApi, 'createFromText').mockRejectedValue(
      apiError(422, 'input_too_long', {
        errors: { input_text: ['The description is too long to be processed.'] },
      }),
    );
    await renderApp(<AssistantScreen />);
    await sendText(input);

    const below = await screen.findByTestId('ai-composer-error');
    // The whole text went out once and is back in the composer, character for character.
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toBe(input);
    const kept = screen.getByPlaceholderText(ai.assistant.placeholder).props.value as string;
    expect(kept).toBe(input);
    expect(kept).toHaveLength(4600);
    // The localized message (not the server text) and the manual option sit below the composer.
    expect(within(below).getByText(errorsAr.input_too_long)).toBeTruthy();
    expect(screen.queryByText('The description is too long to be processed.')).toBeNull();
    expect(screen.queryByTestId('ai-bubble-error')).toBeNull();
    // No draft and no report: no card, no review, no report request, no automatic hand-over.
    expect(screen.queryByTestId('ai-draft-card')).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(reportCreates()).toHaveLength(0);
    // The manual option opens the form with the same full text; still nothing is sent.
    await fireEvent.press(within(below).getByRole('button', { name: ai.fallback.manualLink }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/new',
      params: { description: input },
    });
    expect(reportCreates()).toHaveLength(0);
  });

  it('NFR-020 NFR-022 the English assistant hands over the same way', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValue(apiError(503, 'ai_component_unavailable'));
    await renderApp(<AssistantScreen />);
    await sendText('Fire in the kitchen next door', aiEn);

    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/reports/new',
        params: { fallback: 'ai', description: 'Fire in the kitchen next door' },
      }),
    );
  });
});

describe('NFR-020 FR-014 voice: 503 ai_component_unavailable → empty manual form', () => {
  async function recordAndSend() {
    await renderApp(<VoiceMessageScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: ai.voice.stop }));
  }

  it('NFR-020 FR-014 FR-018 opens the manual form without text or recording; the file is deleted', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromAudio')
      .mockRejectedValue(apiError(503, 'ai_component_unavailable'));
    await recordAndSend();

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/reports/new',
      params: { fallback: 'ai' },
    });
    expect(recorder.record).toHaveBeenCalledTimes(1);
    expect(files.existing.size).toBe(0);
    expect(reportCreates()).toHaveLength(0);
  });

  it('NFR-020 a voice 503 with another code stays on the voice screen', async () => {
    jest.spyOn(aiDraftsApi, 'createFromAudio').mockRejectedValue(apiError(503, 'internal_error'));
    await recordAndSend();

    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(files.existing.size).toBe(0);
  });

  it('NFR-011 Q14 a voice 429 offers the manual link without navigating by itself', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromAudio')
      .mockRejectedValue(Object.assign(apiError(429, 'rate_limited'), { retryAfterSeconds: 60 }));
    await recordAndSend();

    const link = await screen.findByRole('button', { name: ai.fallback.manualLink });
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await fireEvent.press(link);
    expect(mockRouter.push).toHaveBeenCalledWith('/reports/new');
  });
});

describe('NFR-020 manual form opened by the fallback (Q12, Q13)', () => {
  async function openStepTwo(copy: { continue: string } = form) {
    await fireEvent.press(await screen.findByRole('radio', { name: 'حريق' }));
    await fireEvent.press(screen.getByRole('button', { name: copy.continue }));
  }

  it('NFR-020 shows the notice banner and puts the carried text in the description; nothing is sent', async () => {
    mockParams = { fallback: 'ai', description: TEXT };
    await renderApp(<NewReportScreen />);

    expect(await screen.findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(screen.getByText(ai.fallback.textCarried)).toBeTruthy();
    await openStepTwo();

    expect(screen.getByLabelText(form.incidentDescription).props.value).toBe(TEXT);
    expect(screen.getByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(reportCreates()).toHaveLength(0);
  });

  it('NFR-020 the carried text survives a remount of the form', async () => {
    mockParams = { fallback: 'ai', description: TEXT };
    const view = await renderApp(<NewReportScreen />);
    await view.unmount();
    await renderApp(<NewReportScreen />);
    await openStepTwo();

    expect(screen.getByLabelText(form.incidentDescription).props.value).toBe(TEXT);
  });

  it('NFR-020 the citizen can edit the carried text before sending it themself', async () => {
    mockParams = { fallback: 'ai', description: TEXT };
    request.mockImplementation(async (method: string, path: string) => {
      if (method === 'get' && path === '/report-types') return { data: TYPES };
      if (method === 'post' && path === '/me/reports') return { id: 'r-1', status: 'received' };
      throw new Error(`unexpected ${method} ${path}`);
    });
    await renderApp(<NewReportScreen />);
    await openStepTwo();
    await fireEvent.changeText(
      screen.getByLabelText(form.incidentDescription),
      `${TEXT}، والدخان كثيف`,
    );
    expect(reportCreates()).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: form.submit }));

    await waitFor(() => expect(reportCreates()).toHaveLength(1));
    expect(reportCreates()[0]?.[2]).toEqual({
      body: expect.objectContaining({ description: `${TEXT}، والدخان كثيف`, report_type_id: 1 }),
    });
  });

  it('NFR-020 a voice fallback (no text) shows the notice and an empty description', async () => {
    mockParams = { fallback: 'ai' };
    await renderApp(<NewReportScreen />);

    expect(await screen.findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(screen.queryByText(ai.fallback.textCarried)).toBeNull();
    await openStepTwo();
    expect(screen.getByLabelText(form.incidentDescription).props.value).toBe('');
  });

  it('NFR-020 a blank description param is ignored (empty field, no "moved" line)', async () => {
    mockParams = { fallback: 'ai', description: '   ' };
    await renderApp(<NewReportScreen />);

    expect(await screen.findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(screen.queryByText(ai.fallback.textCarried)).toBeNull();
    await openStepTwo();
    expect(screen.getByLabelText(form.incidentDescription).props.value).toBe('');
  });

  it('NFR-020 the normal manual form shows no fallback banner', async () => {
    await renderApp(<NewReportScreen />);
    await screen.findByRole('radio', { name: 'حريق' });
    expect(screen.queryByText(errorsAr.ai_component_unavailable)).toBeNull();
  });

  it('NFR-020 NFR-022 the English form shows the English notice and the carried text', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    mockParams = { fallback: 'ai', description: 'Fire in the kitchen next door' };
    await renderApp(<NewReportScreen />);

    expect(await screen.findByText(errorsEn.ai_component_unavailable)).toBeTruthy();
    expect(screen.getByText(aiEn.fallback.textCarried)).toBeTruthy();
    await openStepTwo(formEn);
    expect(screen.getByLabelText(formEn.incidentDescription).props.value).toBe(
      'Fire in the kitchen next door',
    );
  });
});
