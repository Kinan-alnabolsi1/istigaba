// Shared harness for the S8 P3 voice message screen suites (ai-voice, ai-voice-deletion). expo-audio
// and expo-file-system are the mocks from test/setup.ts; this file drives them: each prepare creates
// a new local file, the recorder reports its measured length, and AppState changes can be emitted.
import * as Audio from 'expo-audio';
import { File } from 'expo-file-system';
import { AppState, type AppStateStatus } from 'react-native';
import { retryUndeletedRecordings } from '../src/services/audio';

export interface MockRecorder {
  uri: string | null;
  prepareToRecordAsync: jest.Mock;
  record: jest.Mock;
  stop: jest.Mock;
  getStatus: jest.Mock;
}
export interface MockFiles {
  existing: Set<string>;
  sizes: Map<string, number>;
  deleted: string[];
}

const audioMock = jest.requireMock('expo-audio') as {
  __recorder: MockRecorder;
  __statusListener: { current: ((status: unknown) => void) | null };
  __player: { isLoaded: boolean; duration: number };
};
export const recorder = audioMock.__recorder;
export const statusListener = audioMock.__statusListener;
export const files = File as unknown as MockFiles;

let recordings = 0;
let lastUri = '';

/** The uri of the file the latest prepare created. */
export const currentUri = () => lastUri;

/** Each prepare creates a new local file, as the native recorder does. */
export function resetRecorder({
  durationMs = 14_000,
  size = 300_000,
  fileSeconds = 0,
}: { durationMs?: number; size?: number; fileSeconds?: number } = {}) {
  // fileSeconds: the finalized file's duration; 0 = unknown, so the recorder's measurement is used.
  audioMock.__player.isLoaded = true;
  audioMock.__player.duration = fileSeconds;
  recorder.uri = null;
  recorder.prepareToRecordAsync.mockReset().mockImplementation(async () => {
    recordings += 1;
    lastUri = `file:///cache/Audio/recording-ai-${recordings}.m4a`;
    recorder.uri = lastUri;
    files.existing.add(lastUri);
    files.sizes.set(lastUri, size);
  });
  recorder.record.mockReset();
  recorder.stop.mockReset().mockResolvedValue(undefined);
  recorder.getStatus.mockReset().mockReturnValue({
    canRecord: true,
    isRecording: true,
    durationMillis: durationMs,
    mediaServicesDidReset: false,
    url: null,
  });
}

export const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

let appStateListeners: ((state: AppStateStatus) => void)[] = [];

/** Sends the app to the background (or back), as the OS does. */
export function emitAppState(state: AppStateStatus) {
  for (const listener of [...appStateListeners]) listener(state);
}

export function resetVoiceHarness() {
  files.existing.clear();
  files.sizes.clear();
  files.deleted.length = 0;
  retryUndeletedRecordings();
  resetRecorder();
  jest.mocked(Audio.getRecordingPermissionsAsync).mockReset();
  jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Audio.requestRecordingPermissionsAsync).mockReset();
  jest.mocked(Audio.requestRecordingPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Audio.useAudioRecorderState).mockReturnValue({
    isRecording: false,
    durationMillis: 0,
    canRecord: true,
  } as never);
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.push(fn);
    return {
      remove: () => (appStateListeners = appStateListeners.filter((l) => l !== fn)),
    } as never;
  });
}

/** A promise the test settles by hand, to look at the screen while the request is pending. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
