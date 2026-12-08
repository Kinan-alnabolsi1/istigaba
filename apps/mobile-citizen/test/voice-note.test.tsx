// S3 P6 (T9): voice note on the manual report form (FR-007, D-24, plan §E). The recorder and the
// file system are mocked (test/setup.ts). The local file is deleted on cancel, on remove, after a
// successful send and when the form is left; it is kept after a failed send so the user can retry.
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Audio from 'expo-audio';
import { File } from 'expo-file-system';
import { Alert, Linking, type AlertButton } from 'react-native';
import { NewReportScreen } from '../src/features/reports';
import { api } from '../src/lib/api';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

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
const audioMock = jest.requireMock('expo-audio') as {
  __recorder: MockRecorder;
  __statusListener: { current: ((status: unknown) => void) | null };
  __player: { isLoaded: boolean; duration: number };
};
const recorder = audioMock.__recorder;
const files = File as unknown as MockFile;

const ar = resources.ar.mobile.reports;
const perm = resources.ar.mobile.permissions;
const MB = 1024 * 1024;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

const TYPES: Schema<'ReportType'>[] = [
  { id: 1, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
];
const created = { id: '0b9f2c4a-1111-4222-8333-444455556666', status: 'received' };

let recordings = 0;
let lastUri = '';

/** Each prepare creates a new local file, as the native recorder does. */
function resetRecorder({
  durationMs = 18_000,
  size = 300_000,
  fileSeconds = 0,
}: { durationMs?: number; size?: number; fileSeconds?: number } = {}) {
  // fileSeconds: the finalized file's duration; 0 = unknown, so the recorder's measurement is used.
  audioMock.__player.isLoaded = true;
  audioMock.__player.duration = fileSeconds;
  recorder.uri = null;
  recorder.prepareToRecordAsync.mockReset().mockImplementation(async () => {
    recordings += 1;
    lastUri = `file:///cache/recording-${recordings}.m4a`;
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

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

let post: jest.SpyInstance;

beforeEach(async () => {
  await resetAll();
  mockRouter.back.mockClear();
  files.existing.clear();
  files.sizes.clear();
  files.deleted.length = 0;
  resetRecorder();
  jest.mocked(Audio.getRecordingPermissionsAsync).mockReset();
  jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Audio.requestRecordingPermissionsAsync).mockReset();
  jest.mocked(Audio.requestRecordingPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.spyOn(api, 'request').mockImplementation((async (method: string, path: string) => {
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    throw new Error(`unexpected ${method} ${path}`);
  }) as never);
  post = jest.spyOn(api.http, 'post').mockResolvedValue({ data: created } as never);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await signInAs('Citizen');
});

async function openStepTwo() {
  const view = await renderApp(<NewReportScreen />);
  await fireEvent.press(await screen.findByRole('radio', { name: 'حريق' }));
  await fireEvent.press(screen.getByRole('button', { name: ar.form.continue }));
  await screen.findByText(fill(ar.form.step, { step: 2, total: 2 }));
  await fireEvent.changeText(screen.getByLabelText(ar.form.incidentDescription), 'حريق في المطبخ');
  return view;
}

const addVoice = () => fireEvent.press(screen.getByRole('button', { name: ar.form.addVoice }));
const submit = () => fireEvent.press(screen.getByRole('button', { name: ar.form.submit }));
const count = (n: number) => fill(ar.form.attachmentsCount, { count: n, max: 5 });
const removeVoice = (index: number) =>
  fireEvent.press(
    screen.getByRole('button', {
      name: fill(ar.form.removeAttachmentNamed, { kind: ar.attachmentKind.audio, index }),
    }),
  );

/** Opens the recorder, records and stops: the note is attached. */
async function recordNote() {
  await addVoice();
  await fireEvent.press(await screen.findByRole('button', { name: ar.voice.start }));
  await fireEvent.press(await screen.findByRole('button', { name: ar.voice.stop }));
}

const parts = (data: unknown) => (data as { _parts: [string, unknown][] })._parts;

describe('FR-007 voice note attachment', () => {
  it('FR-007 records a voice note and attaches it with its duration and size', async () => {
    await openStepTwo();

    await addVoice();
    // The sheet title is the same Arabic text as the add tile, so the hint identifies the sheet.
    expect(await screen.findByText(fill(ar.voice.hint, { max: 59 }))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.voice.start }));

    // S3 A02: the recorder stops itself 1 s before the 60 s cap.
    expect(recorder.record).toHaveBeenCalledWith({ forDuration: 59 });
    expect(
      await screen.findByText(fill(ar.voice.recording, { elapsed: '0:00', max: '0:59' })),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.voice.stop }));

    expect(await screen.findByText(count(1))).toBeTruthy();
    expect(screen.getByText('0:18')).toBeTruthy();
    expect(screen.getByText(fill(ar.detail.sizeKb, { size: 293 }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.voice.stop })).toBeNull();
    expect(files.deleted).toEqual([]);
  });

  it('FR-007 the microphone is explained before the system prompt', async () => {
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('undetermined'));
    jest
      .mocked(Alert.alert)
      .mockImplementation((_title, _body, buttons?: AlertButton[]) =>
        buttons?.find((b) => b.text === perm.continue)?.onPress?.(),
      );
    await openStepTwo();

    await addVoice();

    expect(Alert.alert).toHaveBeenCalledWith(
      perm.microphone.title,
      perm.microphone.body,
      expect.any(Array),
      // Dismissing the dialog on Android counts as "not now".
      expect.objectContaining({ cancelable: true, onDismiss: expect.any(Function) }),
    );
    expect(Audio.requestRecordingPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: ar.voice.start })).toBeTruthy();
  });

  it('FR-007 "not now" on the explanation never shows the system prompt', async () => {
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('undetermined'));
    jest
      .mocked(Alert.alert)
      .mockImplementation((_title, _body, buttons?: AlertButton[]) =>
        buttons?.find((b) => b.text === perm.notNow)?.onPress?.(),
      );
    await openStepTwo();

    await addVoice();

    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(Audio.requestRecordingPermissionsAsync).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: ar.voice.start })).toBeNull();
  });

  it('FR-007 a blocked microphone shows the localized message and a settings link; the report can still be sent', async () => {
    jest.mocked(Audio.getRecordingPermissionsAsync).mockResolvedValue(permission('denied', false));
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await openStepTwo();

    await addVoice();

    expect(await screen.findByText(perm.microphone.denied)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.voice.start })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: perm.openSettings }));
    expect(openSettings).toHaveBeenCalled();

    jest.mocked(api.request).mockResolvedValueOnce(created as never);
    await submit();
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });

  it('FR-007 cancel deletes the recording and attaches nothing', async () => {
    await openStepTwo();
    await addVoice();
    await fireEvent.press(await screen.findByRole('button', { name: ar.voice.start }));

    await fireEvent.press(await screen.findByRole('button', { name: ar.voice.cancel }));

    await waitFor(() => expect(files.deleted).toEqual([lastUri]));
    expect(files.existing.has(lastUri)).toBe(false);
    expect(screen.getByText(count(0))).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.voice.stop })).toBeNull();
  });

  it('FR-007 removing the voice note deletes its file', async () => {
    await openStepTwo();
    await recordNote();
    await screen.findByText(count(1));

    await removeVoice(1);

    expect(screen.getByText(count(0))).toBeTruthy();
    expect(files.deleted).toEqual([lastUri]);
    expect(files.existing.has(lastUri)).toBe(false);
  });

  it('FR-007 a 61 s voice note is refused with a localized message and deleted', async () => {
    resetRecorder({ durationMs: 61_000 });
    await openStepTwo();

    await recordNote();

    expect(await screen.findByText(fill(ar.limits.audioDuration, { max: 60 }))).toBeTruthy();
    expect(screen.getByText(count(0))).toBeTruthy();
    expect(files.deleted).toEqual([lastUri]);
    expect(files.existing.has(lastUri)).toBe(false);
  });

  it('FR-007 an oversize voice note (over 5 MB) is refused and deleted', async () => {
    resetRecorder({ size: 5 * MB + 1 });
    await openStepTwo();

    await recordNote();

    expect(await screen.findByText(fill(ar.limits.audioSize, { max: 5 }))).toBeTruthy();
    expect(screen.getByText(count(0))).toBeTruthy();
    expect(files.deleted).toEqual([lastUri]);
    expect(files.existing.has(lastUri)).toBe(false);
  });

  it('FR-007 a voice note whose finalized file is 60.001 s is refused and deleted (S3 A02)', async () => {
    // The recorder timer says 59 s; the written file is 1 ms over the cap.
    resetRecorder({ durationMs: 59_000, fileSeconds: 60.001 });
    await openStepTwo();

    await recordNote();

    expect(await screen.findByText(fill(ar.limits.audioDuration, { max: 60 }))).toBeTruthy();
    expect(screen.getByText(count(0))).toBeTruthy();
    expect(files.deleted).toEqual([lastUri]);
    expect(files.existing.has(lastUri)).toBe(false);
  });

  it('FR-007 a voice note whose finalized file is exactly 60 s is attached (S3 A02)', async () => {
    resetRecorder({ durationMs: 59_000, fileSeconds: 60 });
    await openStepTwo();

    await recordNote();

    expect(await screen.findByText(count(1))).toBeTruthy();
    expect(screen.queryByText(fill(ar.limits.audioDuration, { max: 60 }))).toBeNull();
    expect(files.deleted).toEqual([]);
  });

  it('FR-007 a 59.6 s voice note is shown as 0:59, not rounded up to 1:00', async () => {
    resetRecorder({ durationMs: 59_000, fileSeconds: 59.6 });
    await openStepTwo();

    await recordNote();

    expect(await screen.findByText(count(1))).toBeTruthy();
    expect(screen.getByText('0:59')).toBeTruthy();
    expect(screen.queryByText('1:00')).toBeNull();
  });

  it('FR-007 when the recorder stops itself at 59 s the note is attached with a notice', async () => {
    resetRecorder({ durationMs: 59_000 });
    await openStepTwo();
    await addVoice();
    await fireEvent.press(await screen.findByRole('button', { name: ar.voice.start }));

    // The native recorder was started with forDuration: 59 and reports that it finished.
    await act(async () =>
      audioMock.__statusListener.current?.({
        id: 'recorder-1',
        isFinished: true,
        hasError: false,
        error: null,
        url: lastUri,
      }),
    );

    expect(await screen.findByText(fill(ar.voice.maxReached, { max: 59 }))).toBeTruthy();
    expect(screen.getByText(count(1))).toBeTruthy();
    expect(screen.getByText('0:59')).toBeTruthy();
  });

  it('FR-007 a recording that fails shows a localized message and can be retried', async () => {
    recorder.prepareToRecordAsync.mockRejectedValueOnce(new Error('busy'));
    await openStepTwo();
    await addVoice();

    await fireEvent.press(await screen.findByRole('button', { name: ar.voice.start }));

    expect(await screen.findByText(ar.voice.failed)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.voice.start }));
    await fireEvent.press(await screen.findByRole('button', { name: ar.voice.stop }));
    expect(await screen.findByText(count(1))).toBeTruthy();
  });

  it('FR-007 the voice note is sent as an m4a part and deleted after a successful send', async () => {
    await openStepTwo();
    await recordNote();
    await screen.findByText(count(1));
    const uri = lastUri;

    await submit();

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(parts(post.mock.calls[0][1])).toEqual([
      ['report_type_id', '1'],
      ['description', 'حريق في المطبخ'],
      ['is_anonymous', '0'],
      ['attachments[]', { uri, name: 'voice-note-1.m4a', type: 'audio/mp4' }],
    ]);
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(files.deleted).toEqual([uri]);
    expect(files.existing.has(uri)).toBe(false);
  });

  it('FR-007 the voice note is kept after a failed send, then deleted when the form is left', async () => {
    post.mockRejectedValue(apiError(0, 'network_error'));
    const view = await openStepTwo();
    await recordNote();
    await screen.findByText(count(1));
    const uri = lastUri;

    await submit();

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(files.deleted).toEqual([]);
    expect(screen.getByText(count(1))).toBeTruthy();

    await act(async () => view.unmount());
    expect(files.deleted).toEqual([uri]);
    expect(files.existing.has(uri)).toBe(false);
  });

  it('FR-007 the voice tile is disabled when 5 files are attached', async () => {
    await openStepTwo();
    for (let i = 0; i < 5; i += 1) {
      await recordNote();
      await screen.findByText(count(i + 1));
    }

    expect(screen.getByRole('button', { name: ar.form.addVoice })).toBeDisabled();
  });
});
