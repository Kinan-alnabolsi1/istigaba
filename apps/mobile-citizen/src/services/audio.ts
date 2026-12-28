// Voice note recording (expo-audio) and guaranteed deletion of the local file (S3 plan §E, D-24).
// The recorder writes AAC in an MPEG-4 container (.m4a, `audio/mp4`), stops itself at the cap and
// never records in the background. Every path that does not hand the file to the caller (cancel,
// failure, unmount) deletes it; once handed over, the caller deletes it with `deleteRecording`.
import { AppState, type AppStateStatus } from 'react-native';
import {
  createAudioPlayer,
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type AudioPlayer,
  type PermissionResponse,
  type RecordingStatus,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** `blocked` = denied and the OS will not ask again; only the device settings can change it. */
export type MicrophonePermission = 'granted' | 'undetermined' | 'denied' | 'blocked';

function toPermission(response: PermissionResponse): MicrophonePermission {
  if (response.granted) return 'granted';
  if (response.status === 'undetermined') return 'undetermined';
  return response.canAskAgain ? 'denied' : 'blocked';
}

export async function getMicrophonePermission(): Promise<MicrophonePermission> {
  return toPermission(await getRecordingPermissionsAsync());
}

/** Shows the system prompt. Callers show the localized in-app explanation first (S3 Q2). */
export async function requestMicrophonePermission(): Promise<MicrophonePermission> {
  return toPermission(await requestRecordingPermissionsAsync());
}

/** HIGH_QUALITY is AAC in MPEG-4 on both platforms (~1 MB a minute, far below the 5 MB cap). */
const RECORDING_OPTIONS = RecordingPresets.HIGH_QUALITY;
export const VOICE_NOTE_MIME_TYPE = 'audio/mp4';
export const VOICE_NOTE_EXTENSION = 'm4a';

/**
 * Recordings whose deletion was not confirmed, kept in memory only (never persisted, never sent) so a
 * file that could not be deleted stays known and can be tried again (S8 plan §6.4).
 */
const undeletedRecordings = new Set<string>();

function isGone(uri: string): boolean {
  try {
    return !new File(uri).exists;
  } catch {
    return false;
  }
}

/**
 * Deletes a local recording and reports the outcome: true only when the file is confirmed gone
 * afterwards (a file that was already gone counts). False when the delete failed, the file is still
 * there, or the file system could not tell (also for an empty uri). Never throws. A false result is
 * never shown as "deleted"; the caller still drops the uri so the file is never sent, and the uri is
 * listed by `getUndeletedRecordings` until a later delete confirms it gone (S8 plan §6.4).
 */
export function deleteRecordingChecked(uri: string): boolean {
  if (!uri) return false;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // The outcome is decided by checking the file again below, not by the delete call.
  }
  const gone = isGone(uri);
  if (gone) undeletedRecordings.delete(uri);
  else undeletedRecordings.add(uri);
  return gone;
}

/** Recordings whose deletion was attempted and not confirmed (in memory, this app session only). */
export function getUndeletedRecordings(): string[] {
  return [...undeletedRecordings];
}

/** Tries again to delete every listed recording; returns the ones that are still not deleted. */
export function retryUndeletedRecordings(): string[] {
  for (const uri of [...undeletedRecordings]) deleteRecordingChecked(uri);
  return getUndeletedRecordings();
}

/** What the file system says about a recording right now (read again before an upload, S8 P3). */
export type RecordingFileState =
  { state: 'present'; size: number } | { state: 'missing' } | { state: 'unknown' };

export function readRecordingFile(uri: string): RecordingFileState {
  if (!uri) return { state: 'missing' };
  try {
    const file = new File(uri);
    if (!file.exists) return { state: 'missing' };
    const size = file.size;
    return Number.isFinite(size) && size >= 0 ? { state: 'present', size } : { state: 'unknown' };
  } catch {
    return { state: 'unknown' };
  }
}

/** Deletes a local recording; a file that is already gone is ignored (S3 callers ignore the result). */
export function deleteRecording(uri: string): void {
  // Nothing else can be done on failure: the file is in the app cache, which the OS clears.
  deleteRecordingChecked(uri);
}

function sizeOf(uri: string): number {
  try {
    const file = new File(uri);
    return file.exists ? file.size : 0;
  } catch {
    return 0;
  }
}

export interface VoiceRecording {
  uri: string;
  size: number;
  /** Read from the finalized file when the platform reports it; else the recorder's measurement. */
  durationMs: number;
}

/** How long to wait for a finished file to load before falling back to the recorder's measurement. */
const FILE_DURATION_TIMEOUT_MS = 3_000;

