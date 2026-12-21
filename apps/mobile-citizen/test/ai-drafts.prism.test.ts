/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// S8 P0 contract smoke test of the six AI draft calls against the Prism mock of docs/api/openapi.yaml.
// Opt-in: start `pnpm mock:api`, then PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen test ai-drafts.prism
//
// What this proves: the requests the feature's API module builds are accepted by the contract
// (method, path, body, multipart part) and the responses have the contract's shape and status codes.
// What it does not prove: anything about the real Laravel API or the AI service (Real API Deferred,
// S8 plan §16). Prism's bodies are schema-generated placeholders that contradict the draft lifecycle
// (S8-G1), so only shapes and codes are asserted, never values.
import type * as ApiClient from '@istigaba/api-client';
import { ApiError } from '@istigaba/api-client';
import { File } from 'expo-file-system';
import { aiDraftsApi, type AiDraft } from '../src/features/ai-draft/api/aiDrafts.api';
import { describeAiDraftError, isAiUnavailable } from '../src/features/ai-draft/errors';
import { submitVoiceDraft } from '../src/features/ai-draft/voice-draft';

// voice-draft reads the D-24 limits through the reports feature's public index, which also exports
// its screens; their router is not used here.
jest.mock('expo-router', () => ({ useRouter: jest.fn(), useLocalSearchParams: () => ({}) }));

const PRISM_URL = process.env.PRISM_URL;
const DRAFT_ID = '5e0c8f1a-2b3c-4d5e-8f60-718293a4b5c6';

// The `Prefer` header asks Prism for a documented response (e.g. `code=503`); set per test.
const prism = { prefer: null as string | null };

// The feature's API module runs unchanged; only the client points at Prism with a dummy bearer.
jest.mock('../src/lib/api', () => {
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  const api = create({
    baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
    getAccessToken: () => 'prism-token',
    refresh: () => Promise.reject(new Error('not used')),
    getLanguage: () => 'ar',
  });
  api.http.interceptors.request.use((config) => {
    if (prism.prefer) config.headers.set('Prefer', prism.prefer);
    return config;
  });
  return { api };
});

/**
 * React Native's FormData uploads a `{ uri, name, type }` descriptor as a file part; Node's needs a
 * Blob. test/setup.ts installs React Native's FormData globally (Node's Axios cannot send it), so
 * Node's own class is recovered from a Response and wrapped: the descriptor becomes a small
 * in-memory file (not real audio, never written to disk), and the multipart request on the wire
 * matches the one the app sends (part `audio`, file name and MIME type).
 */
async function deviceFormData(): Promise<typeof FormData> {
  const emptyMultipart = new Response('--b--\r\n', {
    headers: { 'Content-Type': 'multipart/form-data; boundary=b' },
  });
  const NodeFormData = (await emptyMultipart.formData()).constructor as typeof FormData;
  return class DeviceFormData extends NodeFormData {
    override append(name: string, value: unknown, fileName?: string): void {
      const file = value as { uri?: string; name?: string; type?: string };
      if (typeof value === 'object' && value !== null && typeof file.uri === 'string') {
        super.append(name, new Blob([new Uint8Array(64)], { type: file.type ?? '' }), file.name);
        return;
      }
      if (value instanceof Blob) super.append(name, value, fileName);
      else super.append(name, String(value));
    }
  };
}

