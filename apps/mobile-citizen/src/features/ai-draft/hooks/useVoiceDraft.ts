// The AI voice message flow (FR-014, FR-018, NFR-019; S8 plan §5.2, §6.3, §11). It owns the local
// recording from the moment the recorder hands it over until it is deleted, and nothing else keeps a
// copy (no state store, no storage, no cache: only the draft JSON is cached).
//
// Deletion points, each with `deleteRecordingChecked` (its result is awaited and never reported as a
// success it is not; a file that stays is listed by `getUndeletedRecordings` and tried again when the
// screen closes):
// - D1 trash while recording → `recorder.cancel()` (services/audio deletes after the native stop);
// - D2 trash on a finished, unsent recording → here;
// - D3 screen left: while recording, services/audio on unmount; a finished, unsent file here; during
//   the upload the request is aborted and D6 deletes it after the call settled;
// - D4 recorder failure / empty file → services/audio (`onFailed` gets the result);
// - D5 refused by the limits and D6 upload settled → `submitVoiceDraft`.
// The file is handed to `submitVoiceDraft` exactly once (ownership moves with it), so two paths never
// delete or send the same file.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteRecordingChecked,
  retryUndeletedRecordings,
  useVoiceRecorder,
  type VoiceRecording,
  type VoiceStopReason,
} from '../../../services/audio';
import { useMicrophoneAccess } from '../../reports';
import type { AiDraft } from '../api/aiDrafts.api';
import { describeAiDraftError, type AiDraftFailure } from '../errors';
import { submitVoiceDraft, VOICE_DRAFT_LIMITS, type VoiceRefusal } from '../voice-draft';
import { aiDraftKeys } from './useAiDraft';

export type VoiceDraftStep =
  /** Asking for the microphone (before the first recording). */
  | { name: 'permission' }
  /** Microphone access is off: message and settings link, no recorder. */
  | { name: 'blocked' }
  /** Starting, recording or stopping: see `recorderPhase`. */
  | { name: 'recording' }
  /** A recording ended by leaving the app waits for Send or Delete (Q5). */
  | { name: 'ready' }
  /** Uploading (`progress` < 100) or waiting for the transcript and extraction. */
  | { name: 'sending'; progress: number | null }
  | { name: 'refused'; reason: VoiceRefusal }
  | { name: 'failed'; failure: AiDraftFailure }
  /** The recorder could not make a usable file. */
  | { name: 'recordFailed' };

export type VoiceNotice = 'limit' | 'interrupted' | null;

export function useVoiceDraft({
  onCreated,
  onLeave,
  onUnavailable,
}: {
  /** The draft is in the TanStack cache; the file is already deleted (D6). */
  onCreated: (draft: AiDraft) => void;
  /** Back to the assistant (permission dismissed, or the recording was deleted). */
  onLeave: () => void;
  /**
   * 503 `ai_component_unavailable` (P5): the file is already deleted (D6) and no transcript exists,
   * so the screen opens the manual form empty (S8 plan §13.2 point 4).
   */
  onUnavailable?: () => void;
}) {
  const queryClient = useQueryClient();
  const microphone = useMicrophoneAccess();
  const [step, setStep] = useState<VoiceDraftStep>({ name: 'permission' });
  const [notice, setNotice] = useState<VoiceNotice>(null);
  const [durationMs, setDurationMs] = useState(0);
  /** The finished recording this hook owns (handed over by the recorder, not yet sent or deleted). */
  const held = useRef<VoiceRecording | null>(null);
  const sending = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const callbacks = useRef({ onCreated, onLeave, onUnavailable });
  useEffect(() => {
    callbacks.current = { onCreated, onLeave, onUnavailable };
  });

  const update = useCallback((next: VoiceDraftStep) => {
    if (mounted.current) setStep(next);
  }, []);

  const send = useCallback(async () => {
    const recording = held.current;
    if (!recording || sending.current) return;
    // Ownership moves to the pipeline: it deletes the file on every path (D5, D6).
    held.current = null;
    sending.current = true;
    const abort = new AbortController();
    controller.current = abort;
    update({ name: 'sending', progress: null });
    const result = await submitVoiceDraft(recording, {
      signal: abort.signal,
      onProgress: (progress) => update({ name: 'sending', progress }),
    });
    sending.current = false;
    if (controller.current === abort) controller.current = null;
    // Left or abandoned meanwhile: the file is deleted, nothing else to do.
    if (!mounted.current || abort.signal.aborted) return;
    if (result.kind === 'created') {
      queryClient.setQueryData(aiDraftKeys.detail(result.draft.id), result.draft);
      callbacks.current.onCreated(result.draft);
    } else if (result.kind === 'refused') {
      update({ name: 'refused', reason: result.reason });
    } else {
      const failure = describeAiDraftError(result.error, 'audio');
      update({ name: 'failed', failure });
      if (failure.unavailable) callbacks.current.onUnavailable?.();
    }
  }, [queryClient, update]);

  const recorder = useVoiceRecorder({
    maxMs: VOICE_DRAFT_LIMITS.autoStopMs,
    onRecorded: (recording: VoiceRecording, reason: VoiceStopReason) => {
      held.current = recording;
      setDurationMs(recording.durationMs);
      if (reason === 'interrupted') {
        // Q5: not sent automatically; the screen offers Send or Delete.
        setNotice('interrupted');
        update({ name: 'ready' });
        return;
      }
      // Stop (user) or the 59 s cap: stop also sends (design 10 caption).
      setNotice(reason === 'limit' ? 'limit' : null);
      void send();
    },
    // D4: services/audio already deleted the file with deleteRecordingChecked.
    onFailed: () => update({ name: 'recordFailed' }),
  });

  const record = useCallback(async () => {
    if (sending.current || held.current) return;
    setNotice(null);
    setDurationMs(0);
    update({ name: 'recording' });
    await recorder.start();
  }, [recorder, update]);

  /** Trash: deletes the recording (D1 or D2) and returns to the assistant (Q4). */
  const discard = useCallback(async () => {
    if (sending.current) return;
    if (recorder.phase !== 'idle') await recorder.cancel(); // D1
    const recording = held.current;
    held.current = null;
    if (recording) deleteRecordingChecked(recording.uri); // D2
    callbacks.current.onLeave();
  }, [recorder]);

  /** Q15: abandons the wait. The request is aborted; D6 deletes the file once it settled. */
  const abandon = useCallback(() => {
    controller.current?.abort();
  }, []);

  // Q3: recording starts as soon as the screen opens, after the microphone permission.
  const startedOnce = useRef(false);
  useEffect(() => {
    if (startedOnce.current) return;
    startedOnce.current = true;
    void (async () => {
      const access = await microphone.request();
      if (!mounted.current) return;
      if (access === 'granted') await record();
      else if (access === 'blocked') update({ name: 'blocked' });
      else callbacks.current.onLeave();
    })();
  }, [microphone, record, update]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // D3 during the upload: abort; submitVoiceDraft deletes the file after the call settled.
      controller.current?.abort();
      // D3 with a finished, unsent recording.
      const recording = held.current;
      held.current = null;
      if (recording) deleteRecordingChecked(recording.uri);
      // A delete that failed earlier in this flow is tried once more.
      retryUndeletedRecordings();
    };
  }, []);

  const elapsedMs = recorder.phase === 'recording' ? recorder.elapsedMs : durationMs;

  return {
    step,
    notice,
    recorderPhase: recorder.phase,
    elapsedMs,
    isSending: step.name === 'sending',
    record,
    stop: recorder.stop,
    send,
    discard,
    abandon,
  };
}
