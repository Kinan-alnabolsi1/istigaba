// S3 P3: photo and video attachments on the manual report form (FR-007, D-24, D-23 / NFR-013).
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import { NewReportScreen } from '../src/features/reports';
import { api } from '../src/lib/api';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

const ar = resources.ar.mobile.reports;
const MB = 1024 * 1024;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

const TYPES: Schema<'ReportType'>[] = [
  { id: 1, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
];
const created = { id: '0b9f2c4a-1111-4222-8333-444455556666', status: 'received' };

type Asset = Partial<ImagePicker.ImagePickerAsset>;
const photo = (n: number, extra: Asset = {}): Asset => ({
  uri: `file:///cache/photo-${n}.jpg`,
  fileName: `photo-${n}.jpg`,
  mimeType: 'image/jpeg',
  fileSize: 2 * MB,
  type: 'image',
  ...extra,
});
const video = (extra: Asset = {}): Asset => ({
  uri: 'file:///cache/clip.mp4',
  fileName: 'clip.mp4',
  mimeType: 'video/mp4',
  fileSize: 20 * MB,
  type: 'video',
  duration: 12_000,
  ...extra,
});

function pickReturns(...assets: Asset[]) {
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: false, assets } as never);
}

let post: jest.SpyInstance;

beforeEach(async () => {
  await resetAll();
  mockRouter.back.mockClear();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockReset();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: true,
    assets: null,
  } as never);
  jest.spyOn(api, 'request').mockImplementation((async (method: string, path: string) => {
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    if (method === 'post' && path === '/me/reports') return created;
    throw new Error(`unexpected ${method} ${path}`);
  }) as never);
  post = jest.spyOn(api.http, 'post').mockResolvedValue({ data: created } as never);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await signInAs('Citizen');
});

async function openStepTwo() {
  await renderApp(<NewReportScreen />);
  await fireEvent.press(await screen.findByRole('radio', { name: 'حريق' }));
  await fireEvent.press(screen.getByRole('button', { name: ar.form.continue }));
  await screen.findByText(fill(ar.form.step, { step: 2, total: 2 }));
  await fireEvent.changeText(screen.getByLabelText(ar.form.incidentDescription), 'حريق في المطبخ');
}

const addPhoto = () => fireEvent.press(screen.getByRole('button', { name: ar.form.addPhoto }));
const addVideo = () => fireEvent.press(screen.getByRole('button', { name: ar.form.addVideo }));
const submit = () => fireEvent.press(screen.getByRole('button', { name: ar.form.submit }));

/** RN's FormData keeps its entries in `_parts`. */
const parts = (data: unknown) => (data as { _parts: [string, unknown][] })._parts;

