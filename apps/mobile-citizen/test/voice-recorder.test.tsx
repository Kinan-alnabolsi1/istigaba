// S3 P6 (T9): the voice note recorder in services/audio (FR-007, D-24, plan §E). expo-audio and
// expo-file-system are mocked (test/setup.ts); the test drives the recorder and the native status
// events, and checks that every path that does not attach the note deletes its file.
import { act, renderHook } from '@testing-library/react-native';
import * as Audio from 'expo-audio';
import { File } from 'expo-file-system';
import { AppState, type AppStateStatus } from 'react-native';
import {
  deleteRecording,
  getMicrophonePermission,
  getUndeletedRecordings,
  retryUndeletedRecordings,
  requestMicrophonePermission,
  useVoiceRecorder,
  type VoiceRecording,
} from '../src/services/audio';

interface MockRecorder {
  uri: string | null;
  prepareToRecordAsync: jest.Mock;
  record: jest.Mock;
  stop: jest.Mock;
  getStatus: jest.Mock;
}
interface MockFile {
  existing: Set<string>;
  sizes: Map<string, number>;
  deleted: string[];
}

interface MockPlayer {
  isLoaded: boolean;
  duration: number;
  addListener: jest.Mock;
  remove: jest.Mock;
}

const audioMock = jest.requireMock('expo-audio') as {
  __recorder: MockRecorder;
  __statusListener: { current: ((status: unknown) => void) | null };
  __player: MockPlayer;
  __playbackListener: { current: ((status: unknown) => void) | null };
};
const recorder = audioMock.__recorder;
const player = audioMock.__player;
const files = File as unknown as MockFile;

const URI = 'file:///cache/recording-1.m4a';

let appStateListeners: ((state: AppStateStatus) => void)[] = [];

function resetRecorder({ durationMs = 18_000, size = 300_000 } = {}) {
  recorder.uri = null;
  recorder.prepareToRecordAsync.mockReset().mockImplementation(async () => {
    recorder.uri = URI;
    files.existing.add(URI);
    files.sizes.set(URI, size);
  });
  recorder.record.mockReset();
  recorder.stop.mockReset().mockResolvedValue(undefined);
  recorder.getStatus.mockReset().mockReturnValue({
    canRecord: true,
    isRecording: true,
    durationMillis: durationMs,
    mediaServicesDidReset: false,
    url: URI,
  });
  jest.mocked(Audio.setAudioModeAsync).mockClear();
  player.isLoaded = true;
  player.duration = 0;
  player.remove.mockClear();
  jest.mocked(Audio.createAudioPlayer).mockClear();
}

beforeEach(() => {
  jest.restoreAllMocks();
  files.existing.clear();
  files.sizes.clear();
  files.deleted.length = 0;
  retryUndeletedRecordings();
  resetRecorder();
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.push(fn);
    return {
      remove: () => (appStateListeners = appStateListeners.filter((l) => l !== fn)),
    } as never;
  });
});

afterEach(() => {
  jest.useRealTimers();
});

async function setup(maxMs = 60_000) {
  const onRecorded = jest.fn<void, [VoiceRecording, string]>();
  const onFailed = jest.fn();
  const hook = await renderHook(() => useVoiceRecorder({ maxMs, onRecorded, onFailed }));
  return { ...hook, onRecorded, onFailed };
}