/**
 * Duration of a finalized local audio file in milliseconds, read from the file itself (not the
 * recorder's timer), unrounded; null when the platform cannot tell. The player only loads the file:
 * it never plays it, and it is released either way.
 */
export function readAudioFileDurationMs(
  uri: string,
  timeoutMs = FILE_DURATION_TIMEOUT_MS,
): Promise<number | null> {
  return new Promise((resolve) => {
    let player: AudioPlayer | null = null;
    let subscription: { remove: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const settle = (value: number | null) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        subscription?.remove();
        player?.remove();
      } catch {
        // Already released.
      }
      resolve(value);
    };
    const check = (isLoaded: boolean, seconds: number) => {
      if (!isLoaded) return;
      settle(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null);
    };
    try {
      player = createAudioPlayer(uri);
      subscription = player.addListener('playbackStatusUpdate', (status) =>
        check(status.isLoaded, status.duration),
      );
      timer = setTimeout(() => settle(null), timeoutMs);
      check(player.isLoaded, player.duration);
    } catch {
      settle(null);
    }
  });
}

/** `limit` = the cap was reached; `interrupted` = the system or leaving the app stopped it. */
export type VoiceStopReason = 'user' | 'limit' | 'interrupted';

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'stopping';

export interface VoiceRecorderOptions {
  maxMs: number;
  /** The caller now owns the file and must delete it when it is no longer needed. */
  onRecorded: (recording: VoiceRecording, reason: VoiceStopReason) => void;
  /**
   * The recording could not be made. Its file, if any, has been deleted with `deleteRecordingChecked`:
   * `deleted` is that result (null when there was no file).
   */
  onFailed: (deleted: boolean | null) => void;
}

/** A native stop within this margin of the cap counts as the cap being reached. */
const LIMIT_MARGIN_MS = 1_000;

async function resetAudioMode(): Promise<void> {
  try {
    await setAudioModeAsync({ allowsRecording: false });
  } catch {
    // The next recording sets the mode again.
  }
}

/**
 * One recording session. Mount it only while the recorder UI is open: the native recorder is
 * created on mount and released on unmount, and an unfinished recording is discarded.
 */