function expectAiDraftShape(value: AiDraft) {
  expect(value).toEqual(
    expect.objectContaining({
      id: expect.any(String),
      input_mode: expect.stringMatching(/^(text|voice)$/),
      status: expect.stringMatching(/^(pending_review|edited|confirmed|cancelled)$/),
      is_anonymous: expect.any(Boolean),
      created_at: expect.any(String),
    }),
  );
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

const describeIfPrism = PRISM_URL ? describe : describe.skip;

describeIfPrism('Prism contract smoke: AI drafts (S8 P0)', () => {
  const installedFormData = globalThis.FormData;

  beforeAll(async () => {
    (globalThis as { FormData: unknown }).FormData = await deviceFormData();
  });
  afterAll(() => {
    (globalThis as { FormData: unknown }).FormData = installedFormData;
  });
  beforeEach(() => {
    prism.prefer = null;
  });

  it('FR-013 NFR-014 createAiDraftFromText accepts { input_text } and returns an AiDraft (201)', async () => {
    expectAiDraftShape(await aiDraftsApi.createFromText('حريق في مطبخ بيت الجيران بالمزة'));
  });

  it('FR-013 createAiDraftFromText: an empty input_text is refused with 422 (minLength 1)', async () => {
    const error = await rejection(aiDraftsApi.createFromText(''));
    expect(error.status).toBe(422);
  });

  it('FR-014 NFR-020 createAiDraftFromText: 503 is ai_component_unavailable (manual fallback)', async () => {
    prism.prefer = 'code=503';
    const error = await rejection(aiDraftsApi.createFromText('نص'));
    expect(error.status).toBe(503);
    expect(error.code).toBe('ai_component_unavailable');
    expect(isAiUnavailable(error)).toBe(true);
  });

  it('FR-014 NFR-014 createAiDraftFromAudio accepts the multipart part "audio" and returns an AiDraft (201)', async () => {
    expectAiDraftShape(
      await aiDraftsApi.createFromAudio({ uri: 'file:///cache/Audio/prism-smoke.m4a' }),
    );
  });

  it('FR-014 NFR-020 createAiDraftFromAudio: 503 is ai_component_unavailable (manual fallback)', async () => {
    prism.prefer = 'code=503';
    const error = await rejection(
      aiDraftsApi.createFromAudio({ uri: 'file:///cache/Audio/prism-smoke.m4a' }),
    );
    expect(isAiUnavailable(error)).toBe(true);
  });

  it('FR-016 getAiDraft returns an AiDraft (200)', async () => {
    expectAiDraftShape(await aiDraftsApi.get(DRAFT_ID));
  });

  it('FR-016 getAiDraft: 404 is documented and reaches the caller', async () => {
    prism.prefer = 'code=404';
    expect((await rejection(aiDraftsApi.get(DRAFT_ID))).status).toBe(404);
  });

  it('FR-016 FR-009 updateAiDraft accepts changed fields and returns an AiDraft (200)', async () => {
    expectAiDraftShape(
      await aiDraftsApi.update(DRAFT_ID, {
        extracted_type_id: 3,
        extracted_severity: 'high',
        extracted_location_text: 'المزة، فيلات غربية',
        extracted_description: 'حريق في مطبخ شقة سكنية',
        is_anonymous: true,
      }),
    );
  });

  it('FR-016 updateAiDraft: an empty object is refused with 422 (minProperties 1)', async () => {
    expect((await rejection(aiDraftsApi.update(DRAFT_ID, {}))).status).toBe(422);
  });

  it('FR-016 updateAiDraft: 409 is documented and reaches the caller', async () => {
    prism.prefer = 'code=409';
    const error = await rejection(aiDraftsApi.update(DRAFT_ID, { extracted_severity: 'low' }));
    expect(error.status).toBe(409);
  });

  it('FR-016 cancelAiDraft returns an AiDraft (200)', async () => {
    expectAiDraftShape(await aiDraftsApi.cancel(DRAFT_ID));
  });

  it('FR-017 confirmAiDraft accepts {} and returns { draft, report } (201)', async () => {
    const result = await aiDraftsApi.confirm(DRAFT_ID);
    expectAiDraftShape(result.draft);
    expect(result.report).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        status: expect.any(String),
        timeline: expect.any(Array),
        attachments: expect.any(Array),
      }),
    );
  });

  it('FR-017 confirmAiDraft accepts { location } with the device point', async () => {
    const result = await aiDraftsApi.confirm(DRAFT_ID, {
      location: { latitude: 33.5024, longitude: 36.2493 },
    });
    expectAiDraftShape(result.draft);
  });

  it('FR-015 FR-017 confirmAiDraft: 409 and 422 are documented and reach the caller', async () => {
    prism.prefer = 'code=409';
    expect((await rejection(aiDraftsApi.confirm(DRAFT_ID))).status).toBe(409);
    prism.prefer = 'code=422';
    expect((await rejection(aiDraftsApi.confirm(DRAFT_ID))).status).toBe(422);
  });

  it('NFR-011 confirmAiDraft: 429 is rate_limited', async () => {
    prism.prefer = 'code=429';
    const error = await rejection(aiDraftsApi.confirm(DRAFT_ID));
    expect(error.status).toBe(429);
    expect(error.code).toBe('rate_limited');
  });
});