describe('FR-007 voice note recorder (services/audio)', () => {
  it('FR-007 records m4a with the recorder capped at 60 seconds and attaches it on stop', async () => {
    const { result, onRecorded, onFailed } = await setup();

    await act(() => result.current.start());

    expect(Audio.useAudioRecorder).toHaveBeenCalledWith(
      Audio.RecordingPresets.HIGH_QUALITY,
      expect.any(Function),
    );
    expect(Audio.setAudioModeAsync).toHaveBeenCalledWith({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    expect(recorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
    expect(recorder.record).toHaveBeenCalledWith({ forDuration: 60 });
    expect(result.current.phase).toBe('recording');

    await act(() => result.current.stop());

    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(onRecorded).toHaveBeenCalledWith(
      { uri: URI, size: 300_000, durationMs: 18_000 },
      'user',
    );
    expect(onFailed).not.toHaveBeenCalled();
    expect(Audio.setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false });
    expect(result.current.phase).toBe('idle');
    expect(files.deleted).toEqual([]);
  });

  it('FR-007 the recorder stops itself at the cap it is given (59 s) and keeps the note', async () => {
    jest.useFakeTimers();
    resetRecorder({ durationMs: 59_000 });
    const { result, onRecorded } = await setup(59_000);
    await act(() => result.current.start());

    expect(recorder.record).toHaveBeenCalledWith({ forDuration: 59 });
    await act(() => jest.advanceTimersByTimeAsync(58_999));
    expect(onRecorded).not.toHaveBeenCalled();
    expect(recorder.stop).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTimeAsync(1));

    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(onRecorded).toHaveBeenCalledWith(
      expect.objectContaining({ durationMs: 59_000 }),
      'limit',
    );
  });

  it('FR-007 the duration comes from the finalized file, read after the native stop', async () => {
    // The recorder's timer says 59 s; the written file is 60.4 s. The file wins, unrounded.
    resetRecorder({ durationMs: 59_000 });
    player.duration = 60.4;
    const order: string[] = [];
    recorder.stop.mockImplementation(async () => void order.push('stop'));
    jest.mocked(Audio.createAudioPlayer).mockImplementationOnce((source) => {
      order.push(`read ${String(source)}`);
      return player as never;
    });
    const { result, onRecorded } = await setup(59_000);
    await act(() => result.current.start());

    await act(() => result.current.stop());

    expect(order).toEqual(['stop', `read ${URI}`]);
    expect(onRecorded).toHaveBeenCalledWith(
      { uri: URI, size: 300_000, durationMs: 60_400 },
      'user',
    );
    expect(player.remove).toHaveBeenCalledTimes(1);
  });

  it('FR-007 the file duration is taken once the player reports it loaded', async () => {
    player.isLoaded = false;
    const { result, onRecorded } = await setup(59_000);
    await act(() => result.current.start());

    let stopping: Promise<void> = Promise.resolve();
    await act(async () => {
      stopping = result.current.stop();
    });
    expect(onRecorded).not.toHaveBeenCalled();
    await act(async () => {
      audioMock.__playbackListener.current?.({ isLoaded: true, duration: 59.999 });
      await stopping;
    });

    expect(onRecorded).toHaveBeenCalledWith(
      expect.objectContaining({ durationMs: 59.999 * 1000 }),
      'user',
    );
    expect(player.remove).toHaveBeenCalledTimes(1);
  });

  it('FR-007 an unreadable file duration falls back to the recorder measurement', async () => {
    jest.mocked(Audio.createAudioPlayer).mockImplementationOnce(() => {
      throw new Error('no player');
    });
    const { result, onRecorded } = await setup(59_000);
    await act(() => result.current.start());

    await act(() => result.current.stop());

    expect(onRecorded).toHaveBeenCalledWith(
      expect.objectContaining({ durationMs: 18_000 }),
      'user',
    );
  });

  it('FR-007 a file that never loads falls back to the recorder measurement after a timeout', async () => {
    jest.useFakeTimers();
    player.isLoaded = false;
    const { result, onRecorded } = await setup(59_000);
    await act(() => result.current.start());

    await act(async () => {
      void result.current.stop();
    });
    expect(onRecorded).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTimeAsync(3_000));

    expect(onRecorded).toHaveBeenCalledWith(
      expect.objectContaining({ durationMs: 18_000 }),
      'user',
    );
    expect(player.remove).toHaveBeenCalledTimes(1);
  });

  it('FR-007 unmounting while the file duration is read deletes the file and attaches nothing', async () => {
    player.isLoaded = false;
    const { result, unmount, onRecorded } = await setup(59_000);
    await act(() => result.current.start());
    let stopping: Promise<void> = Promise.resolve();
    await act(async () => {
      stopping = result.current.stop();
    });

    await act(async () => unmount());
    await act(async () => {
      audioMock.__playbackListener.current?.({ isLoaded: true, duration: 20 });
      await stopping;
    });

    expect(onRecorded).not.toHaveBeenCalled();
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
  });

  it('FR-007 cancel stops the recording and deletes its file', async () => {
    const { result, onRecorded } = await setup();
    await act(() => result.current.start());

    await act(() => result.current.cancel());

    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
    expect(onRecorded).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });

  it('FR-007 cancel while the recorder is still preparing never starts it and deletes the file', async () => {
    let prepared: () => void = () => {};
    recorder.prepareToRecordAsync.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          recorder.uri = URI;
          files.existing.add(URI);
          prepared = resolve;
        }),
    );
    const { result, onRecorded } = await setup();
    let starting: Promise<void> = Promise.resolve();
    // The callback returns before `start` settles: preparing stays pending until `prepared()`.
    await act(async () => {
      starting = result.current.start();
    });

    await act(() => result.current.cancel());
    await act(async () => {
      prepared();
      await starting;
    });

    expect(recorder.record).not.toHaveBeenCalled();
    expect(files.deleted).toContain(URI);
    expect(files.existing.has(URI)).toBe(false);
    expect(onRecorded).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });

  it('FR-007 a recorder that cannot start reports a failure and leaves no file', async () => {
    recorder.prepareToRecordAsync.mockImplementation(async () => {
      recorder.uri = URI;
      files.existing.add(URI);
      throw new Error('busy');
    });
    const { result, onRecorded, onFailed } = await setup();

    await act(() => result.current.start());

    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onRecorded).not.toHaveBeenCalled();
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
    expect(result.current.phase).toBe('idle');
  });

  it('FR-007 a native recording error reports a failure and deletes the file', async () => {
    const { result, onRecorded, onFailed } = await setup();
    await act(() => result.current.start());

    await act(async () =>
      audioMock.__statusListener.current?.({
        id: 'recorder-1',
        isFinished: true,
        hasError: true,
        error: 'interrupted',
        url: null,
      }),
    );

    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onRecorded).not.toHaveBeenCalled();
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
  });

  it('FR-007 a recording the system stops (call, interruption) is kept', async () => {
    const { result, onRecorded } = await setup();
    await act(() => result.current.start());

    await act(async () =>
      audioMock.__statusListener.current?.({
        id: 'recorder-1',
        isFinished: true,
        hasError: false,
        error: null,
        url: URI,
      }),
    );

    expect(onRecorded).toHaveBeenCalledWith(expect.objectContaining({ uri: URI }), 'interrupted');
  });

  it('FR-007 leaving the app while recording stops and keeps the note (no background recording)', async () => {
    const { result, onRecorded } = await setup();
    await act(() => result.current.start());

    await act(async () => appStateListeners.forEach((listener) => listener('background')));

    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(onRecorded).toHaveBeenCalledWith(expect.objectContaining({ uri: URI }), 'interrupted');
  });

  it('FR-007 an empty recording is not attached and its file is deleted', async () => {
    resetRecorder({ size: 0 });
    const { result, onRecorded, onFailed } = await setup();
    await act(() => result.current.start());

    await act(() => result.current.stop());

    expect(onRecorded).not.toHaveBeenCalled();
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
  });

  it('FR-007 unmounting while recording stops the recorder and deletes the file', async () => {
    const { result, unmount, onRecorded } = await setup();
    await act(() => result.current.start());

    await act(async () => unmount());

    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('FR-007 deleteRecording removes the file and ignores one that is already gone', () => {
    files.existing.add(URI);
    deleteRecording(URI);
    deleteRecording(URI);
    expect(files.deleted).toEqual([URI]);
    expect(files.existing.has(URI)).toBe(false);
  });

  it('FR-007 microphone permission states: granted, undetermined, denied, blocked', async () => {
    const response = (status: string, canAskAgain = true) =>
      ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValueOnce(response('granted'));
    expect(await getMicrophonePermission()).toBe('granted');
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValueOnce(response('undetermined'));
    expect(await getMicrophonePermission()).toBe('undetermined');
    jest.mocked(Audio.requestRecordingPermissionsAsync).mockResolvedValueOnce(response('denied'));
    expect(await requestMicrophonePermission()).toBe('denied');
    jest
      .mocked(Audio.requestRecordingPermissionsAsync)
      .mockResolvedValueOnce(response('denied', false));
    expect(await requestMicrophonePermission()).toBe('blocked');
  });
});

