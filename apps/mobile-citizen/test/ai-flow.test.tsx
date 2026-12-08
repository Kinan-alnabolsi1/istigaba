// S8 P5 full flows across the real screens (FR-013..FR-018, FR-009, NFR-011, NFR-014, NFR-015,
// NFR-020, NFR-022; S8 plan §13.4). The screens run in one provider and one query cache and navigate
// through the in-memory router of ./ai-flow-router. The API module is replaced by a small stateful
// fake that follows the draft lifecycle of STATE_TRANSITIONS.md §3 (pending_review → edited →
// confirmed | cancelled). The same flows run against Prism in ai-flow.prism.test.tsx.
import { resources } from '@istigaba/i18n';
import type { Schema } from '@istigaba/api-types';
import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Alert, type AlertButton } from 'react-native';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { api } from '../src/lib/api';
import { FlowScreens } from './ai-flow-harness';
import { currentRoute, navCalls, startAt } from './ai-flow-router';
import { files, recorder, resetRecorder, resetVoiceHarness } from './ai-voice-harness';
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
const sev = resources.ar.mobile.reports.severity;
const form = resources.ar.mobile.reports.form;
const errorsAr = resources.ar.errors;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);
const TEXT = 'في حريق بمطبخ بيت جيراننا بالمزة فيلات غربية، بناء 14 الطابق التالت';
const TRANSCRIPT = 'في دخان كثيف طالع من شقة بالطابق التالت';