export function useVoiceRecorder({ maxMs, onRecorded, onFailed }: VoiceRecorderOptions) {
  const callbacks = useRef({ onRecorded, onFailed });
  useEffect(() => {
    callbacks.current = { onRecorded, onFailed };
  });

  const nativeStatus = useRef<(status: RecordingStatus) => void>(() => {});
  const recorder = useAudioRecorder(RECORDING_OPTIONS, (status) => nativeStatus.current(status));
  const state = useAudioRecorderState(recorder, 250);

  const [phase, setPhaseState] = useState<RecorderPhase>('idle');
  const phaseRef = useRef<RecorderPhase>('idle');
  const uriRef = useRef<string | null>(null);
  const startedAt = useRef(0);
  /** The longest time measured in this recording: what the counter shows until it is handed over. */
  const longestMs = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);

  const setPhase = useCallback((next: RecorderPhase) => {
    phaseRef.current = next;
    if (mounted.current) setPhaseState(next);
  }, []);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** Length so far, read before stopping (some platforms reset it on stop). */
  const measure = useCallback((): number => {
    const reported = (() => {
      try {
        return recorder.getStatus().durationMillis;
      } catch {
        return 0;
      }
    })();
    return reported > 0 ? reported : Date.now() - startedAt.current;
  }, [recorder]);

  const stopNative = useCallback(async () => {
    try {
      await recorder.stop();
    } catch {
      // Already stopped by the system or by the native cap.
    }
    await resetAudioMode();
  }, [recorder]);

  /** Deletes the unfinished file; true/false = the checked result, null = there was no file. */
  const discard = useCallback((): boolean | null => {
    const uri = uriRef.current;
    uriRef.current = null;
    return uri ? deleteRecordingChecked(uri) : null;
  }, []);

  const fail = useCallback(async () => {
    clearTimer();
    const was = phaseRef.current;
    setPhase('stopping');
    if (was === 'recording' || was === 'starting') await stopNative();
    const deleted = discard();
    setPhase('idle');
    if (mounted.current) callbacks.current.onFailed(deleted);
  }, [discard, setPhase, stopNative]);

  const finish = useCallback(
    async (reason: VoiceStopReason) => {
      if (phaseRef.current !== 'recording') return;
      clearTimer();
      setPhase('stopping');
      const measuredMs = measure();
      longestMs.current = Math.max(longestMs.current, measuredMs);
      await stopNative();
      const uri = recorder.uri ?? uriRef.current;
      if (uri) uriRef.current = uri;
      const size = uri ? sizeOf(uri) : 0;
      if (!uri || size === 0 || !mounted.current) {
        // Nothing usable, or the screen is gone and nobody would delete the file later.
        const deleted = discard();
        setPhase('idle');
        if (mounted.current) callbacks.current.onFailed(deleted);
        return;
      }
      // The finalized file is what gets uploaded and what the server measures (D-24, 60,000 ms
      // without rounding), so its own duration wins over the recorder's timer.
      // Read through a function: cancel and unmount change the phase while this awaits.
      const stillStopping = () => phaseRef.current === 'stopping';
      const fileMs = await readAudioFileDurationMs(uri);
      if (!mounted.current || !stillStopping()) {
        // Unmounted or cancelled while reading: whoever ended it has deleted the file, or we do.
        discard();
        return;
      }
      uriRef.current = null;
      setPhase('idle');
      callbacks.current.onRecorded({ uri, size, durationMs: fileMs ?? measuredMs }, reason);
    },
    [discard, measure, recorder, setPhase, stopNative],
  );

  nativeStatus.current = (status) => {
    if (phaseRef.current !== 'recording') return;
    if (status.hasError) void fail();
    else if (status.isFinished) {
      void finish(measure() >= maxMs - LIMIT_MARGIN_MS ? 'limit' : 'interrupted');
    }
  };

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;
    longestMs.current = 0;
    setPhase('starting');
    // A file from an earlier session of this recorder was handed over: never delete that one.
    const previousUri = recorder.uri;
    const newFile = () => (recorder.uri !== previousUri ? recorder.uri : null);
    // Read through a function: cancel and unmount change the phase while this awaits.
    const stillStarting = () => phaseRef.current === 'starting';
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      uriRef.current = newFile();
      if (!stillStarting()) {
        // Cancelled while preparing: never start, drop the prepared file.
        discard();
        await resetAudioMode();
        return;
      }
      // The native cap stops the recorder even if the JS timer below is late.
      recorder.record({ forDuration: maxMs / 1000 });
      startedAt.current = Date.now();
      setPhase('recording');
      timer.current = setTimeout(() => void finish('limit'), maxMs);
    } catch {
      uriRef.current ??= newFile();
      if (!stillStarting()) {
        // Cancelled or unmounted meanwhile: clean up without reporting a failure.
        discard();
        await resetAudioMode();
        return;
      }
      await fail();
    }
  }, [discard, fail, finish, maxMs, recorder, setPhase]);

  const stop = useCallback(() => finish('user'), [finish]);

  /**
   * Ends the recording without handing it over and deletes its file. Resolves with the checked
   * deletion result, or null when there was no file yet (while starting, `start` deletes the prepared
   * file after its pending step).
   */
  const cancel = useCallback(async (): Promise<boolean | null> => {
    clearTimer();
    const was = phaseRef.current;
    setPhase('idle');
    if (was === 'recording' || was === 'stopping') await stopNative();
    // While starting, `start` sees the phase change and cleans up after its pending step.
    return was !== 'starting' ? discard() : null;
  }, [discard, setPhase, stopNative]);

  // No background recording (app.json): leaving the app ends the note and keeps what was recorded.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next !== 'active' && phaseRef.current === 'recording') void finish('interrupted');
    });
    return () => sub.remove();
  }, [finish]);

  // A layout cleanup runs before useAudioRecorder releases the native recorder in its passive one.
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimer();
      const was = phaseRef.current;
      phaseRef.current = 'idle';
      if (was === 'starting') return; // `start` discards after its pending step
      const uri = uriRef.current;
      uriRef.current = null;
      let stopping: Promise<void> = Promise.resolve();
      if (was === 'recording') {
        try {
          stopping = recorder.stop();
        } catch {
          stopping = Promise.resolve();
        }
      }
      void stopping
        .catch(() => {})
        .finally(() => {
          // Checked delete: a file that stays is listed by getUndeletedRecordings (S8 plan §6.4).
          if (uri) deleteRecordingChecked(uri);
          if (was === 'recording') void resetAudioMode();
        });
    };
  }, [recorder]);

  // The native recorder reports 0 as soon as it has stopped, which can be before its event arrives and
  // while the finished file is still read. The counter keeps the last time instead of starting over.
  if (phase === 'recording') {
    longestMs.current = Math.max(longestMs.current, state.durationMillis);
  }

  return {
    phase,
    /** Elapsed time while recording (polled from the native recorder) and while stopping. */
    elapsedMs: phase === 'recording' || phase === 'stopping' ? longestMs.current : 0,
    start,
    stop,
    cancel,
  };
}
