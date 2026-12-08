// S8 P3: every deletion point of the voice recording (FR-018, NFR-015, H2; S8 plan §6.3), one test
// each, through the screen. Each point deletes with `deleteRecordingChecked` and waits for its result:
// D1 trash while recording · D2 trash on a finished, unsent file · D3 screen left (recording, finished,
// uploading) · D4 recorder failure or empty file · D5 refused by the limits · D6 upload settled.
// After every test no recording is left in the mocked cache (S8 exit criterion, mobile half), except
// where the delete is made to fail on purpose.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import { Alert, type AlertButton } from 'react-native';
import { VoiceMessageScreen } from '../src/features/ai-draft';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import * as audio from '../src/services/audio';
import { apiError, draft, renderApp, resetAll, signInAs } from './fixtures';
import {
  currentUri,
  deferred,
  emitAppState,
  files,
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
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

let create: jest.SpyInstance;
let checked: jest.SpyInstance;
let expectNoFileLeft = true;

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  resetVoiceHarness();
  expectNoFileLeft = true;
  create = jest
    .spyOn(aiDraftsApi, 'createFromAudio')
    .mockResolvedValue(draft({ input_mode: 'voice' }));
  checked = jest.spyOn(audio, 'deleteRecordingChecked');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await signInAs('Citizen');
});

afterEach(() => {
  if (expectNoFileLeft) expect(files.existing.size).toBe(0);
});

async function openRecording() {
  const view = await renderApp(<VoiceMessageScreen />);
  await screen.findByRole('button', { name: ar.stop });
  return view;
}

/**
 * D1, D3 (recording) and D4 run inside services/audio, whose own calls to deleteRecordingChecked a
 * module spy cannot see: the delete happened, the file is gone and it is not listed as undeleted (the
 * checked result itself is covered in voice-recorder.test.tsx).
 */
function expectCheckedDelete(uri: string) {
  expect(files.deleted).toContain(uri);
  expect(files.existing.has(uri)).toBe(false);
  expect(audio.getUndeletedRecordings()).not.toContain(uri);
}

/** Records whether the file still existed at the moment the screen navigated. */
function fileStateWhenLeaving(uri: string) {
  const state: { existed: boolean | null } = { existed: null };
  mockRouter.back.mockImplementation(() => (state.existed = files.existing.has(uri)));
  return state;
}

