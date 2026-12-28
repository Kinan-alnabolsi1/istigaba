// S8 P5 full flows against the Prism mock of docs/api/openapi.yaml (FR-013..FR-018, FR-009, NFR-014,
// NFR-020, NFR-022). The real screens run in one provider through the in-memory router of
// ./ai-flow-router; the API module is unchanged and its client points at Prism (real HTTP through
// Node's axios build, as in real-api.ui.test.tsx). Opt-in: start `pnpm mock:api`, then
//   PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen exec jest ai-flow.prism
//
// What this proves: each request the flows send (methods, paths, JSON bodies, the multipart `audio`
// part) passes Prism's contract validation, the documented answers (201/200, 422, 409, 503
// `ai_component_unavailable`) drive the screens as designed, and the order is PATCH → confirm.
// What it does not prove: anything about Laravel or the AI service (Real API Deferred, S8 plan §16).
// Prism's bodies are schema-generated placeholders (S8-G1), so only statuses, order and screen
// states are asserted, never placeholder values.
import type * as ApiClient from '@istigaba/api-client';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Alert, type AlertButton } from 'react-native';
import { FlowScreens } from './ai-flow-harness';
import { currentRoute, startAt } from './ai-flow-router';
import { files, resetRecorder, resetVoiceHarness } from './ai-voice-harness';
import { renderApp, resetAll, signInAs } from './fixtures';

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to Prism.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));
jest.mock('expo-router', () => require('./ai-flow-router').routerMock);

/** Per-request `Prefer: code=…` rules and the log of every answered request. Read lazily. */
const mockPrism = {
  rules: [] as { method: string; path: RegExp; prefer: string }[],
  log: [] as string[],
  /** The request in flight (the flows send one at a time; the normalized error has no config). */
  last: '',
};

jest.mock('../src/lib/api', () => {
  const actual = jest.requireActual<Record<string, unknown>>('../src/lib/api');
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  const api = create({
    baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
    getAccessToken: () => 'prism-token',
    refresh: () => Promise.reject(new Error('not used')),
    getLanguage: () => 'ar',
  });
  const entry = (method: string | undefined, url: string | undefined) =>
    `${(method ?? 'get').toUpperCase()} ${(url ?? '').replace(/[0-9a-f-]{36}/g, '{id}')}`;
  api.http.interceptors.request.use((config) => {
    const method = (config.method ?? 'get').toUpperCase();
    const rule = mockPrism.rules.find((r) => r.method === method && r.path.test(config.url ?? ''));
    if (rule) config.headers.set('Prefer', rule.prefer);
    mockPrism.last = entry(config.method, config.url);
    return config;
  });
  api.http.interceptors.response.use(
    (response) => {
      mockPrism.log.push(
        `${entry(response.config.method, response.config.url)} ${response.status}`,
      );
      return response;
    },
    (error: { status?: number }) => {
      mockPrism.log.push(`${mockPrism.last} ${error.status ?? 0}`);
      return Promise.reject(error);
    },
  );
  return { ...actual, api };
});

/**
 * The app appends React Native's `{ uri, name, type }` file descriptor; Node's axios needs a
 * spec-compliant FormData with Blob values. This stand-in turns the descriptor into a small
 * in-memory file (not audio, never written to disk), so the multipart request on the wire has the
 * app's part name, file name and MIME type.
 */
/** Node's `buffer.File` (the app's tsconfig has no Node types). */
type NodeFileConstructor = new (
  parts: Uint8Array[],
  name: string,
  options: { type: string },
) => Blob;

class DeviceFormData {
  private readonly parts: [string, unknown][] = [];
  readonly [Symbol.toStringTag] = 'FormData';
  append(name: string, value: unknown) {
    const file = value as { uri?: unknown; name?: string; type?: string };
    if (typeof value === 'object' && value !== null && typeof file.uri === 'string') {
      const { File: NodeFile } = jest.requireActual<{ File: NodeFileConstructor }>('buffer');
      this.parts.push([
        name,
        new NodeFile([new Uint8Array(64)], file.name ?? 'file', { type: file.type ?? '' }),
      ]);
      return;
    }
    this.parts.push([name, String(value)]);
  }
  entries() {
    return this.parts[Symbol.iterator]();
  }
  [Symbol.iterator]() {
    return this.entries();
  }
}

const PRISM_URL = process.env.PRISM_URL;
const describeIfPrism = PRISM_URL ? describe : describe.skip;

