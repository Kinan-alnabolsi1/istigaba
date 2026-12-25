// S8-04 and S8-01 on a real stack (FR-013, FR-014, FR-016, FR-017, NFR-020): the assistant stays
// mounted under the review, the voice screen and the report, as on a device. Once its draft is
// confirmed, discarded or gone, going back must show a fresh assistant, never the old draft's
// "Review the report" action. A pending draft stays (Q10, Q11).
import { resources } from '@istigaba/i18n';
import type { Schema } from '@istigaba/api-types';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Alert, type AlertButton } from 'react-native';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { api } from '../src/lib/api';
import { StackScreens } from './ai-flow-harness';
import { currentRoute, router, startAt } from './ai-flow-router';
import { files, resetVoiceHarness } from './ai-voice-harness';
import {
  apiError,
  confirmedDraft,
  draft,
  DRAFT_ID,
  renderApp,
  resetAll,
  signInAs,
} from './fixtures';

jest.mock('expo-router', () => require('./ai-flow-router').routerMock);

const ai = resources.ar.mobile.aiDraft;
const errorsAr = resources.ar.errors;
const TEXT = 'في حريق بمطبخ بيت جيراننا بالمزة فيلات غربية، بناء 14 الطابق التالت';
const TRANSCRIPT = 'في دخان كثيف طالع من شقة بالطابق التالت';

/** The id of the second draft of a test (a new report after the first one). */
const SECOND_ID = '2b0f6a52-6f0f-4c39-9a55-3f1f6f1c0a02';

