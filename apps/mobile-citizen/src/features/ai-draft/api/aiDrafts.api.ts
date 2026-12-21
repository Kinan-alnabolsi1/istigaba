// AI draft endpoints (openapi.yaml tag "AI-Assisted Reporting": createAiDraftFromText,
// createAiDraftFromAudio, getAiDraft, updateAiDraft, cancelAiDraft, confirmAiDraft). A draft is not a
// report: only `confirm` creates one, and only after the citizen presses the confirm button (H5).
// Only the description text or the recording crosses this boundary; no user identity (H3, NFR-014).
// Errors reject with the shared client's normalized ApiError (503 `ai_component_unavailable`: see
// `isAiUnavailable` in ../errors.ts).
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';
import { VOICE_NOTE_EXTENSION, VOICE_NOTE_MIME_TYPE } from '../../../services/audio';

export type AiDraft = Schema<'AiDraft'>;
export type UpdateAiDraftRequest = Schema<'UpdateAiDraftRequest'>;
export type ConfirmAiDraftRequest = Schema<'ConfirmAiDraftRequest'>;
export type ConfirmAiDraftResponse = Schema<'ConfirmAiDraftResponse'>;
type CreateAiTextDraftRequest = Schema<'CreateAiTextDraftRequest'>;

/**
 * Client timeouts for the AI pipeline (S8-G5, Contract Notes §S8): text 30 s, audio 90 s, confirm
 * 15 s (server deadlines 15 s and 60 s). A timeout is a failure: a create is never replayed
 * automatically, and a draft the server may have created is never shown (it expires).
 */
export const AI_TEXT_DRAFT_TIMEOUT_MS = 30_000;
export const AI_AUDIO_DRAFT_TIMEOUT_MS = 90_000;
export const AI_CONFIRM_TIMEOUT_MS = 15_000;

/** The multipart part name and file name of the recording (`CreateAiAudioDraftRequest.audio`). */
const AUDIO_PART = 'audio';
const AUDIO_FILE_NAME = `voice.${VOICE_NOTE_EXTENSION}`;

export interface AiDraftRequestOptions {
  /** Aborts the request, e.g. when the citizen leaves the screen while it is pending. */
  signal?: AbortSignal;
}

/** `signal` only when given: the client config does not accept an explicit `undefined`. */
const withSignal = (options: AiDraftRequestOptions) =>
  options.signal ? { signal: options.signal } : {};

export interface AiAudioDraftOptions extends AiDraftRequestOptions {
  /** Upload progress in whole percent; called only when the total size is known. */
  onProgress?: (percent: number) => void;
}

/** A finished local recording made by `services/audio` (AAC in MPEG-4, `.m4a`). */
export interface AiDraftRecording {
  uri: string;
}

export const aiDraftsApi = {
  /**
   * POST /me/ai-drafts/text → 201 draft (`pending_review`). Sends `input_text` only: `is_anonymous` is
   * optional in the contract (default false) and is chosen on review with `update` (S8 plan §10).
   */
  createFromText(inputText: string, options: AiDraftRequestOptions = {}): Promise<AiDraft> {
    // The generated type marks the defaulted `is_anonymous` as required; the contract does not
    // (`required: [input_text]`), so the body is sent without it.
    const body = { input_text: inputText } as CreateAiTextDraftRequest;
    return api.request('post', '/me/ai-drafts/text', {
      body,
      config: { timeout: AI_TEXT_DRAFT_TIMEOUT_MS, ...withSignal(options) },
    });
  },

  /**
   * POST /me/ai-drafts/audio (multipart) → 201 draft (`input_mode: voice`, transcript in `input_text`).
   * One part, `audio`, streamed from the recorder's file URI (no copy, no base64). `is_anonymous` is
   * not sent (multipart encoding unconfirmed, S8-G7); it is set on review with `update`.
   *
   * This call never deletes the file: the shared client may re-read it for its one replay after a
   * 401 refresh, so the caller deletes it only after this promise settles (H2, S8 plan §6.3 D6).
   */
  async createFromAudio(
    recording: AiDraftRecording,
    options: AiAudioDraftOptions = {},
  ): Promise<AiDraft> {
    const form = new FormData();
    // React Native's FormData takes a { uri, name, type } file descriptor instead of a Blob.
    form.append(AUDIO_PART, {
      uri: recording.uri,
      name: AUDIO_FILE_NAME,
      type: VOICE_NOTE_MIME_TYPE,
    } as unknown as Blob);
    const { onProgress } = options;
    const response = await api.http.post<AiDraft>('/me/ai-drafts/audio', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: AI_AUDIO_DRAFT_TIMEOUT_MS,
      ...withSignal(options),
      onUploadProgress: (event) => {
        if (onProgress && event.total) onProgress(Math.round((event.loaded * 100) / event.total));
      },
    });
    return response.data;
  },

  /** GET /me/ai-drafts/{draftId} → 200 draft; 404 when it is not the caller's or was purged. */
  get(draftId: string): Promise<AiDraft> {
    return api.request('get', '/me/ai-drafts/{draftId}', { path: { draftId } });
  },

  /**
   * PATCH /me/ai-drafts/{draftId} with the changed fields → 200 draft (`edited`). The contract needs
   * at least one field (422 otherwise); 409 for a confirmed or cancelled draft.
   */
  update(draftId: string, changes: UpdateAiDraftRequest): Promise<AiDraft> {
    return api.request('patch', '/me/ai-drafts/{draftId}', {
      path: { draftId },
      body: changes,
    });
  },

  /** POST /me/ai-drafts/{draftId}/cancel (no body) → 200 draft (`cancelled`, idempotent); 409 if confirmed. */
  cancel(draftId: string): Promise<AiDraft> {
    return api.request('post', '/me/ai-drafts/{draftId}/cancel', { path: { draftId } });
  },

  /**
   * POST /me/ai-drafts/{draftId}/confirm → 201 `{ draft, report }`, or 200 with the same body when the
   * draft was already confirmed (nothing new is created). The request body is required by the
   * contract, so `{}` is sent when there is no device location (S8-G9).
   */
  confirm(draftId: string, request: ConfirmAiDraftRequest = {}): Promise<ConfirmAiDraftResponse> {
    const body: ConfirmAiDraftRequest = request.location ? { location: request.location } : {};
    return api.request('post', '/me/ai-drafts/{draftId}/confirm', {
      path: { draftId },
      body,
      config: { timeout: AI_CONFIRM_TIMEOUT_MS },
    });
  },
};