describe('FR-007 photo and video attachments', () => {
  it('NFR-013 D-23 photos are picked without EXIF and in a compatible format', async () => {
    pickReturns(photo(1));
    await openStepTwo();

    await addPhoto();

    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaTypes: ['images'],
        exif: false,
        allowsMultipleSelection: true,
        selectionLimit: 5,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      }),
    );
    expect(
      await screen.findByText(fill(ar.form.attachmentsCount, { count: 1, max: 5 })),
    ).toBeTruthy();
    expect(screen.getByText(fill(ar.detail.sizeMb, { size: '2.0' }))).toBeTruthy();
  });

  it('FR-007 the 6th file is refused with a localized message', async () => {
    pickReturns(photo(1), photo(2), photo(3), photo(4));
    pickReturns(photo(5), photo(6));
    await openStepTwo();

    await addPhoto();
    await screen.findByText(fill(ar.form.attachmentsCount, { count: 4, max: 5 }));
    await addPhoto();

    expect(await screen.findByText(fill(ar.limits.tooMany, { max: 5 }))).toBeTruthy();
    expect(screen.getByText(fill(ar.form.attachmentsCount, { count: 5, max: 5 }))).toBeTruthy();
    // With 5 attached, the picker is not offered any more.
    expect(screen.getByRole('button', { name: ar.form.addPhoto })).toBeDisabled();
  });

  it('FR-007 an oversize photo and a non-mp4 video are refused with a localized message', async () => {
    pickReturns(photo(1, { fileSize: 11 * MB }));
    pickReturns(video({ mimeType: 'video/quicktime', fileName: 'clip.mov' }));
    await openStepTwo();

    await addPhoto();
    expect(await screen.findByText(fill(ar.limits.imageSize, { max: 10 }))).toBeTruthy();
    await addVideo();
    expect(await screen.findByText(ar.limits.videoType)).toBeTruthy();
    expect(screen.getByText(fill(ar.form.attachmentsCount, { count: 0, max: 5 }))).toBeTruthy();
  });

  it('FR-007 videos are picked as MP4 and a picked file can be removed', async () => {
    pickReturns(video());
    await openStepTwo();

    await addVideo();
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['videos'], exif: false }),
    );
    await screen.findByText(fill(ar.form.attachmentsCount, { count: 1, max: 5 }));

    await fireEvent.press(
      screen.getByRole('button', {
        name: fill(ar.form.removeAttachmentNamed, { kind: ar.attachmentKind.video, index: 1 }),
      }),
    );
    expect(screen.getByText(fill(ar.form.attachmentsCount, { count: 0, max: 5 }))).toBeTruthy();
  });

  it('FR-007 with attachments the request is multipart with the G1 field names', async () => {
    pickReturns(photo(1));
    pickReturns(video());
    await openStepTwo();
    await addPhoto();
    await addVideo();
    await screen.findByText(fill(ar.form.attachmentsCount, { count: 2, max: 5 }));
    await fireEvent(screen.getByTestId('anonymous-switch'), 'valueChange', true);

    await submit();

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [url, data, config] = post.mock.calls[0] as [string, unknown, Record<string, unknown>];
    expect(url).toBe('/me/reports');
    expect(parts(data)).toEqual([
      ['report_type_id', '1'],
      ['description', 'حريق في المطبخ'],
      ['is_anonymous', '1'],
      [
        'attachments[]',
        { uri: 'file:///cache/photo-1.jpg', name: 'photo-1.jpg', type: 'image/jpeg' },
      ],
      ['attachments[]', { uri: 'file:///cache/clip.mp4', name: 'clip.mp4', type: 'video/mp4' }],
    ]);
    expect(config).toMatchObject({ headers: { 'Content-Type': 'multipart/form-data' } });
    expect(typeof config.onUploadProgress).toBe('function');
    // Without attachments the JSON request is used, so nothing was sent through it.
    expect(api.request).not.toHaveBeenCalledWith('post', '/me/reports', expect.anything());
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });

  it('FR-007 the send button shows the upload progress and cannot be pressed twice', async () => {
    pickReturns(photo(1));
    // The upload stays open until the test finishes it, so the busy state can be checked.
    let finish: (value: { data: typeof created }) => void = () => {};
    post.mockImplementation((_url: string, _data: unknown, config: Record<string, unknown>) => {
      (config.onUploadProgress as (e: { loaded: number; total: number }) => void)({
        loaded: 50,
        total: 100,
      });
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    await openStepTwo();
    await addPhoto();
    await screen.findByText(fill(ar.form.attachmentsCount, { count: 1, max: 5 }));

    // Not awaited: the press handler resolves only when the upload ends.
    const sending = submit();

    const busy = await screen.findByRole('button', {
      name: fill(ar.form.uploading, { percent: 50 }),
    });
    expect(busy).toBeDisabled();
    void fireEvent.press(busy);
    expect(post).toHaveBeenCalledTimes(1);

    await act(async () => finish({ data: created }));
    await sending;
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });

  it('FR-007 a 422 on attachments.N lands under that item (G2)', async () => {
    pickReturns(photo(1), photo(2));
    post.mockRejectedValue(
      apiError(422, 'validation_failed', { errors: { 'attachments.1': ['الملف تالف.'] } }),
    );
    await openStepTwo();
    await addPhoto();
    await screen.findByText(fill(ar.form.attachmentsCount, { count: 2, max: 5 }));

    await submit();

    expect(await screen.findByText('الملف تالف.')).toBeTruthy();
    expect(screen.getByTestId('attachment-error-1')).toHaveTextContent('الملف تالف.');
    expect(screen.queryByTestId('attachment-error-0')).toBeNull();
  });
});