type AiDraft = Schema<'AiDraft'>;
const TYPES: Schema<'ReportType'>[] = [
  { id: 3, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
];

/** Every API call of the flow, in order. */
let log: string[] = [];
let server: AiDraft;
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
  server = draft();
  requests = jest.fn(async (method: string, path: string) => {
    log.push(`${method.toUpperCase()} ${path}`);
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(requests as never);
  jest.spyOn(aiDraftsApi, 'createFromText').mockImplementation(async (text) => {
    log.push('createFromText');
    server = draft({ input_text: text });
    return server;
  });
  jest.spyOn(aiDraftsApi, 'createFromAudio').mockImplementation(async () => {
    log.push('createFromAudio');
    server = draft({ input_mode: 'voice', input_text: TRANSCRIPT });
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
  // Zero-audio sweep (S8 exit criterion, mobile half): no recording is left after any flow.
  expect(files.existing.size).toBe(0);
});

async function openAssistant() {
  startAt('/ai-draft');
  await renderApp(<FlowScreens />);
  await screen.findByPlaceholderText(ai.assistant.placeholder);
}

async function sendText(text = TEXT) {
  await fireEvent.changeText(screen.getByPlaceholderText(ai.assistant.placeholder), text);
  await fireEvent.press(screen.getByRole('button', { name: ai.assistant.send }));
}

async function openReview() {
  await fireEvent.press(await screen.findByRole('button', { name: ai.card.review }));
  await screen.findByRole('button', { name: ai.review.confirm });
  expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');
}

const confirmButton = () => screen.getByRole('button', { name: ai.review.confirm });

describe('FR-013 FR-016 FR-017 scenario 1: text → review → edit → confirm', () => {
  it('FR-013 FR-015 FR-016 FR-017 H5 the report is created only by the confirm button, after the PATCH', async () => {
    await openAssistant();
    await sendText();

    expect(await screen.findByTestId('ai-draft-card')).toBeTruthy();
    expect(screen.getByTestId('ai-bubble-user')).toBeTruthy();
    await openReview();
    // Up to here: one create, no update, no confirm, no report (FR-017, H5).
    expect(log).toEqual(['createFromText']);

    await fireEvent.press(screen.getByRole('radio', { name: sev.high }));
    await fireEvent.changeText(screen.getByLabelText(ai.review.description), 'دخان من النافذة');
    await fireEvent(screen.getByTestId('review-anonymous-switch'), 'valueChange', true);
    expect(log).toEqual(['createFromText']);
    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('route-report')).toBeTruthy();
    expect(log).toEqual(['createFromText', 'update', 'confirm']);
    expect(aiDraftsApi.update).toHaveBeenCalledWith(DRAFT_ID, {
      extracted_severity: 'high',
      extracted_description: 'دخان من النافذة',
      is_anonymous: true,
    });
    expect(aiDraftsApi.confirm).toHaveBeenCalledWith(DRAFT_ID, {});
    expect(currentRoute()?.params.id).toBe(confirmedDraft().report.id);
    expect(navCalls.map((c) => c.action)).toEqual(['push', 'replace']);
    expect(server.status).toBe('confirmed');
  });
});

describe('FR-014 FR-018 scenario 2: voice → assistant → review → confirm', () => {
  it('FR-014 FR-018 NFR-015 limits refuse a 60,001 ms recording; a valid one becomes a confirmed report; no file remains', async () => {
    resetRecorder({ durationMs: 60_001 });
    await openAssistant();
    await fireEvent.press(screen.getByRole('button', { name: ai.assistant.voice }));
    await fireEvent.press(await screen.findByRole('button', { name: ai.voice.stop }));

    // Refused by the 60,000 ms limit: deleted, never sent (D5).
    expect(await screen.findByText(fill(ai.voice.tooLong, { max: 60 }))).toBeTruthy();
    expect(log).toEqual([]);
    expect(files.existing.size).toBe(0);

    resetRecorder({ durationMs: 14_000 });
    await fireEvent.press(screen.getByRole('button', { name: ai.voice.retry }));
    await fireEvent.press(await screen.findByRole('button', { name: ai.voice.stop }));

    // Q2: back on the assistant with the transcript and the extracted card. File deleted (D6).
    expect(await screen.findByTestId('ai-draft-card')).toBeTruthy();
    expect(screen.getByText(TRANSCRIPT)).toBeTruthy();
    expect(currentRoute()).toEqual({ pathname: '/ai-draft', params: { draftId: DRAFT_ID } });
    // resetRecorder() cleared the first call: one more recording after "Record again".
    expect(recorder.record).toHaveBeenCalledTimes(1);
    expect(files.existing.size).toBe(0);
    expect(files.deleted).toHaveLength(2);

    await openReview();
    expect(screen.getByText(ai.review.bannerVoice, { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: sev.medium }));
    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('route-report')).toBeTruthy();
    expect(log).toEqual(['createFromAudio', 'update', 'confirm']);
  });
});

describe('FR-016 scenario 3: discard the draft', () => {
  it('FR-016 Back asks; "Keep editing" keeps the draft; "Discard draft" cancels once and goes home', async () => {
    await openAssistant();
    await sendText();
    await openReview();

    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    expect(alerts[alerts.length - 1]?.title).toBe(ai.review.discardTitle);
    await pressAlert(ai.review.discardKeep);
    expect(log).toEqual(['createFromText']);
    expect(server.status).toBe('pending_review');
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');

    await fireEvent.press(screen.getByRole('button', { name: ai.review.discard }));
    await pressAlert(ai.review.discardConfirm);

    expect(await screen.findByTestId('route-home')).toBeTruthy();
    expect(log).toEqual(['createFromText', 'cancel']);
    expect(server.status).toBe('cancelled');
  });
});

describe('NFR-020 scenario 4: assistant unavailable → manual form', () => {
  it('NFR-020 FR-014 a 503 ai_component_unavailable opens the manual form with the text; nothing is sent', async () => {
    jest
      .spyOn(aiDraftsApi, 'createFromText')
      .mockRejectedValue(apiError(503, 'ai_component_unavailable'));
    await openAssistant();
    await sendText();

    expect(await screen.findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(screen.getByText(ai.fallback.textCarried)).toBeTruthy();
    expect(currentRoute()).toEqual({
      pathname: '/reports/new',
      params: { fallback: 'ai', description: TEXT },
    });
    await fireEvent.press(await screen.findByRole('radio', { name: 'حريق' }));
    await fireEvent.press(screen.getByRole('button', { name: form.continue }));

    expect(screen.getByLabelText(form.incidentDescription).props.value).toBe(TEXT);
    expect(log.filter((call) => call.includes('/me/reports'))).toEqual([]);
    expect(navCalls.map((c) => c.action)).toEqual(['replace']);
  });
});

describe('FR-016 scenario 5: the PATCH fails', () => {
  it('FR-016 FR-017 a failed PATCH never confirms; the edits stay; the retry saves then confirms', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.update).mockRejectedValueOnce(apiError(500, 'internal_error'));

    await fireEvent.changeText(screen.getByLabelText(ai.review.description), 'وصف معدّل');
    await fireEvent.press(confirmButton());

    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();
    expect(aiDraftsApi.confirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText(ai.review.description).props.value).toBe('وصف معدّل');
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');

    await fireEvent.press(confirmButton());
    expect(await screen.findByTestId('route-report')).toBeTruthy();
    // The failed PATCH (a one-off rejection, not logged by the fake) and the retried one.
    expect(aiDraftsApi.update).toHaveBeenCalledTimes(2);
    expect(log).toEqual(['createFromText', 'update', 'confirm']);
  });
});

describe('FR-016 FR-017 scenario 6: confirm or cancel fails', () => {
  it('FR-017 a failed confirm shows no success and the draft can still be confirmed', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.confirm).mockRejectedValueOnce(apiError(0, 'network_error'));

    await fireEvent.press(confirmButton());

    expect(await screen.findByText(errorsAr.network_error)).toBeTruthy();
    expect(alerts.map((a) => a.title)).not.toContain(ai.review.sent);
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');
    expect(server.status).toBe('pending_review');

    await fireEvent.press(confirmButton());
    expect(await screen.findByTestId('route-report')).toBeTruthy();
    expect(alerts.map((a) => a.title)).toContain(ai.review.sent);
  });

  it('FR-016 a failed cancel keeps the citizen on the editable draft', async () => {
    await openAssistant();
    await sendText();
    await openReview();
    jest.mocked(aiDraftsApi.cancel).mockRejectedValueOnce(apiError(500, 'internal_error'));

    await fireEvent.press(screen.getByRole('button', { name: ai.review.discard }));
    await pressAlert(ai.review.discardConfirm);

    expect(await screen.findByText(errorsAr.internal_error)).toBeTruthy();
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');
    expect(server.status).toBe('pending_review');
    expect(confirmButton().props.accessibilityState?.disabled).toBe(false);
  });
});
