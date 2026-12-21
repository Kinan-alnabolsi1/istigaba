// S8 P0: AI draft endpoints (openapi.yaml tag "AI-Assisted Reporting"). The shared Axios instance is
// spied on, so the exact method, URL, body, timeout and signal of each call are checked. Responses
// are contract-shaped fixtures (test/fixtures.tsx), never Prism's generated values (S8 plan §15).
import { ApiError } from '@istigaba/api-client';
import {
  AI_AUDIO_DRAFT_TIMEOUT_MS,
  AI_CONFIRM_TIMEOUT_MS,
  AI_TEXT_DRAFT_TIMEOUT_MS,
  aiDraftsApi,
} from '../src/features/ai-draft/api/aiDrafts.api';
import { isAiUnavailable } from '../src/features/ai-draft/errors';
import { api } from '../src/lib/api';
import { apiError, confirmedDraft, draft, DRAFT_ID } from './fixtures';

type RequestConfig = Parameters<typeof api.http.request>[0];
type PostConfig = Parameters<typeof api.http.post>[2];
let sent: RequestConfig[] = [];

function respond(status: number, data: unknown) {
  jest.spyOn(api.http, 'request').mockImplementation(async (config: RequestConfig) => {
    sent.push(config);
    return { data, status, statusText: String(status), headers: {}, config } as never;
  });
}

function fail(error: ApiError) {
  jest.spyOn(api.http, 'request').mockImplementation(async (config: RequestConfig) => {
    sent.push(config);
    throw error;
  });
}

/** The file parts of a React Native FormData (test/setup.ts installs RN's FormData). */
function partsOf(form: unknown): [string, unknown][] {
  return (form as { getParts: () => { fieldName: string }[] })
    .getParts()
    .map((part) => [part.fieldName, part]);
}

beforeEach(() => {
  sent = [];
  jest.restoreAllMocks();
});

describe('FR-013 POST /me/ai-drafts/text', () => {
  it('FR-013 NFR-014 sends only input_text and returns the draft (201)', async () => {
    const created = draft();
    respond(201, created);

    await expect(aiDraftsApi.createFromText('حريق في مطبخ الجيران')).resolves.toEqual(created);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('post');
    expect(sent[0]?.url).toBe('/me/ai-drafts/text');
    // No identity and no is_anonymous here: it is chosen on review (S8 plan §10, S8-G7).
    expect(sent[0]?.data).toEqual({ input_text: 'حريق في مطبخ الجيران' });
  });

  it('FR-013 NFR-003 uses the 30 s AI text timeout (S8-G5) and passes the abort signal', async () => {
    respond(201, draft());
    const controller = new AbortController();

    await aiDraftsApi.createFromText('نص', { signal: controller.signal });

    expect(sent[0]?.timeout).toBe(AI_TEXT_DRAFT_TIMEOUT_MS);
    expect(AI_TEXT_DRAFT_TIMEOUT_MS).toBe(30_000);
    expect(sent[0]?.signal).toBe(controller.signal);
  });

  it('FR-014 NFR-020 a 503 ai_component_unavailable rejects with the normalized error', async () => {
    fail(apiError(503, 'ai_component_unavailable'));

    const error = await aiDraftsApi.createFromText('نص').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(isAiUnavailable(error)).toBe(true);
  });
});

