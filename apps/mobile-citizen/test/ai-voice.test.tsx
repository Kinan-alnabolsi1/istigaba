// S8 P3: the voice message screen (FR-014, FR-018, NFR-014, NFR-019, NFR-020, NFR-022; design
// 10-voice-message). Recording starts after microphone permission (Q3), stops itself at 59,000 ms, and
// Stop sends the finalized file with `createFromAudio`; a 201 returns to the assistant with the draft
// id (Q2). Limits are checked on the finalized file right before the request. The recorder, the file
// system and the API module are mocked; Prism checks for the same operation are in ai-drafts.prism.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Audio from 'expo-audio';
import { Alert, Linking, type AlertButton } from 'react-native';
import { VoiceMessageScreen } from '../src/features/ai-draft';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, draft, DRAFT_ID, renderApp, resetAll, signInAs } from './fixtures';
import {
  currentUri,
  deferred,
  files,
  permission,
  recorder,
  resetRecorder,
  resetVoiceHarness,
} from './ai-voice-harness';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

const ar = resources.ar.mobile.aiDraft.voice;
const en = resources.en.mobile.aiDraft.voice;
const errorsAr = resources.ar.errors;
const perm = resources.ar.mobile.permissions;
const MB = 1024 * 1024;
const HIDDEN = { includeHiddenElements: true };
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

let create: jest.SpyInstance;

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  resetVoiceHarness();
  create = jest
    .spyOn(aiDraftsApi, 'createFromAudio')
    .mockResolvedValue(draft({ input_mode: 'voice', input_text: 'نص التسجيل' }));
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await signInAs('Citizen');
});

afterEach(() => {
  jest.useRealTimers();
});

/** Renders the screen and waits until the recorder is running (auto-start after permission, Q3). */
async function openRecording() {
  const view = await renderApp(<VoiceMessageScreen />);
  await screen.findByRole('button', { name: ar.stop });
  expect(recorder.record).toHaveBeenCalledTimes(1);
  return view;
}

const stop = () => fireEvent.press(screen.getByRole('button', { name: ar.stop }));

