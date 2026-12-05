// S3 P3: photo and video attachments on the manual report form (FR-007, D-24, D-23 / NFR-013).
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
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