const ai = resources.ar.mobile.aiDraft;
const sev = resources.ar.mobile.reports.severity;
const form = resources.ar.mobile.reports.form;
const errorsAr = resources.ar.errors;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);
const TEXT = 'في حريق بمطبخ بيت جيراننا بالمزة فيلات غربية، بناء 14 الطابق التالت';

let alerts: { title: string; buttons: AlertButton[] }[] = [];
const pressAlert = (label: string) =>
  act(async () => {
    alerts[alerts.length - 1]?.buttons.find((b) => b.text === label)?.onPress?.();
  });

const prefer = (method: string, path: RegExp, code: number) =>
  mockPrism.rules.push({ method, path, prefer: `code=${code}` });
const logged = (prefix: string) => mockPrism.log.filter((line) => line.startsWith(prefix));

describeIfPrism('Prism full flows: AI assistant (S8 P5)', () => {
  jest.setTimeout(30_000);
  const installedFormData = globalThis.FormData;
  beforeAll(() => {
    (globalThis as { FormData: unknown }).FormData = DeviceFormData;
  });
  afterAll(() => {
    (globalThis as { FormData: unknown }).FormData = installedFormData;
  });

  beforeEach(async () => {
    await resetAll();
    resetVoiceHarness();
    mockPrism.rules = [];
    mockPrism.log = [];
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
    // eslint-disable-next-line no-console
    if (process.env.PRISM_DEBUG) console.log(JSON.stringify(mockPrism.log));
    expect(files.existing.size).toBe(0);
  });

  async function openAssistant() {
    startAt('/ai-draft');
    await renderApp(<FlowScreens />);
    await screen.findByPlaceholderText(ai.assistant.placeholder);
  }
  async function sendText() {
    await fireEvent.changeText(screen.getByPlaceholderText(ai.assistant.placeholder), TEXT);
    await fireEvent.press(screen.getByRole('button', { name: ai.assistant.send }));
  }
  async function openReview() {
    await fireEvent.press(
      await screen.findByRole('button', { name: ai.card.review }, { timeout: 10_000 }),
    );
    await screen.findByRole('button', { name: ai.review.confirm });
  }
  const confirmButton = () => screen.getByRole('button', { name: ai.review.confirm });

  it('FR-013 FR-016 FR-017 scenario 1 (Prism): text → review → edit → PATCH 200 → confirm 201 with the device point', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    } as never);
    // 201 = a new report; scenario 2 takes Prism's default 200 (the idempotent replay, same body).
    prefer('POST', /\/confirm$/, 201);
    await openAssistant();
    await sendText();
    await openReview();
    expect(mockPrism.log).toEqual(['POST /me/ai-drafts/text 201']);

    await screen.findByText(new RegExp(ai.review.deviceLocation.split(' · ')[0] ?? ''));
    await fireEvent.press(screen.getByRole('radio', { name: sev.high }));
    await fireEvent.changeText(screen.getByLabelText(ai.review.description), 'دخان من النافذة');
    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('route-report', {}, { timeout: 10_000 })).toBeTruthy();
    expect(mockPrism.log).toEqual([
      'POST /me/ai-drafts/text 201',
      'PATCH /me/ai-drafts/{id} 200',
      'POST /me/ai-drafts/{id}/confirm 201',
    ]);
    expect(currentRoute()?.params.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('FR-014 FR-018 scenario 2 (Prism): a refused recording never reaches Prism; a valid one goes multipart 201 → review → PATCH → confirm', async () => {
    resetRecorder({ durationMs: 60_001 });
    await openAssistant();
    await fireEvent.press(screen.getByRole('button', { name: ai.assistant.voice }));
    await fireEvent.press(await screen.findByRole('button', { name: ai.voice.stop }));
    expect(await screen.findByText(fill(ai.voice.tooLong, { max: 60 }))).toBeTruthy();
    expect(mockPrism.log).toEqual([]);

    resetRecorder({ durationMs: 14_000 });
    await fireEvent.press(screen.getByRole('button', { name: ai.voice.retry }));
    await fireEvent.press(await screen.findByRole('button', { name: ai.voice.stop }));
    await openReview();
    expect(mockPrism.log).toEqual(['POST /me/ai-drafts/audio 201']);
    expect(files.existing.size).toBe(0);

    await fireEvent.press(screen.getByRole('radio', { name: sev.critical }));
    await fireEvent.press(confirmButton());

    expect(await screen.findByTestId('route-report', {}, { timeout: 10_000 })).toBeTruthy();
    expect(mockPrism.log).toEqual([
      'POST /me/ai-drafts/audio 201',
      'PATCH /me/ai-drafts/{id} 200',
      'POST /me/ai-drafts/{id}/confirm 200',
    ]);
  });

  it('FR-016 scenario 3 (Prism): Back asks, "Keep editing" sends nothing, "Discard draft" → cancel 200 → home', async () => {
    await openAssistant();
    await sendText();
    await openReview();

    await fireEvent.press(screen.getByTestId('back-arrow-right'));
    await pressAlert(ai.review.discardKeep);
    expect(logged('POST /me/ai-drafts/{id}/cancel')).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: ai.review.discard }));
    await pressAlert(ai.review.discardConfirm);

    expect(await screen.findByTestId('route-home', {}, { timeout: 10_000 })).toBeTruthy();
    expect(logged('POST /me/ai-drafts/{id}/cancel')).toEqual([
      'POST /me/ai-drafts/{id}/cancel 200',
    ]);
    expect(logged('POST /me/ai-drafts/{id}/confirm')).toEqual([]);
  });

  it('NFR-020 scenario 4 (Prism): 503 ai_component_unavailable → manual form with the text, nothing sent', async () => {
    prefer('POST', /\/me\/ai-drafts\/text$/, 503);
    await openAssistant();
    await sendText();

    expect(
      await screen.findByText(errorsAr.ai_component_unavailable, {}, { timeout: 10_000 }),
    ).toBeTruthy();
    expect(currentRoute()).toEqual({
      pathname: '/reports/new',
      params: { fallback: 'ai', description: TEXT },
    });
    // Prism returns the contract's report-type example («حريق»).
    await fireEvent.press(await screen.findByRole('radio', { name: 'حريق' }, { timeout: 10_000 }));
    await fireEvent.press(screen.getByRole('button', { name: form.continue }));
    expect(screen.getByLabelText(form.incidentDescription).props.value).toBe(TEXT);
    expect(mockPrism.log).toEqual(['POST /me/ai-drafts/text 503', 'GET /report-types 200']);
  });

  it('FR-016 scenario 5 (Prism): PATCH 422 → no confirm request, the edits stay', async () => {
    prefer('PATCH', /\/me\/ai-drafts\/[^/]+$/, 422);
    await openAssistant();
    await sendText();
    await openReview();
    await fireEvent.changeText(screen.getByLabelText(ai.review.description), 'وصف معدّل');
    await fireEvent.press(confirmButton());

    await waitFor(() => expect(logged('PATCH')).toEqual(['PATCH /me/ai-drafts/{id} 422']), {
      timeout: 10_000,
    });
    // The contract example names the description: its message is under the field, its name above Confirm.
    expect(
      await screen.findByText('The description must not be longer than 4000 characters.'),
    ).toBeTruthy();
    expect(
      screen.getByText(ai.review.needsFix.replace('{{fields}}', ai.review.description)),
    ).toBeTruthy();
    expect(logged('POST /me/ai-drafts/{id}/confirm')).toEqual([]);
    expect(screen.getByLabelText(ai.review.description).props.value).toBe('وصف معدّل');
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');
  });

  it('FR-017 scenario 6a (Prism): confirm 409 → no success, the draft is reloaded and stays reviewable', async () => {
    prefer('POST', /\/confirm$/, 409);
    await openAssistant();
    await sendText();
    await openReview();
    await fireEvent.press(confirmButton());

    expect(
      await screen.findByText(errorsAr.invalid_state_transition, {}, { timeout: 10_000 }),
    ).toBeTruthy();
    await waitFor(() => expect(logged('GET /me/ai-drafts/{id}')).toHaveLength(1));
    expect(alerts.map((a) => a.title)).not.toContain(ai.review.sent);
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');
    expect(screen.queryByTestId('route-report')).toBeNull();
  });

  it('FR-016 scenario 6b (Prism): cancel 409 → the citizen stays on the review screen', async () => {
    prefer('POST', /\/cancel$/, 409);
    await openAssistant();
    await sendText();
    await openReview();
    await fireEvent.press(screen.getByRole('button', { name: ai.review.discard }));
    await pressAlert(ai.review.discardConfirm);

    expect(
      await screen.findByText(errorsAr.invalid_state_transition, {}, { timeout: 10_000 }),
    ).toBeTruthy();
    expect(logged('POST /me/ai-drafts/{id}/cancel')).toEqual([
      'POST /me/ai-drafts/{id}/cancel 409',
    ]);
    expect(currentRoute()?.pathname).toBe('/ai-draft/[draftId]');
  });
});