describe('FR-014 FR-018 POST /me/ai-drafts/audio', () => {
  it('FR-014 NFR-014 sends one multipart part "audio" with the m4a file descriptor and nothing else', async () => {
    const created = draft({ input_mode: 'voice' });
    const post = jest
      .spyOn(api.http, 'post')
      .mockResolvedValue({ data: created, status: 201 } as never);

    await expect(
      aiDraftsApi.createFromAudio({ uri: 'file:///cache/Audio/rec-1.m4a' }),
    ).resolves.toEqual(created);

    expect(post).toHaveBeenCalledTimes(1);
    const [url, form, config] = post.mock.calls[0] as [string, unknown, PostConfig];
    expect(url).toBe('/me/ai-drafts/audio');
    const parts = partsOf(form);
    expect(parts.map(([name]) => name)).toEqual(['audio']);
    expect(parts[0]?.[1]).toEqual(
      expect.objectContaining({
        uri: 'file:///cache/Audio/rec-1.m4a',
        name: 'voice.m4a',
        type: 'audio/mp4',
      }),
    );
    expect((config?.headers as Record<string, string>)['Content-Type']).toBe('multipart/form-data');
  });

  it('FR-014 NFR-003 uses the 90 s AI audio timeout (S8-G5), passes the signal and reports upload progress', async () => {
    const post = jest
      .spyOn(api.http, 'post')
      .mockResolvedValue({ data: draft({ input_mode: 'voice' }), status: 201 } as never);
    const controller = new AbortController();
    const onProgress = jest.fn();

    await aiDraftsApi.createFromAudio(
      { uri: 'file:///cache/Audio/rec-1.m4a' },
      { signal: controller.signal, onProgress },
    );

    const config = post.mock.calls[0]?.[2] as PostConfig;
    expect(config?.timeout).toBe(AI_AUDIO_DRAFT_TIMEOUT_MS);
    expect(AI_AUDIO_DRAFT_TIMEOUT_MS).toBe(90_000);
    expect(config?.signal).toBe(controller.signal);
    config?.onUploadProgress?.({ loaded: 50, total: 200, bytes: 50, lengthComputable: true });
    config?.onUploadProgress?.({ loaded: 10, bytes: 10, lengthComputable: false });
    expect(onProgress.mock.calls).toEqual([[25]]);
  });

  it('FR-018 the API layer never deletes the local file: the caller owns it until the call settles', async () => {
    const { File } = jest.requireMock<{ File: { existing: Set<string> } }>('expo-file-system');
    File.existing.add('file:///cache/Audio/rec-2.m4a');
    jest.spyOn(api.http, 'post').mockRejectedValue(apiError(503, 'ai_component_unavailable'));

    await expect(
      aiDraftsApi.createFromAudio({ uri: 'file:///cache/Audio/rec-2.m4a' }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(File.existing.has('file:///cache/Audio/rec-2.m4a')).toBe(true);
    File.existing.delete('file:///cache/Audio/rec-2.m4a');
  });
});

describe('FR-016 draft read, edit and cancel', () => {
  it('FR-016 GET /me/ai-drafts/{draftId} returns the draft', async () => {
    respond(200, draft());

    await expect(aiDraftsApi.get(DRAFT_ID)).resolves.toEqual(draft());

    expect(sent[0]?.method).toBe('get');
    expect(sent[0]?.url).toBe(`/me/ai-drafts/${DRAFT_ID}`);
  });

  it('FR-016 FR-009 PATCH /me/ai-drafts/{draftId} sends exactly the given changes', async () => {
    const edited = draft({ status: 'edited', is_anonymous: true, extracted_severity: 'high' });
    respond(200, edited);

    await expect(
      aiDraftsApi.update(DRAFT_ID, { extracted_severity: 'high', is_anonymous: true }),
    ).resolves.toEqual(edited);

    expect(sent[0]?.method).toBe('patch');
    expect(sent[0]?.url).toBe(`/me/ai-drafts/${DRAFT_ID}`);
    expect(sent[0]?.data).toEqual({ extracted_severity: 'high', is_anonymous: true });
  });

  it('FR-016 a 409 on a confirmed draft rejects with the normalized error', async () => {
    fail(apiError(409, 'invalid_state_transition'));

    await expect(aiDraftsApi.update(DRAFT_ID, { extracted_severity: 'low' })).rejects.toEqual(
      expect.objectContaining({ status: 409 }),
    );
  });

  it('FR-016 POST /me/ai-drafts/{draftId}/cancel sends no body and returns the cancelled draft', async () => {
    respond(200, draft({ status: 'cancelled' }));

    await expect(aiDraftsApi.cancel(DRAFT_ID)).resolves.toEqual(draft({ status: 'cancelled' }));

    expect(sent[0]?.method).toBe('post');
    expect(sent[0]?.url).toBe(`/me/ai-drafts/${DRAFT_ID}/cancel`);
    expect(sent[0]?.data).toBeUndefined();
  });

  it('FR-016 a draft id is encoded into the path', async () => {
    respond(200, draft());
    await aiDraftsApi.get('a/b');
    expect(sent[0]?.url).toBe('/me/ai-drafts/a%2Fb');
  });
});

describe('FR-017 POST /me/ai-drafts/{draftId}/confirm', () => {
  it('FR-017 always sends a JSON object: {} without a location (the body is required, S8-G9)', async () => {
    respond(201, confirmedDraft());

    await expect(aiDraftsApi.confirm(DRAFT_ID)).resolves.toEqual(confirmedDraft());

    expect(sent[0]?.method).toBe('post');
    expect(sent[0]?.url).toBe(`/me/ai-drafts/${DRAFT_ID}/confirm`);
    expect(sent[0]?.data).toEqual({});
  });

  it('FR-017 NFR-003 uses the 15 s confirm timeout (S8-G5)', async () => {
    respond(201, confirmedDraft());

    await aiDraftsApi.confirm(DRAFT_ID);

    expect(sent[0]?.timeout).toBe(AI_CONFIRM_TIMEOUT_MS);
    expect(AI_CONFIRM_TIMEOUT_MS).toBe(15_000);
  });

  it('FR-017 sends only the device location when one is given', async () => {
    respond(201, confirmedDraft());

    await aiDraftsApi.confirm(DRAFT_ID, { location: { latitude: 33.5024, longitude: 36.2493 } });

    expect(sent[0]?.data).toEqual({ location: { latitude: 33.5024, longitude: 36.2493 } });
  });

  it('FR-017 a replay of a confirmed draft (200) returns the same body', async () => {
    respond(200, confirmedDraft());
    await expect(aiDraftsApi.confirm(DRAFT_ID)).resolves.toEqual(confirmedDraft());
  });

  it('FR-015 FR-017 a 422 report_type_required rejects with the normalized error', async () => {
    fail(apiError(422, 'report_type_required'));
    await expect(aiDraftsApi.confirm(DRAFT_ID)).rejects.toEqual(
      expect.objectContaining({ status: 422, code: 'report_type_required' }),
    );
  });
});

describe('NFR-020 isAiUnavailable', () => {
  it('NFR-020 FR-014 is true only for 503 + ai_component_unavailable', () => {
    expect(isAiUnavailable(apiError(503, 'ai_component_unavailable'))).toBe(true);
    expect(isAiUnavailable(apiError(503, 'service_unavailable'))).toBe(false);
    expect(isAiUnavailable(apiError(500, 'ai_component_unavailable'))).toBe(false);
    expect(isAiUnavailable(apiError(500, 'internal_error'))).toBe(false);
    expect(isAiUnavailable(apiError(0, 'network_error'))).toBe(false);
    expect(isAiUnavailable(apiError(429, 'rate_limited'))).toBe(false);
    expect(isAiUnavailable(new Error('boom'))).toBe(false);
    expect(isAiUnavailable(undefined)).toBe(false);
  });
});
