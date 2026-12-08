// The voice draft pipeline (FR-014, FR-018, H2; S8 plan §5.2, §6). Pure: no React.
// 1. Right before the request the finalized file is checked again: it still exists, its size is read
//    from the file system now (not taken from the recorder), it is not empty and ≤ 5 MB, and its
//    duration is known and ≤ 60,000 ms (strict, never rounded). The recorder's MIME is fixed (m4a).
// 2. A refused file is deleted at once and never sent (D5).
// 3. A valid file is sent with `createFromAudio`; it is deleted only after the call settled (success,
//    error, timeout or abort), never while the shared client may still read it for its one replay
//    after a 401 refresh (D6).
// Every deletion uses `deleteRecordingChecked` and its result is returned: `deleted: false` is never
// reported as a deletion, and the file stays listed by `getUndeletedRecordings`.
import {
  deleteRecordingChecked,
  readRecordingFile,
  VOICE_NOTE_MIME_TYPE,
  type VoiceRecording,
} from '../../services/audio';
import { ATTACHMENT_LIMITS, VOICE_NOTE_AUTO_STOP_MS } from '../reports';
import { aiDraftsApi, type AiAudioDraftOptions, type AiDraft } from './api/aiDrafts.api';

/**
 * The owner's S8 audio rule (plan §6.1), taken from the D-24 voice-note limits instead of repeating
 * the numbers. `maxBytes` is 5 MB counted as 5 × 1024 × 1024 = 5,242,880 bytes, as for attachments.
 * The contract does not document limits for this operation yet (S8-G2): the server stays authoritative.
 */
export const VOICE_DRAFT_LIMITS = {
  autoStopMs: VOICE_NOTE_AUTO_STOP_MS,
  maxDurationMs: ATTACHMENT_LIMITS.audio.maxDurationMs,
  maxBytes: ATTACHMENT_LIMITS.audio.maxBytes,
  mimeType: VOICE_NOTE_MIME_TYPE,
} as const;

/** Why a finished recording is not sent. */
export type VoiceRefusal = 'missing' | 'unreadable' | 'empty' | 'tooLong' | 'tooLarge';

/** Checks the finished recording against the limits, reading the file system now. */
export function checkVoiceDraftFile(recording: VoiceRecording): VoiceRefusal | null {
  const file = readRecordingFile(recording.uri);
  if (file.state === 'missing') return 'missing';
  if (file.state === 'unknown') return 'unreadable';
  if (file.size <= 0) return 'empty';
  if (file.size > VOICE_DRAFT_LIMITS.maxBytes) return 'tooLarge';
  const { durationMs } = recording;
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 'unreadable';
  if (durationMs > VOICE_DRAFT_LIMITS.maxDurationMs) return 'tooLong';
  return null;
}

export type VoiceDraftResult =
  | { kind: 'refused'; reason: VoiceRefusal; deleted: boolean }
  | { kind: 'created'; draft: AiDraft; deleted: boolean }
  | { kind: 'failed'; error: unknown; deleted: boolean };

/**
 * Checks, sends and deletes one finished recording. The caller hands the file over and must not
 * touch it afterwards: this function deletes it on every path and reports the checked result.
 */
export async function submitVoiceDraft(
  recording: VoiceRecording,
  options: AiAudioDraftOptions,
): Promise<VoiceDraftResult> {
  const refusal = checkVoiceDraftFile(recording);
  if (refusal) {
    // D5: refused by the limits, deleted before any request.
    return { kind: 'refused', reason: refusal, deleted: deleteRecordingChecked(recording.uri) };
  }
  let outcome: { kind: 'created'; draft: AiDraft } | { kind: 'failed'; error: unknown };
  try {
    outcome = {
      kind: 'created',
      draft: await aiDraftsApi.createFromAudio({ uri: recording.uri }, options),
    };
  } catch (error) {
    outcome = { kind: 'failed', error };
  }
  // D6: the call has settled, so nothing can read the file any more.
  return { ...outcome, deleted: deleteRecordingChecked(recording.uri) };
}