describe('FR-018 H2 deletion points D1–D6', () => {
  it('FR-018 H2 D1 trash while recording stops, deletes the file (checked) before leaving and sends nothing', async () => {
    await openRecording();
    const uri = currentUri();
    const leaving = fileStateWhenLeaving(uri);

    await fireEvent.press(screen.getByRole('button', { name: ar.delete }));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(recorder.stop).toHaveBeenCalled();
    expectCheckedDelete(uri);
    expect(leaving.existed).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D2 trash on a finished, unsent recording (Q5 interrupted) deletes it and returns (Q4)', async () => {
    await openRecording();
    const uri = currentUri();
    await act(async () => emitAppState('background'));
    expect(await screen.findByText(ar.interrupted)).toBeTruthy();
    expect(files.existing.has(uri)).toBe(true);
    const leaving = fileStateWhenLeaving(uri);

    await fireEvent.press(screen.getByRole('button', { name: ar.delete }));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(checked).toHaveBeenCalledWith(uri);
    expect(leaving.existed).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 Q5 an interrupted recording can still be sent from the screen', async () => {
    await openRecording();
    await act(async () => emitAppState('background'));
    await fireEvent.press(await screen.findByRole('button', { name: ar.send }));

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('FR-018 H2 D3 leaving the screen while recording deletes the file after the native stop', async () => {
    const view = await openRecording();
    const uri = currentUri();

    await view.unmount();

    await waitFor(() => expect(files.existing.has(uri)).toBe(false));
    expectCheckedDelete(uri);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D3 leaving the screen with a finished, unsent recording deletes it', async () => {
    const view = await openRecording();
    const uri = currentUri();
    await act(async () => emitAppState('background'));
    await screen.findByText(ar.interrupted);

    await view.unmount();

    expect(files.existing.has(uri)).toBe(false);
    expect(checked).toHaveBeenCalledWith(uri);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D3+D6 leaving during the upload aborts it; the file is deleted only after the call settled', async () => {
    let signal: AbortSignal | undefined;
    const pending = deferred<ReturnType<typeof draft>>();
    create.mockImplementation((_recording, options) => {
      signal = options?.signal;
      signal?.addEventListener('abort', () => pending.reject(apiError(0, 'network_error')));
      return pending.promise;
    });
    const view = await openRecording();
    const uri = currentUri();
    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(files.existing.has(uri)).toBe(true);

    await view.unmount();

    expect(signal?.aborted).toBe(true);
    await waitFor(() => expect(files.existing.has(uri)).toBe(false));
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D3 Q15 Back during the upload asks first; confirming aborts and the file is deleted after it settled', async () => {
    const pending = deferred<ReturnType<typeof draft>>();
    create.mockImplementation((_recording, options) => {
      options?.signal?.addEventListener('abort', () =>
        pending.reject(apiError(0, 'network_error')),
      );
      return pending.promise;
    });
    let leave: AlertButton | undefined;
    jest.mocked(Alert.alert).mockImplementation((title, _body, buttons?: AlertButton[]) => {
      if (title === ar.leaveTitle) leave = buttons?.find((b) => b.style === 'destructive');
    });
    await openRecording();
    const uri = currentUri();
    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));

    await fireEvent.press(
      screen.getByRole('button', { name: resources.ar.mobile.reports.form.back }),
    );
    expect(leave).toBeDefined();
    expect(mockRouter.back).not.toHaveBeenCalled();
    await act(async () => leave?.onPress?.());

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(files.existing.has(uri)).toBe(false));
  });

  it('FR-018 H2 D4 a recorder start failure deletes the half-made file (checked) and sends nothing', async () => {
    const broken = 'file:///cache/Audio/broken.m4a';
    recorder.prepareToRecordAsync.mockImplementationOnce(async () => {
      recorder.uri = broken;
      files.existing.add(broken);
      throw new Error('no microphone');
    });
    await renderApp(<VoiceMessageScreen />);

    expect(await screen.findByText(ar.failed)).toBeTruthy();
    expectCheckedDelete(broken);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D4 an empty recording is deleted and never sent', async () => {
    resetRecorder({ size: 0 });
    await openRecording();
    const uri = currentUri();

    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));

    expect(await screen.findByText(ar.failed)).toBeTruthy();
    expectCheckedDelete(uri);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D5 a recording over the limits is deleted (checked) before any request', async () => {
    resetRecorder({ durationMs: 60_001 });
    await openRecording();
    const uri = currentUri();

    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));

    expect(await screen.findByText(fill(ar.tooLong, { max: 60 }))).toBeTruthy();
    expect(checked).toHaveBeenCalledWith(uri);
    expect(create).not.toHaveBeenCalled();
  });

  it('FR-018 H2 D6 after a 201 the file is deleted (checked) before returning to the assistant', async () => {
    let existedDuringRequest: boolean[] = [];
    const pending = deferred<ReturnType<typeof draft>>();
    create.mockImplementation(async ({ uri }: { uri: string }) => {
      // The shared client may read the file twice (first try and the one replay after a 401).
      existedDuringRequest.push(files.existing.has(uri));
      const result = await pending.promise;
      existedDuringRequest.push(files.existing.has(uri));
      return result;
    });
    let existedWhenLeaving: boolean | null = null;
    await openRecording();
    const uri = currentUri();
    mockRouter.dismissTo.mockImplementation(() => (existedWhenLeaving = files.existing.has(uri)));

    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    await act(async () => pending.resolve(draft({ input_mode: 'voice' })));

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
    expect(existedDuringRequest).toEqual([true, true]);
    expect(existedWhenLeaving).toBe(false);
    expect(checked).toHaveBeenCalledWith(uri);
    existedDuringRequest = [];
  });

  it.each([
    ['422', apiError(422, 'validation_failed')],
    ['500', apiError(500, 'internal_error')],
    ['503', apiError(503, 'ai_component_unavailable')],
    ['network', apiError(0, 'network_error')],
  ])(
    'FR-018 H2 D6 after a %s failure the file is deleted and only a new recording can be sent',
    async (_label, error) => {
      create.mockRejectedValue(error);
      await openRecording();
      const uri = currentUri();

      await fireEvent.press(screen.getByRole('button', { name: ar.stop }));

      expect(await screen.findByRole('button', { name: ar.retry })).toBeTruthy();
      expect(checked).toHaveBeenCalledWith(uri);
      expect(files.existing.has(uri)).toBe(false);
      expect(screen.queryByRole('button', { name: ar.send })).toBeNull();
      expect(create).toHaveBeenCalledTimes(1);
    },
  );

  it('FR-018 H2 a failed delete is never shown as done, the file is never resent and stays traceable', async () => {
    expectNoFileLeft = false;
    create.mockRejectedValue(apiError(500, 'internal_error'));
    await openRecording();
    const uri = currentUri();
    jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });

    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));
    expect(await screen.findByRole('button', { name: ar.retry })).toBeTruthy();

    expect(checked.mock.results.at(-1)?.value).toBe(false);
    expect(files.existing.has(uri)).toBe(true);
    expect(audio.getUndeletedRecordings()).toContain(uri);
    // No "sent again" path: the only action is a new recording.
    expect(screen.queryByRole('button', { name: ar.send })).toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('FR-018 H2 leaving the screen retries a delete that failed earlier', async () => {
    create.mockRejectedValue(apiError(500, 'internal_error'));
    const view = await openRecording();
    const uri = currentUri();
    const failing = jest.spyOn(File.prototype, 'delete').mockImplementation(() => {
      throw new Error('EACCES');
    });
    await fireEvent.press(screen.getByRole('button', { name: ar.stop }));
    await screen.findByRole('button', { name: ar.retry });
    expect(files.existing.has(uri)).toBe(true);

    failing.mockRestore();
    await view.unmount();

    expect(files.existing.has(uri)).toBe(false);
    expect(audio.getUndeletedRecordings()).toEqual([]);
  });
});