type AiDraft = Schema<'AiDraft'>;
const TYPES: Schema<'ReportType'>[] = [
  { id: 3, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
];

/** Every API call of the flow, in order. */
let log: string[] = [];
let server: AiDraft;
let creates = 0;
let requests: jest.Mock;
let alerts: { title: string; buttons: AlertButton[] }[] = [];
const pressAlert = (label: string) =>
  act(async () => {
    alerts[alerts.length - 1]?.buttons.find((b) => b.text === label)?.onPress?.();
  });

beforeEach(async () => {
  await resetAll();
  resetVoiceHarness();
  log = [];
  creates = 0;
  server = draft();
  requests = jest.fn(async (method: string, path: string) => {
    log.push(`${method.toUpperCase()} ${path}`);
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(requests as never);
  jest.spyOn(aiDraftsApi, 'createFromText').mockImplementation(async (text) => {
    log.push('createFromText');
    server = draft({ input_text: text, id: creates++ === 0 ? DRAFT_ID : SECOND_ID });
    return server;
  });
  jest.spyOn(aiDraftsApi, 'createFromAudio').mockImplementation(async () => {
    log.push('createFromAudio');
    server = draft({
      input_mode: 'voice',
      input_text: TRANSCRIPT,
      id: creates++ === 0 ? DRAFT_ID : SECOND_ID,
    });
    return server;
  });
  jest.spyOn(aiDraftsApi, 'get').mockImplementation(async () => {
    log.push('get');
    return server;
  });
  jest.spyOn(aiDraftsApi, 'update').mockImplementation(async (_id, changes) => {
    log.push('update');
    if (server.status !== 'pending_review' && server.status !== 'edited') {
      throw apiError(409, 'invalid_state_transition');
    }
    server = {
      ...server,
      status: 'edited',
      ...(changes.extracted_severity ? { extracted_severity: changes.extracted_severity } : {}),
      ...(changes.extracted_description !== undefined
        ? { extracted_description: changes.extracted_description }
        : {}),
      ...(changes.is_anonymous !== undefined ? { is_anonymous: changes.is_anonymous } : {}),
    };
    return server;
  });
  jest.spyOn(aiDraftsApi, 'confirm').mockImplementation(async () => {
    log.push('confirm');
    if (server.status === 'cancelled') throw apiError(409, 'invalid_state_transition');
    const done = confirmedDraft();
    server = { ...server, status: 'confirmed', report_id: done.report.id };
    return { draft: server, report: done.report };
  });
  jest.spyOn(aiDraftsApi, 'cancel').mockImplementation(async () => {
    log.push('cancel');
    if (server.status === 'confirmed') throw apiError(409, 'invalid_state_transition');
    server = { ...server, status: 'cancelled' };
    return server;
  });
  alerts = [];
  jest.spyOn(Alert, 'alert').mockImplementation((title, _body, buttons) => {
    alerts.push({ title, buttons: buttons ?? [] });
  });
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  } as never);
  await signInAs('Citizen');
});

afterEach(() => {
  expect(files.existing.size).toBe(0);
});

const top = () => within(screen.getByTestId('stack-top'));
const back = () => act(async () => router.back());

async function openAssistant() {
  startAt('/ai-draft');
  await renderApp(<StackScreens />);
  await screen.findByPlaceholderText(ai.assistant.placeholder);
}
async function sendText(text = TEXT) {
  await fireEvent.changeText(top().getByPlaceholderText(ai.assistant.placeholder), text);
  await fireEvent.press(top().getByRole('button', { name: ai.assistant.send }));
}
async function sendVoice() {
  await fireEvent.press(top().getByRole('button', { name: ai.assistant.voice }));
  await fireEvent.press(await top().findByRole('button', { name: ai.voice.stop }));
  await waitFor(() => expect(currentRoute()?.pathname).toBe('/ai-draft'));
}
async function openReview() {
  await fireEvent.press(await top().findByRole('button', { name: ai.card.review }));
  await top().findByRole('button', { name: ai.review.confirm });
}
async function confirmReport() {
  await fireEvent.press(top().getByRole('button', { name: ai.review.confirm }));
  expect(await top().findByTestId('route-report')).toBeTruthy();
}
const confirms = () => log.filter((call) => call === 'confirm').length;

/** A new visit: only the intro, an open empty composer, nothing of the earlier draft. */
async function expectFreshAssistant() {
  expect(currentRoute()?.pathname).toBe('/ai-draft');
  await waitFor(() => expect(top().queryByTestId('ai-draft-card')).toBeNull());
  expect(top().queryByRole('button', { name: ai.card.review })).toBeNull();
  expect(top().queryByTestId('ai-bubble-user')).toBeNull();
  expect(top().queryByTestId('ai-bubble-pending')).toBeNull();
  const field = top().getByPlaceholderText(ai.assistant.placeholder).props;
  expect(field.value).toBe('');
  expect(field.editable).toBe(true);
  expect(
    top().getByRole('button', { name: ai.assistant.voice }).props.accessibilityState?.disabled,
  ).toBe(false);
}

describe('FR-017 S8-04 back to the assistant after the draft was confirmed', () => {
  it('FR-013 FR-017 S8-04 a confirmed text draft leaves no review action; a second report starts normally', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    await confirmReport();
    await back();
    await expectFreshAssistant();

    await sendText('وصف جديد');
    await openReview();
    expect(currentRoute()?.params.draftId).toBe(SECOND_ID);
    await confirmReport();
    expect(log).toEqual(['createFromText', 'confirm', 'createFromText', 'confirm']);
    await back();
    await expectFreshAssistant();
  });

  it('FR-014 FR-017 S8-04 a confirmed anonymous voice draft leaves no review action; a new voice draft shows its own card', async () => {
    await openAssistant();
    await sendVoice();
    expect(top().getByText(TRANSCRIPT)).toBeTruthy();
    await openReview();
    await fireEvent(top().getByTestId('review-anonymous-switch'), 'valueChange', true);
    await confirmReport();
    await back();
    await expectFreshAssistant();
    expect(top().queryByText(TRANSCRIPT)).toBeNull();

    await sendVoice();
    await openReview();
    expect(currentRoute()?.params.draftId).toBe(SECOND_ID);
  });

  it('FR-013 FR-014 S8-04 a text draft after a voice draft, and the other way round, never brings the first one back', async () => {
    await openAssistant();
    await sendVoice();
    await openReview();
    await confirmReport();
    await back();
    await expectFreshAssistant();
    await sendText();
    await openReview();
    await confirmReport();
    await back();
    // The route still names the first (voice) draft: it stays closed.
    await expectFreshAssistant();
    expect(confirms()).toBe(2);
  });

  it('FR-017 S8-04 repeated confirm taps make one report', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    const button = top().getByRole('button', { name: ai.review.confirm });
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    expect(await top().findByTestId('route-report')).toBeTruthy();
    expect(confirms()).toBe(1);
  });

  it('FR-017 S8-04 reopening the confirmed draft offers only its report; Back is a fresh assistant', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    await confirmReport();
    await back();
    await act(async () =>
      router.push({ pathname: '/ai-draft/[draftId]', params: { draftId: DRAFT_ID } }),
    );
    expect(top().getByText(ai.review.alreadyConfirmed)).toBeTruthy();
    expect(top().queryByRole('button', { name: ai.review.confirm })).toBeNull();
    await back();
    await expectFreshAssistant();
    expect(confirms()).toBe(1);
  });
});