// S8 P3: the recorder's own deletions (AI voice points D1, D3, D4) use deleteRecordingChecked and
// pass its result on, so the AI flow never claims a deletion it does not have (S8 plan §6.4).
describe('FR-018 H2 checked deletions inside the recorder (S8 P3)', () => {
  const failDeletes = () =>
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });

  it('FR-018 H2 D1 cancel resolves with the checked result: true when the file is gone', async () => {
    const { result } = await setup();
    await act(() => result.current.start());

    let deleted: boolean | null = null;
    await act(async () => {
      deleted = await result.current.cancel();
    });

    expect(deleted).toBe(true);
    expect(files.existing.has(URI)).toBe(false);
    expect(getUndeletedRecordings()).toEqual([]);
  });

  it('FR-018 H2 D1 cancel resolves false when the delete fails, and the file stays listed', async () => {
    const { result } = await setup();
    await act(() => result.current.start());
    failDeletes();

    let deleted: boolean | null = null;
    await act(async () => {
      deleted = await result.current.cancel();
    });

    expect(deleted).toBe(false);
    expect(files.existing.has(URI)).toBe(true);
    expect(getUndeletedRecordings()).toEqual([URI]);
  });

  it('FR-018 H2 D4 onFailed receives the checked result of the failed recording delete', async () => {
    recorder.prepareToRecordAsync.mockImplementation(async () => {
      recorder.uri = URI;
      files.existing.add(URI);
      throw new Error('busy');
    });
    const { result, onFailed } = await setup();

    await act(() => result.current.start());

    expect(onFailed).toHaveBeenCalledWith(true);
  });

  it('FR-018 H2 D4 an empty recording reports false to onFailed when its delete fails', async () => {
    resetRecorder({ size: 0 });
    const { result, onFailed } = await setup();
    await act(() => result.current.start());
    failDeletes();

    await act(() => result.current.stop());

    expect(onFailed).toHaveBeenCalledWith(false);
    expect(getUndeletedRecordings()).toEqual([URI]);
  });

  it('FR-018 H2 D3 unmounting while recording uses the checked delete: a failed delete is listed', async () => {
    const { result, unmount } = await setup();
    await act(() => result.current.start());
    failDeletes();

    await act(async () => unmount());

    expect(files.existing.has(URI)).toBe(true);
    expect(getUndeletedRecordings()).toEqual([URI]);
  });
});