// S8 P2/P3: the screens' own logic against Prism. The local recording is a mocked file
// (test/setup.ts); the request built from it goes to Prism as a real multipart part. As above, only
// shapes and codes are asserted; nothing here proves the real backend, transcription or extraction.
type MockFile = typeof File & { existing: Set<string>; sizes: Map<string, number> };
const files = File as MockFile;
const RECORDING = 'file:///cache/Audio/prism-voice-draft.m4a';

describeIfPrism('Prism: assistant text and voice flows (S8 P2/P3)', () => {
  const installedFormData = globalThis.FormData;
  beforeAll(async () => {
    (globalThis as { FormData: unknown }).FormData = await deviceFormData();
  });
  afterAll(() => {
    (globalThis as { FormData: unknown }).FormData = installedFormData;
  });
  beforeEach(() => {
    prism.prefer = null;
    files.existing.clear();
    files.sizes.clear();
  });

  const recorded = (size = 64, durationMs = 14_000) => {
    files.existing.add(RECORDING);
    files.sizes.set(RECORDING, size);
    return { uri: RECORDING, size, durationMs };
  };

  it('NFR-020 FR-013 a text 503 maps to the manual-fallback notice (unavailable)', async () => {
    prism.prefer = 'code=503';
    const failure = describeAiDraftError(
      await rejection(aiDraftsApi.createFromText('نص')),
      'input_text',
    );
    expect(failure).toEqual({
      unavailable: true,
      rateLimited: false,
      tooLong: false,
      message: { key: 'errors:ai_component_unavailable' },
    });
  });

  it('NFR-011 FR-013 a text 429 maps to a rate-limit message', async () => {
    prism.prefer = 'code=429';
    const failure = describeAiDraftError(
      await rejection(aiDraftsApi.createFromText('نص')),
      'input_text',
    );
    expect(failure.unavailable).toBe(false);
    // P5 Q14: a 429 offers the manual link; it is never the automatic fallback.
    expect(failure.rateLimited).toBe(true);
    expect(failure.message).toEqual(
      expect.objectContaining({ key: expect.stringMatching(/rate_?[lL]imited/) }),
    );
  });

  it('FR-014 FR-018 a valid recording is sent to Prism (201 AiDraft) and deleted after the call settled', async () => {
    const result = await submitVoiceDraft(recorded(), {});
    expect(result.kind).toBe('created');
    if (result.kind === 'created') expectAiDraftShape(result.draft);
    expect(result.deleted).toBe(true);
    expect(files.existing.has(RECORDING)).toBe(false);
  });

  it('NFR-020 FR-018 a voice 503 is ai_component_unavailable and the recording is still deleted', async () => {
    prism.prefer = 'code=503';
    const result = await submitVoiceDraft(recorded(), {});
    expect(result.kind).toBe('failed');
    if (result.kind === 'failed') expect(isAiUnavailable(result.error)).toBe(true);
    expect(result.deleted).toBe(true);
    expect(files.existing.has(RECORDING)).toBe(false);
  });

  it('FR-014 FR-018 a recording over 5 MB never reaches Prism and is deleted', async () => {
    const spy = jest.spyOn(aiDraftsApi, 'createFromAudio');
    const result = await submitVoiceDraft(recorded(5 * 1024 * 1024 + 1), {});
    expect(result).toEqual({ kind: 'refused', reason: 'tooLarge', deleted: true });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
