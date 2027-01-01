// S8 AI assistant screen (FR-013, FR-014, FR-015, FR-017, NFR-011, NFR-014, NFR-020, NFR-022; design
// 09-ai-assistant). P1: header, intro bubble, identity note. P2: the composer sends the description
// with `createFromText`, the user bubble and the extracted-data card follow, errors keep the text.
// P3 (assistant side): a voice draft handed back by the voice screen shows its transcript and card.
// The API module is mocked: tests never depend on Prism's generated values (S8 plan §15, R1).
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AssistantScreen } from '../src/features/ai-draft';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, draft, DRAFT_ID, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const ar = resources.ar.mobile.aiDraft;
const en = resources.en.mobile.aiDraft;
const errorsAr = resources.ar.errors;
const severityAr = resources.ar.mobile.reports.severity;
const HIDDEN = { includeHiddenElements: true };
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

const TEXT = 'في حريق بمطبخ بيت جيراننا بالمزة فيلات غربية، بناء 14 الطابق التالت';

/** A promise the test settles by hand, to look at the screen while the request is pending. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(async () => {
  await resetAll();
  mockRouter.push.mockClear();
  mockRouter.back.mockClear();
  mockRouter.replace.mockClear();
  mockParams = {};
  await signInAs('Citizen');
});

interface Copy {
  assistant: { placeholder: string; send: string; voice: string };
}

const input = (copy: Copy = ar) => screen.getByPlaceholderText(copy.assistant.placeholder);
const sendButton = (copy: Copy = ar) => screen.getByRole('button', { name: copy.assistant.send });
const voiceButton = (copy: Copy = ar) => screen.getByRole('button', { name: copy.assistant.voice });
const isDisabled = (element: { props: { accessibilityState?: { disabled?: boolean } } }) =>
  element.props.accessibilityState?.disabled === true;

async function typeAndSend(text = TEXT, copy: Copy = ar) {
  await fireEvent.changeText(input(copy), text);
  await fireEvent.press(sendButton(copy));
}

describe('FR-013 AI assistant screen (S8 P1 shell)', () => {
  it('FR-013 shows the header, the intro bubble and the identity note in Arabic', async () => {
    await renderApp(<AssistantScreen />);

    expect(await screen.findByRole('header', { name: ar.assistant.title })).toBeTruthy();
    expect(screen.getByText(ar.assistant.subtitle)).toBeTruthy();
    expect(screen.getByText(ar.assistant.intro)).toBeTruthy();
    expect(screen.getByText(ar.assistant.privacy)).toBeTruthy();
    expect(screen.getByTestId('ai-bubble-assistant')).toBeTruthy();
  });

  it('FR-013 NFR-022 shows the English copy and mirrors the back arrow for LTR', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await renderApp(<AssistantScreen />);

    expect(await screen.findByRole('header', { name: en.assistant.title })).toBeTruthy();
    expect(screen.getByText(en.assistant.subtitle)).toBeTruthy();
    expect(screen.getByText(en.assistant.intro)).toBeTruthy();
    expect(screen.getByText(en.assistant.privacy)).toBeTruthy();
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();
    expect(screen.getByPlaceholderText(en.assistant.placeholder)).toBeTruthy();
  });

  it('NFR-022 the Arabic header uses the RTL back arrow and Back returns to home', async () => {
    await renderApp(<AssistantScreen />);

    expect(await screen.findByTestId('back-arrow-right')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: resources.ar.mobile.reports.form.back }),
    );

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('NFR-014 the identity note carries a lock icon and is read as one sentence', async () => {
    await renderApp(<AssistantScreen />);

    const note = await screen.findByTestId('ai-privacy-note');
    expect(note.props.accessibilityLabel).toBe(ar.assistant.privacy);
    expect(screen.getByTestId('ai-privacy-note-lock', HIDDEN)).toBeTruthy();
  });
});

describe('FR-013 FR-015 text description → extracted draft (S8 P2)', () => {
  it('FR-013 NFR-014 sends the typed text once, with input_text only, and shows it as the user bubble', async () => {
    const create = jest.spyOn(aiDraftsApi, 'createFromText').mockResolvedValue(draft());
    await renderApp(<AssistantScreen />);

    await typeAndSend(`  ${TEXT}  `);

    await screen.findByTestId('ai-draft-card');
    expect(create).toHaveBeenCalledTimes(1);
    // Trimmed text only: no identity, no anonymity flag, no location (H3).
    expect(create).toHaveBeenCalledWith(TEXT, { signal: expect.any(AbortSignal) });
    const bubble = screen.getByTestId('ai-bubble-user');
    expect(bubble).toHaveTextContent(new RegExp(TEXT));
  });

  it('FR-015 shows the type, the severity label and the location from the draft, then the review button', async () => {
    jest.spyOn(aiDraftsApi, 'createFromText').mockResolvedValue(draft());
    await renderApp(<AssistantScreen />);

    await typeAndSend();

    const card = await screen.findByTestId('ai-draft-card');
    expect(card.props.accessibilityLabel).toBe(ar.card.label);
    expect(screen.getByText(ar.assistant.result)).toBeTruthy();
    expect(screen.getByText('حريق')).toBeTruthy();
    expect(
      screen.getByText(
        fill(resources.ar.mobile.reports.detail.severity, { level: severityAr.critical }),
      ),
    ).toBeTruthy();
    expect(screen.getByText('المزة، فيلات غربية، بناء 14، الطابق الثالث')).toBeTruthy();
    expect(screen.getByRole('button', { name: ar.card.review })).toBeTruthy();
    // The card shows extracted values only; the description appears on review (P4).
    expect(screen.queryByText(draft().extracted_description ?? '')).toBeNull();
  });

  it('FR-015 S8-G4 null type, severity and location read "not determined", never a guessed value', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockResolvedValue(
        draft({ extracted_type: null, extracted_severity: null, extracted_location_text: null }),
      );
    await renderApp(<AssistantScreen />);

    await typeAndSend();

    await screen.findByTestId('ai-draft-card');
    expect(screen.getByText(ar.card.typeUnknown)).toBeTruthy();
    expect(screen.getByText(ar.card.severityUnknown)).toBeTruthy();
    expect(screen.getByText(ar.card.locationUnknown)).toBeTruthy();
    expect(screen.queryByText('حريق')).toBeNull();
    for (const level of Object.values(severityAr)) {
      expect(
        screen.queryByText(fill(resources.ar.mobile.reports.detail.severity, { level })),
      ).toBeNull();
    }
  });

  it('FR-015 a blank location string is shown as not determined, not as an empty row', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockResolvedValue(draft({ extracted_location_text: '   ' }));
    await renderApp(<AssistantScreen />);

    await typeAndSend();

    expect(await screen.findByText(ar.card.locationUnknown)).toBeTruthy();
  });

  it('FR-013 send is disabled for blank text and sends nothing', async () => {
    const create = jest.spyOn(aiDraftsApi, 'createFromText');
    await renderApp(<AssistantScreen />);

    expect(isDisabled(sendButton())).toBe(true);
    await fireEvent.changeText(input(), '   \n ');
    expect(isDisabled(sendButton())).toBe(true);
    await fireEvent.press(sendButton());

    expect(create).not.toHaveBeenCalled();
  });

  it('FR-013 while the request is pending the text is shown, send and voice are disabled and a second tap sends nothing', async () => {
    const pending = deferred<ReturnType<typeof draft>>();
    const create = jest.spyOn(aiDraftsApi, 'createFromText').mockReturnValue(pending.promise);
    await renderApp(<AssistantScreen />);

    await typeAndSend();

    expect(screen.getByTestId('ai-bubble-user')).toHaveTextContent(new RegExp(TEXT));
    expect(screen.getByText(ar.assistant.working)).toBeTruthy();
    expect(isDisabled(sendButton())).toBe(true);
    expect(isDisabled(voiceButton())).toBe(true);
    await fireEvent.press(sendButton());
    await fireEvent.press(voiceButton());
    expect(create).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();

    await act(async () => pending.resolve(draft()));
    expect(await screen.findByTestId('ai-draft-card')).toBeTruthy();
    expect(screen.queryByText(ar.assistant.working)).toBeNull();
  });

  it('FR-013 Q11 one draft per visit: after extraction the composer is cleared and disabled', async () => {
    const create = jest.spyOn(aiDraftsApi, 'createFromText').mockResolvedValue(draft());
    await renderApp(<AssistantScreen />);

    await typeAndSend();
    await screen.findByTestId('ai-draft-card');

    expect(input().props.value).toBe('');
    expect(input().props.editable).toBe(false);
    expect(isDisabled(sendButton())).toBe(true);
    expect(isDisabled(voiceButton())).toBe(true);
    await fireEvent.press(sendButton());
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('FR-017 H5 the card button only opens the review of this draft: no update, confirm or report', async () => {
    jest.spyOn(aiDraftsApi, 'createFromText').mockResolvedValue(draft());
    const update = jest.spyOn(aiDraftsApi, 'update');
    const confirm = jest.spyOn(aiDraftsApi, 'confirm');
    const request = jest.spyOn(api, 'request');
    await renderApp(<AssistantScreen />);

    await typeAndSend();
    await fireEvent.press(await screen.findByRole('button', { name: ar.card.review }));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/ai-draft/[draftId]',
      params: { draftId: DRAFT_ID },
    });
    expect(update).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it('FR-013 NFR-022 English: the copy, the result bubble and the review button', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    jest.spyOn(aiDraftsApi, 'createFromText').mockResolvedValue(draft());
    await renderApp(<AssistantScreen />);

    await typeAndSend('There is a fire in our neighbours’ kitchen', en);

    expect(await screen.findByText(en.assistant.result)).toBeTruthy();
    expect(screen.getByRole('button', { name: en.card.review })).toBeTruthy();
    expect(
      screen.getByText(
        fill(resources.en.mobile.reports.detail.severity, {
          level: resources.en.mobile.reports.severity.critical,
        }),
      ),
    ).toBeTruthy();
  });

  it('FR-013 the send time is isolated LTR inside the user bubble and announced with the text', async () => {
    jest.spyOn(aiDraftsApi, 'createFromText').mockResolvedValue(draft());
    await renderApp(<AssistantScreen />);

    await typeAndSend();
    await screen.findByTestId('ai-draft-card');

    const time = screen.getByTestId('ai-bubble-time', HIDDEN);
    expect(time.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ writingDirection: 'ltr' })]),
    );
    expect(String(time.props.children)).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe('FR-013 text draft errors keep the text (S8 P2)', () => {
  async function failWith(error: unknown) {
    jest.spyOn(aiDraftsApi, 'createFromText').mockRejectedValue(error);
    await renderApp(<AssistantScreen />);
    await typeAndSend();
    await waitFor(() => expect(screen.getByTestId('ai-bubble-error')).toBeTruthy());
  }

  const expectTextKept = () => {
    expect(input().props.value).toBe(TEXT);
    expect(input().props.editable).not.toBe(false);
    expect(isDisabled(sendButton())).toBe(false);
    expect(screen.queryByTestId('ai-draft-card')).toBeNull();
    expect(screen.queryByTestId('ai-bubble-user')).toBeNull();
  };

  it('NFR-020 FR-013 503 ai_component_unavailable shows the localized notice, keeps the text and shows no draft', async () => {
    await failWith(apiError(503, 'ai_component_unavailable'));

    expect(screen.getByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expectTextKept();
    // P5: the hand-off to the manual form (text in the route param) is covered in ai-fallback.
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it('FR-013 a 503 with another code is a generic failure, not the manual fallback notice', async () => {
    await failWith(apiError(503, 'internal_error'));

    expect(screen.getByText(errorsAr.internal_error)).toBeTruthy();
    expect(screen.queryByText(errorsAr.ai_component_unavailable)).toBeNull();
    expectTextKept();
  });

  it('FR-013 422 shows the field message from the server and keeps the text', async () => {
    await failWith(apiError(422, 'validation_failed', { errors: { input_text: ['النص مطلوب.'] } }));

    expect(screen.getByText('النص مطلوب.')).toBeTruthy();
    expectTextKept();
  });

  it('NFR-011 429 shows the wait from Retry-After and keeps the text', async () => {
    const error = apiError(429, 'rate_limited');
    Object.assign(error, { retryAfterSeconds: 120 });
    await failWith(error);

    expect(
      screen.getByText(fill(resources.ar.mobile.errors.rateLimitedRetry, { seconds: 120 })),
    ).toBeTruthy();
    expectTextKept();
  });

  it('FR-013 network failure and 500 show localized messages and keep the text', async () => {
    await failWith(apiError(0, 'network_error'));
    expect(screen.getByText(errorsAr.network_error)).toBeTruthy();
    expectTextKept();
  });

  it('FR-013 500 shows the localized server error and the text can be sent again', async () => {
    const create = jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValueOnce(apiError(500, 'internal_error'))
      .mockResolvedValueOnce(draft());
    await renderApp(<AssistantScreen />);
    await typeAndSend();
    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();

    await fireEvent.press(sendButton());

    expect(await screen.findByTestId('ai-draft-card')).toBeTruthy();
    expect(create).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('ai-bubble-error')).toBeNull();
  });

  it('FR-013 leaving the screen while pending aborts the request and navigates nowhere afterwards', async () => {
    const pending = deferred<ReturnType<typeof draft>>();
    const create = jest.spyOn(aiDraftsApi, 'createFromText').mockReturnValue(pending.promise);
    const view = await renderApp(<AssistantScreen />);
    await typeAndSend();

    const { signal } = create.mock.calls[0]?.[1] ?? {};
    expect(signal?.aborted).toBe(false);
    await view.unmount();
    expect(signal?.aborted).toBe(true);

    await act(async () => pending.resolve(draft()));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('FR-014 voice draft handed back to the assistant (S8 P3, Q2)', () => {
  it('FR-014 FR-015 shows the transcript as the user bubble, the voice result text and the card', async () => {
    mockParams = { draftId: DRAFT_ID };
    const transcript = 'في حريق بالمطبخ والدخان طالع من الشباك';
    const get = jest
      .spyOn(aiDraftsApi, 'get')
      .mockResolvedValue(draft({ input_mode: 'voice', input_text: transcript }));
    await renderApp(<AssistantScreen />);

    expect(await screen.findByTestId('ai-draft-card')).toBeTruthy();
    expect(get).toHaveBeenCalledWith(DRAFT_ID);
    expect(screen.getByTestId('ai-bubble-user')).toHaveTextContent(new RegExp(transcript));
    expect(screen.getByText(ar.assistant.resultVoice)).toBeTruthy();
    // One draft per visit (Q11): the composer stays disabled.
    expect(isDisabled(sendButton())).toBe(true);
    expect(isDisabled(voiceButton())).toBe(true);
  });

  it('FR-014 NFR-003 long voice has one review action outside the transcript, never auto-sends', async () => {
    mockParams = { draftId: DRAFT_ID };
    const transcript = 'عند جسر المشاة '.repeat(34).trim();
    jest
      .spyOn(aiDraftsApi, 'get')
      .mockResolvedValue(draft({ input_mode: 'voice', input_text: transcript }));
    await renderApp(<AssistantScreen />);
    const footer = await screen.findByTestId('ai-voice-review-footer');
    expect(footer).toHaveTextContent(ar.card.review);
    expect(screen.getByText(transcript)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: ar.card.review })).toHaveLength(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: ar.card.review }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/ai-draft/[draftId]',
      params: { draftId: DRAFT_ID },
    });
  });

  it('FR-014 a voice draft without a transcript shows no invented user bubble', async () => {
    mockParams = { draftId: DRAFT_ID };
    const noTranscript = draft({ input_mode: 'voice' });
    delete noTranscript.input_text;
    jest.spyOn(aiDraftsApi, 'get').mockResolvedValue(noTranscript);
    await renderApp(<AssistantScreen />);

    expect(await screen.findByTestId('ai-draft-card')).toBeTruthy();
    expect(screen.queryByTestId('ai-bubble-user')).toBeNull();
  });

  it('NFR-019 the voice button opens the voice message screen', async () => {
    await renderApp(<AssistantScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: ar.assistant.voice }));

    expect(mockRouter.push).toHaveBeenCalledWith('/ai-draft/voice');
  });
});