describe('FR-016 S8-04 drafts that are not confirmed', () => {
  it('FR-017 a failed confirm keeps the draft: it is still offered on the assistant', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.confirm).mockRejectedValueOnce(apiError(0, 'network_error'));
    await fireEvent.press(top().getByRole('button', { name: ai.review.confirm }));
    expect(await top().findByText(errorsAr.network_error)).toBeTruthy();
    await back();

    expect(top().getByRole('button', { name: ai.card.review })).toBeTruthy();
    expect(top().getByTestId('ai-bubble-user')).toBeTruthy();
    // Q11: still one draft per visit.
    expect(top().getByPlaceholderText(ai.assistant.placeholder).props.editable).toBe(false);
  });

  it('FR-016 a draft saved but not confirmed ("edited") is still offered', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.confirm).mockRejectedValueOnce(apiError(500, 'internal_error'));
    await fireEvent.changeText(top().getByLabelText(ai.review.description), 'وصف معدّل');
    await fireEvent.press(top().getByRole('button', { name: ai.review.confirm }));
    expect(await top().findByText(errorsAr.internal_error)).toBeTruthy();
    expect(server.status).toBe('edited');
    await back();
    expect(top().getByRole('button', { name: ai.card.review })).toBeTruthy();
  });

  it('FR-016 S8-G8 an expired draft (404 on confirm) is not offered again on Back', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.confirm).mockRejectedValueOnce(apiError(404, 'not_found'));
    jest.mocked(aiDraftsApi.get).mockRejectedValue(apiError(404, 'not_found'));
    await fireEvent.press(top().getByRole('button', { name: ai.review.confirm }));
    expect(await top().findByText(ai.review.expired)).toBeTruthy();
    await back();
    await expectFreshAssistant();
  });

  it('FR-016 S8-G8 "Back to the assistant" from an expired draft opens a fresh assistant', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.confirm).mockRejectedValueOnce(apiError(404, 'not_found'));
    jest.mocked(aiDraftsApi.get).mockRejectedValue(apiError(404, 'not_found'));
    await fireEvent.press(top().getByRole('button', { name: ai.review.confirm }));
    await fireEvent.press(await top().findByRole('button', { name: ai.review.backToAssistant }));
    await expectFreshAssistant();
  });

  it('FR-016 a discarded draft goes home; the next visit is a fresh assistant', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    await fireEvent.press(top().getByRole('button', { name: ai.review.discard }));
    await pressAlert(ai.review.discardConfirm);
    expect(await top().findByTestId('route-home')).toBeTruthy();
    await act(async () => router.push('/ai-draft'));
    await expectFreshAssistant();
  });

  it('FR-016 a draft cancelled elsewhere (409 on confirm) is not offered again on Back', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    server = { ...server, status: 'cancelled' };
    await fireEvent.press(top().getByRole('button', { name: ai.review.confirm }));
    expect(await top().findByText(ai.review.alreadyCancelled)).toBeTruthy();
    await back();
    await expectFreshAssistant();
  });
});