// Huawei follow-up H7: the counter restarted during a recording. What the native recorder does here is
// taken from expo-audio 57 (its duration falls to 0 as soon as it has stopped).
describe('FR-007 FR-014 H7 the counter never runs backwards during a recording', () => {
  const polled = (durationMillis: number) =>
    jest
      .mocked(Audio.useAudioRecorderState)
      .mockReturnValue({ isRecording: true, durationMillis, canRecord: true } as never);
  const finished = { id: 'recorder-1', isFinished: true, hasError: false, error: null, url: URI };

  afterEach(() => polled(0));

  it('FR-014 it stays while the note is being stopped and its file is read', async () => {
    player.isLoaded = false;
    const { result, rerender, onRecorded } = await setup(59_000);
    await act(() => result.current.start());
    polled(17_800);
    await rerender(undefined);
    expect(result.current.elapsedMs).toBe(17_800);

    let stopping: Promise<void> = Promise.resolve();
    await act(async () => {
      stopping = result.current.stop();
    });
    polled(0);
    await rerender(undefined);

    expect(result.current.phase).toBe('stopping');
    expect(result.current.elapsedMs).toBe(18_000);
    await act(async () => {
      audioMock.__playbackListener.current?.({ isLoaded: true, duration: 18 });
      await stopping;
    });
    expect(onRecorded).toHaveBeenCalledTimes(1);
  });

  it('FR-014 the native cap resets the recorder before its event arrives: the last seconds stay', async () => {
    const { result, rerender, onRecorded } = await setup(59_000);
    await act(() => result.current.start());
    polled(58_900);
    await rerender(undefined);
    polled(0);
    await rerender(undefined);
    expect(result.current.phase).toBe('recording');
    expect(result.current.elapsedMs).toBe(58_900);

    await act(async () => audioMock.__statusListener.current?.(finished));
    expect(onRecorded).toHaveBeenCalledTimes(1);
  });

  it('FR-014 a new recording starts from zero again', async () => {
    const { result, rerender } = await setup(59_000);
    await act(() => result.current.start());
    polled(20_000);
    await rerender(undefined);
    await act(() => result.current.stop());
    polled(0);
    await act(() => result.current.start());
    expect(result.current.phase).toBe('recording');
    expect(result.current.elapsedMs).toBe(0);
  });

  it('FR-007 a double tap on start prepares and records once', async () => {
    const { result } = await setup(59_000);
    await act(async () => {
      await Promise.all([result.current.start(), result.current.start()]);
    });
    expect(recorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
    expect(recorder.record).toHaveBeenCalledTimes(1);
  });

  it('FR-007 stop, the cap and leaving the app at the same moment hand over one note', async () => {
    const { result, onRecorded, onFailed } = await setup(59_000);
    await act(() => result.current.start());
    await act(async () => {
      const stopping = result.current.stop();
      void result.current.stop();
      audioMock.__statusListener.current?.(finished);
      appStateListeners.forEach((listener) => listener('background'));
      await stopping;
    });
    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(onRecorded).toHaveBeenCalledTimes(1);
    expect(onRecorded).toHaveBeenCalledWith(expect.anything(), 'user');
    expect(onFailed).not.toHaveBeenCalled();
  });
});