describe('FR-014 voice message screen (design 10)', () => {
  it('FR-014 NFR-019 Q3 recording starts after permission and shows the design copy in Arabic', async () => {
    jest.mocked(Audio.useAudioRecorderState).mockReturnValue({
      isRecording: true,
      durationMillis: 14_000,
      canRecord: true,
    } as never);
    await openRecording();

    expect(screen.getByRole('header', { name: ar.title })).toBeTruthy();
    expect(screen.getByText(ar.recording)).toBeTruthy();
    expect(screen.getByText('00:14', HIDDEN)).toBeTruthy();
    expect(screen.getByText(ar.hint)).toBeTruthy();
    expect(screen.getByText(ar.stopCaption)).toBeTruthy();
    expect(screen.getByRole('button', { name: ar.delete })).toBeTruthy();
    expect(screen.getByTestId('voice-privacy-note').props.accessibilityLabel).toBe(ar.privacy);
    expect(screen.getByTestId('back-arrow-right')).toBeTruthy();
    // The recorder is capped natively at 59 s (VOICE_NOTE_AUTO_STOP_MS) as well as by the JS timer.
    expect(recorder.record).toHaveBeenCalledWith({ forDuration: 59 });
  });

  it('FR-014 NFR-022 English copy, LTR back arrow; timer and waveform never mirror', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await renderApp(<VoiceMessageScreen />);

    expect(await screen.findByRole('button', { name: en.stop })).toBeTruthy();
    expect(screen.getByRole('header', { name: en.title })).toBeTruthy();
    expect(screen.getByText(en.hint)).toBeTruthy();
    expect(screen.getByText(en.stopCaption)).toBeTruthy();
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();
    expect(screen.getByTestId('voice-waveform', HIDDEN).props.style).toEqual(
      expect.objectContaining({ direction: 'ltr' }),
    );
    expect(screen.getByTestId('voice-timer', HIDDEN).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ writingDirection: 'ltr' })]),
    );
  });

  it('FR-014 the timer reads 00:59 at the cap (floored, never rounded up)', async () => {
    jest.mocked(Audio.useAudioRecorderState).mockReturnValue({
      isRecording: true,
      durationMillis: 59_999,
      canRecord: true,
    } as never);
    await openRecording();

    expect(screen.getByText('00:59', HIDDEN)).toBeTruthy();
  });

  it('FR-014 FR-018 Stop sends the finalized file once and returns to the assistant with the draft (Q2)', async () => {
    await openRecording();
    const uri = currentUri();

    await stop();

    await waitFor(() =>
      expect(mockRouter.dismissTo).toHaveBeenCalledWith({
        pathname: '/ai-draft',
        params: { draftId: DRAFT_ID },
      }),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      { uri },
      { signal: expect.any(AbortSignal), onProgress: expect.any(Function) },
    );
    expect(files.existing.size).toBe(0);
  });

  it('FR-014 a double tap on Stop sends one request', async () => {
    const pending = deferred<ReturnType<typeof draft>>();
    create.mockReturnValue(pending.promise);
    await openRecording();

    const button = screen.getByRole('button', { name: ar.stop });
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: ar.stop })).toBeNull();

    await act(async () => pending.resolve(draft()));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('FR-014 H7 the timer keeps its last value while the recording is stopping', async () => {
    const stopped = deferred<void>();
    recorder.stop.mockReturnValue(stopped.promise);
    await openRecording();

    void stop();

    await waitFor(() => expect(screen.getByText('00:14', HIDDEN)).toBeTruthy());
    expect(create).not.toHaveBeenCalled();
    await act(async () => stopped.resolve());
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  });

  it('FR-014 shows the upload progress, then the processing state, without the trash button', async () => {
    const pending = deferred<ReturnType<typeof draft>>();
    let progress: ((percent: number) => void) | undefined;
    create.mockImplementation((_recording, options) => {
      progress = options?.onProgress;
      return pending.promise;
    });
    await openRecording();
    await stop();
    await waitFor(() => expect(progress).toBeDefined());

    await act(async () => progress?.(40));
    expect(screen.getByText(fill(ar.uploading, { percent: 40 }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.delete })).toBeNull();
    await act(async () => progress?.(100));
    expect(screen.getByText(ar.processing)).toBeTruthy();

    await act(async () => pending.resolve(draft()));
  });
});

describe('FR-014 recording limits on the screen (59 s, 60,000 ms, 5 MB)', () => {
  it('FR-014 auto-stops at 59,000 ms (nothing at 58,999), says so, and sends the recording', async () => {
    jest.useFakeTimers();
    resetRecorder({ durationMs: 59_000 });
    await openRecording();

    await act(() => jest.advanceTimersByTimeAsync(58_999));
    expect(recorder.stop).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTimeAsync(1));
    await act(() => jest.advanceTimersByTimeAsync(0));
    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(fill(ar.limitReached, { max: 59 }))).toBeTruthy();
  });

  it('FR-014 a late JS timer does not matter: the native cap ends the recording and it is sent', async () => {
    resetRecorder({ durationMs: 59_000 });
    await openRecording();

    const { __statusListener } = jest.requireMock('expo-audio') as {
      __statusListener: { current: ((status: unknown) => void) | null };
    };
    await act(async () => __statusListener.current?.({ isFinished: true, hasError: false }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(recorder.stop).toHaveBeenCalled();
  });

  it('FR-014 a 60,000 ms file is sent', async () => {
    resetRecorder({ durationMs: 60_000 });
    await openRecording();

    await stop();

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  });

  it('FR-014 FR-018 a 60,001 ms file is refused, deleted and never sent', async () => {
    resetRecorder({ durationMs: 60_001 });
    await openRecording();

    await stop();

    expect(await screen.findByText(fill(ar.tooLong, { max: 60 }))).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    expect(files.existing.size).toBe(0);
    expect(screen.getByRole('button', { name: ar.retry })).toBeTruthy();
  });

  it('FR-014 the file duration read from the finalized file wins over the recorder timer', async () => {
    resetRecorder({ durationMs: 58_000, fileSeconds: 60.5 });
    await openRecording();

    await stop();

    expect(await screen.findByText(fill(ar.tooLong, { max: 60 }))).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-014 FR-018 a file of exactly 5 MB is sent; one byte more is refused, deleted and never sent', async () => {
    resetRecorder({ size: 5 * MB });
    await openRecording();
    await stop();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    await act(async () => mockRouter.dismissTo.mock.calls.length);

    create.mockClear();
    resetRecorder({ size: 5 * MB + 1 });
    await renderApp(<VoiceMessageScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: ar.stop }));

    expect(await screen.findByText(fill(ar.tooLarge, { max: 5 }))).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    expect(files.existing.size).toBe(0);
  });

  it('FR-014 a file whose size cannot be read is refused and never sent', async () => {
    await openRecording();
    const { File } = jest.requireMock('expo-file-system') as { File: { prototype: object } };
    // The recorder reads the size at stop; the pipeline reads it again before the request.
    let reads = 0;
    jest.spyOn(File.prototype as { size: number }, 'size', 'get').mockImplementation(() => {
      reads += 1;
      if (reads > 1) throw new Error('EIO');
      return 300_000;
    });

    await stop();

    expect(await screen.findByText(ar.unreadable)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });
});