describe('NFR-020 S8-01 the manual fallback on a real stack', () => {
  it('NFR-020 FR-013 Back from the manual form is home; the assistant works again on the next visit', async () => {
    jest
      .mocked(aiDraftsApi.createFromText)
      .mockRejectedValueOnce(apiError(503, 'ai_component_unavailable'));
    await openAssistant();
    await sendText();
    expect(await top().findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(currentRoute()?.params).toEqual({ fallback: 'ai', description: TEXT });
    expect(screen.getAllByTestId('stack-below')).toHaveLength(1);

    await back();
    expect(currentRoute()?.pathname).toBe('/');
    await act(async () => router.push('/ai-draft'));
    await expectFreshAssistant();
    await sendText();
    expect(await top().findByTestId('ai-draft-card')).toBeTruthy();
    expect(log.filter((call) => call.includes('/me/reports'))).toEqual([]);
  });

  it('NFR-020 FR-014 a voice 503 opens the empty manual form over a usable assistant', async () => {
    jest
      .mocked(aiDraftsApi.createFromAudio)
      .mockRejectedValueOnce(apiError(503, 'ai_component_unavailable'));
    await openAssistant();
    await fireEvent.press(top().getByRole('button', { name: ai.assistant.voice }));
    await fireEvent.press(await top().findByRole('button', { name: ai.voice.stop }));
    expect(await top().findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    // No transcript exists, so none is shown or carried.
    expect(currentRoute()).toEqual({ pathname: '/reports/new', params: { fallback: 'ai' } });
    await back();
    await expectFreshAssistant();
  });
});

describe('FR-014 Q15 the "Stop sending?" dialog outlives the upload', () => {
  /** Sends a recording, opens the dialog with Back, then lets the caller settle the upload. */
  async function openLeaveDialog() {
    let settle: { resolve: (d: AiDraft) => void; reject: (e: unknown) => void } | undefined;
    jest.mocked(aiDraftsApi.createFromAudio).mockReturnValueOnce(
      new Promise((resolve, reject) => {
        settle = { resolve, reject };
      }),
    );
    await openAssistant();
    await fireEvent.press(top().getByRole('button', { name: ai.assistant.voice }));
    await fireEvent.press(await top().findByRole('button', { name: ai.voice.stop }));
    await waitFor(() => expect(settle).toBeDefined());
    await fireEvent.press(top().getByTestId('back-arrow-right'));
    expect(alerts[alerts.length - 1]?.title).toBe(ai.voice.leaveTitle);
    return settle!;
  }

  it('FR-014 Q15 the draft arrived meanwhile: "leave" does not throw the citizen off the assistant', async () => {
    const upload = await openLeaveDialog();
    await act(async () => upload.resolve(draft({ input_mode: 'voice', input_text: TRANSCRIPT })));
    expect(await top().findByTestId('ai-draft-card')).toBeTruthy();
    await pressAlert(ai.voice.leaveConfirm);
    expect(currentRoute()?.pathname).toBe('/ai-draft');
    expect(top().getByTestId('ai-draft-card')).toBeTruthy();
  });

  it('NFR-020 Q15 the 503 arrived meanwhile: "leave" does not close the manual form', async () => {
    const upload = await openLeaveDialog();
    await act(async () => upload.reject(apiError(503, 'ai_component_unavailable')));
    expect(await top().findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    await pressAlert(ai.voice.leaveConfirm);
    expect(currentRoute()?.pathname).toBe('/reports/new');
  });
});