// Huawei follow-up H4, H5 (docs/plans/huawei-followup-mobile.md). What this proves: which picker is
// asked for, and what the form does with every kind of answer. That the phone's files app opens and
// returns a readable file is only shown by a device.
describe('FR-007 H4 which picker opens', () => {
  const launch = jest.mocked(ImagePicker.launchImageLibraryAsync);
  const count = (n: number) =>
    screen.findByText(fill(ar.form.attachmentsCount, { count: n, max: 5 }));
  function on(os: 'android' | 'ios', version: number | string) {
    jest.replaceProperty(Platform, 'OS', os);
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version as never);
  }

  it.each([
    ['android', 26, true],
    ['android', 28, true],
    ['android', 29, true],
    ['android', 30, false],
    ['android', 33, false],
    ['android', 37, false],
    ['ios', '15.1', false],
    ['ios', '26.0', false],
  ] as const)(
    'FR-007 %s %s: files app instead of the photo picker = %s',
    async (os, version, legacy) => {
      await openStepTwo();
      on(os, version);
      await addPhoto();
      await addVideo();
      expect(launch).toHaveBeenCalledTimes(2);
      for (const [options] of launch.mock.calls) {
        expect(options?.legacy ?? false).toBe(legacy);
        expect(options).toMatchObject({ exif: false, allowsMultipleSelection: true });
      }
      expect(launch.mock.calls.map(([options]) => options?.mediaTypes)).toEqual([
        ['images'],
        ['videos'],
      ]);
    },
  );

  it('FR-007 D-24 the files app has no limit of its own: extra files are refused aloud, not dropped', async () => {
    await openStepTwo();
    on('android', 28);
    pickReturns(photo(1), photo(2), photo(3), photo(4));
    await addPhoto();
    await count(4);
    pickReturns(photo(5), photo(6));

    await addPhoto();

    // One more than the room is asked for, so the form can tell that there were too many.
    expect(launch.mock.calls[1]?.[0]?.selectionLimit).toBe(2);
    await count(5);
    expect(screen.getByText(fill(ar.limits.tooMany, { max: 5 }))).toBeTruthy();
  });
});

describe('FR-007 H5 every answer of the picker', () => {
  const launch = jest.mocked(ImagePicker.launchImageLibraryAsync);
  const count = (n: number) =>
    screen.findByText(fill(ar.form.attachmentsCount, { count: n, max: 5 }));
  const description = () => screen.getByLabelText(ar.form.incidentDescription);

  it('FR-007 cancelling keeps everything, says nothing and opens nothing else', async () => {
    pickReturns(photo(1));
    await openStepTwo();
    await addPhoto();
    await count(1);

    await addVideo();

    await count(1);
    expect(launch).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(ar.limits.pickFailed)).toBeNull();
    expect(description().props.value).toBe('حريق في المطبخ');
  });

  it('FR-007 a picker that fails says so, keeps the form and the files, and is not opened again by itself', async () => {
    pickReturns(photo(1));
    await openStepTwo();
    await addPhoto();
    await count(1);
    launch.mockRejectedValueOnce(new Error('no provider'));

    await addVideo();

    expect(await screen.findByText(ar.limits.pickFailed)).toBeTruthy();
    await count(1);
    expect(launch).toHaveBeenCalledTimes(2);
    expect(description().props.value).toBe('حريق في المطبخ');

    // The citizen tries again: the message goes and the video is added.
    pickReturns(video());
    await addVideo();
    await count(2);
    expect(screen.queryByText(ar.limits.pickFailed)).toBeNull();
  });

  it.each([
    ['no files', { canceled: false, assets: [] }],
    ['no list', { canceled: false, assets: null }],
    ['a file without a location', { canceled: false, assets: [{ ...photo(1), uri: undefined }] }],
    ['nothing at all', undefined],
  ])('FR-007 an answer with %s is a failure, not a success', async (_name, answer) => {
    await openStepTwo();
    launch.mockResolvedValueOnce(answer as never);
    await addPhoto();
    expect(await screen.findByText(ar.limits.pickFailed)).toBeTruthy();
    await count(0);
  });

  it('FR-007 an empty file is refused; the good one beside it is added', async () => {
    pickReturns(photo(1, { fileSize: 0 }), photo(2));
    await openStepTwo();
    await addPhoto();
    expect(await screen.findByText(ar.limits.unreadable)).toBeTruthy();
    await count(1);
  });

  it('FR-007 D-24 a file the picker could not type (a document) is refused', async () => {
    pickReturns({ uri: 'content://docs/7', type: null, fileSize: 900 } as unknown as Asset);
    await openStepTwo();
    await addPhoto();
    expect(await screen.findByText(ar.limits.imageType)).toBeTruthy();
    await count(0);
  });

  it('FR-007 D-24 an oversize video is refused, a short one is added', async () => {
    pickReturns(video({ fileSize: 51 * MB }));
    pickReturns(video());
    await openStepTwo();
    await addVideo();
    expect(await screen.findByText(fill(ar.limits.videoSize, { max: 50 }))).toBeTruthy();
    await addVideo();
    await count(1);
  });

  it('FR-007 a second press while the picker is open opens no second one', async () => {
    let answer: (value: never) => void = () => {};
    launch.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await openStepTwo();
    await addPhoto();
    await addVideo();
    expect(launch).toHaveBeenCalledTimes(1);

    await act(async () => answer({ canceled: false, assets: [photo(1)] } as never));
    await count(1);
    await addVideo();
    expect(launch).toHaveBeenCalledTimes(2);
  });
});