describe('FR-014 permissions and errors', () => {
  it('FR-014 microphone blocked: message and settings link, no recorder and no file', async () => {
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('denied', false));
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderApp(<VoiceMessageScreen />);

    expect(await screen.findByText(perm.microphone.denied)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: perm.openSettings }));
    expect(settings).toHaveBeenCalledTimes(1);
    expect(recorder.prepareToRecordAsync).not.toHaveBeenCalled();
    expect(files.existing.size).toBe(0);
  });

  it('FR-014 "Not now" on the microphone explanation returns to the assistant without recording', async () => {
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('undetermined'));
    jest.mocked(Alert.alert).mockImplementation((_title, _body, buttons?: AlertButton[]) => {
      buttons?.find((b) => b.style === 'cancel')?.onPress?.();
    });
    await renderApp(<VoiceMessageScreen />);

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(recorder.prepareToRecordAsync).not.toHaveBeenCalled();
    expect(Audio.requestRecordingPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FR-014 a recorder failure shows a message, leaves no file and allows recording again', async () => {
    recorder.prepareToRecordAsync.mockImplementationOnce(async () => {
      recorder.uri = 'file:///cache/Audio/broken.m4a';
      files.existing.add('file:///cache/Audio/broken.m4a');
      throw new Error('no microphone');
    });
    await renderApp(<VoiceMessageScreen />);

    expect(await screen.findByText(ar.failed)).toBeTruthy();
    expect(files.existing.size).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: ar.retry }));
    expect(await screen.findByRole('button', { name: ar.stop })).toBeTruthy();
  });

  it('NFR-020 FR-014 503 ai_component_unavailable shows the manual-report notice, not a draft', async () => {
    create.mockRejectedValue(apiError(503, 'ai_component_unavailable'));
    await openRecording();

    await stop();

    expect(await screen.findByText(errorsAr.ai_component_unavailable)).toBeTruthy();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    // P5: the hand-off to the (empty) manual form is covered in ai-fallback.
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(files.existing.size).toBe(0);
  });

  it('FR-014 422 shows the server message for the audio field; Record again starts a new recording', async () => {
    create.mockRejectedValueOnce(
      apiError(422, 'validation_failed', { errors: { audio: ['الملف غير صالح.'] } }),
    );
    await openRecording();
    await stop();

    expect(await screen.findByText('الملف غير صالح.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.retry }));
    expect(await screen.findByRole('button', { name: ar.stop })).toBeTruthy();
    expect(recorder.prepareToRecordAsync).toHaveBeenCalledTimes(2);
    // The deleted file is never sent again: the retry is a new recording.
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('NFR-011 429 shows the Retry-After wait', async () => {
    const error = apiError(429, 'rate_limited');
    Object.assign(error, { retryAfterSeconds: 300 });
    create.mockRejectedValue(error);
    await openRecording();
    await stop();

    expect(
      await screen.findByText(fill(resources.ar.mobile.errors.rateLimitedRetry, { seconds: 300 })),
    ).toBeTruthy();
  });
});
