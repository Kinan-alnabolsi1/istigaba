// S3 B01/B02: the citizen report API layer (reportsApi, myReportsApi, shared client, toFormErrors)
// against Track A's real S3 backend (no API mocks). Opt-in: start Laravel (migrated + seeded), then
//   REAL_API_URL=http://127.0.0.1:8018/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.reports.test.ts
// Registers one new citizen per run (unique email/phone) and uses up its manual-report hourly budget
// (the last case checks the 429), so a second run needs a new citizen, which it creates itself.
import { isApiError, type ApiError } from '@istigaba/api-client';
import { toFormErrors } from '@istigaba/mobile-auth';
import type * as Api from '../src/lib/api';
import type * as MyReportsApi from '../src/features/my-reports/api/myReports.api';
import type * as ReportsApi from '../src/features/reports/api/reports.api';
import type { LocalAttachment } from '../src/features/reports/attachment-limits';

import { registration } from '../../../packages/mobile-auth/test/registration.cjs';
const REAL_API_URL = process.env.REAL_API_URL;
const run = REAL_API_URL ? describe : describe.skip;

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to the real server.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));

// Bytes of the "device files" the descriptors point at, keyed by their uri.
const FILES = new Map<string, Uint8Array<ArrayBuffer>>();

/**
 * React Native's FormData takes `{ uri, name, type }` file descriptors. The app's own multipart builder
 * runs unchanged on Node's spec FormData (which axios' Node build streams), with each descriptor
 * replaced by a Blob of that file's real bytes. Field names and order stay the app's.
 */
async function deviceFormData(): Promise<typeof FormData> {
  const emptyMultipart = new Response('--b--\r\n', {
    headers: { 'Content-Type': 'multipart/form-data; boundary=b' },
  });
  const NodeFormData = (await emptyMultipart.formData()).constructor as typeof FormData;
  return class DeviceFormData extends NodeFormData {
    override append(name: string, value: unknown, fileName?: string): void {
      const file = value as { uri?: string; name?: string; type?: string };
      if (typeof value === 'object' && value !== null && typeof file.uri === 'string') {
        const bytes = FILES.get(file.uri);
        if (!bytes) throw new Error(`no bytes for ${file.uri}`);
        super.append(name, new Blob([bytes], { type: file.type ?? '' }), file.name);
        return;
      }
      if (value instanceof Blob) super.append(name, value, fileName);
      else super.append(name, String(value));
    }
  };
}

// A real 1×1 PNG (the server checks the bytes, not the part's MIME or name).
const PNG_1PX = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0,
  0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 218, 99, 252, 207, 192, 80, 15, 0, 4, 133,
  1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);
const NOT_AN_IMAGE = new Uint8Array(Array.from('not an image at all', (c) => c.charCodeAt(0)));
const ARABIC = /[؀-ۿ]/;

run('S3 citizen reports against the real backend (B01, B02)', () => {
  jest.setTimeout(60000);
  const stamp = Date.now();
  let mod: {
    auth: typeof Api.auth;
    reportsApi: typeof ReportsApi.reportsApi;
    myReportsApi: typeof MyReportsApi.myReportsApi;
  };
  let typeId: number;
  const created: { jsonAnonymous?: string; jsonNamed?: string; multipart?: string } = {};
  const installedFormData = globalThis.FormData;

  function attachment(
    name: string,
    bytes: Uint8Array<ArrayBuffer>,
    mimeType: string,
  ): LocalAttachment {
    const uri = `file:///cache/ImagePicker/${name}`;
    FILES.set(uri, bytes);
    return { id: name, kind: 'image', uri, name, mimeType, size: bytes.length };
  }

  async function failure(promise: Promise<unknown>): Promise<ApiError> {
    try {
      await promise;
    } catch (error) {
      if (isApiError(error)) return error;
      throw error;
    }
    throw new Error('expected the request to fail');
  }

  beforeAll(async () => {
    process.env.EXPO_PUBLIC_API_TARGET = 'api';
    process.env.EXPO_PUBLIC_API_BASE_URL = REAL_API_URL;
    (globalThis as { FormData: unknown }).FormData = await deviceFormData();
    mod = {
      auth: require('../src/lib/api').auth,
      reportsApi: require('../src/features/reports/api/reports.api').reportsApi,
      myReportsApi: require('../src/features/my-reports/api/myReports.api').myReportsApi,
    };
    await mod.auth.session.register({
      full_name: 'B01 Citizen',
      email: `b01-citizen-${stamp}@example.com`,
      ...(await registration(REAL_API_URL, `b01-citizen-${stamp}@example.com`)),
      phone: `+9639${String(stamp).slice(-8)}`,
      password: 'secret-123',
    });
  });

  afterAll(() => {
    (globalThis as { FormData: unknown }).FormData = installedFormData;
    FILES.clear();
  });

  it('FR-008 D-25 B01 type list has grouped manual types with an authority and no SOS type', async () => {
    const types = await mod.reportsApi.listTypes();
    expect(types.length).toBeGreaterThan(0);
    for (const type of types) {
      expect(type.category).toBeTruthy();
      expect(type.responsible_authority).toBeTruthy();
    }
    expect(types.some((type) => /sos|استغاثة/i.test(type.name))).toBe(false);
    typeId = types[0]!.id;
  });

  it('FR-007 FR-009 B01 JSON report with is_anonymous true is received and stays the caller’s', async () => {
    const report = await mod.reportsApi.create({
      report_type_id: typeId,
      description: 'B01 JSON anonymous report',
      location_text: 'Damascus, Mazzeh',
      is_anonymous: true,
    });
    expect(report.status).toBe('received');
    expect(report.is_anonymous).toBe(true);
    expect(report.source).toBe('manual');
    created.jsonAnonymous = report.id;
  });

  it('FR-007 B01 JSON report with is_anonymous false and a location', async () => {
    const report = await mod.reportsApi.create({
      report_type_id: typeId,
      description: 'B01 JSON named report',
      location: { latitude: 33.5, longitude: 36.27 },
      is_anonymous: false,
    });
    expect(report.is_anonymous).toBe(false);
    expect(report.location).toEqual({ latitude: 33.5, longitude: 36.27 });
    created.jsonNamed = report.id;
  });

  it('FR-007 FR-009 D-24 B01 multipart report (is_anonymous 1, location[], attachments[]) stores the image', async () => {
    const progress: number[] = [];
    const report = await mod.reportsApi.createWithAttachments(
      {
        report_type_id: typeId,
        description: 'B01 multipart anonymous report',
        location: { latitude: 33.51, longitude: 36.28 },
        is_anonymous: true,
      },
      [attachment('photo.png', PNG_1PX, 'image/png')],
      (percent) => progress.push(percent),
    );
    expect(report.is_anonymous).toBe(true);
    expect(report.location).toEqual({ latitude: 33.51, longitude: 36.28 });
    expect(report.attachments).toHaveLength(1);
    expect(report.attachments[0]!.file_type).toBe('image');
    expect(progress.at(-1)).toBe(100);
    created.multipart = report.id;
  });

  it('FR-007 B01 multipart report with is_anonymous 0 and a part named like a JPEG (bytes decide)', async () => {
    const report = await mod.reportsApi.createWithAttachments(
      { report_type_id: typeId, description: 'B01 multipart named report', is_anonymous: false },
      [attachment('looks-like.jpg', PNG_1PX, 'image/jpeg')],
      () => undefined,
    );
    expect(report.is_anonymous).toBe(false);
    expect(report.attachments).toHaveLength(1);
  });

  it('D-24 B01 six attachments → 422 errors.attachments, mapped to the attachments field', async () => {
    const six = Array.from({ length: 6 }, (_, i) => attachment(`p${i}.png`, PNG_1PX, 'image/png'));
    const error = await failure(
      mod.reportsApi.createWithAttachments(
        { report_type_id: typeId, description: 'B01 too many', is_anonymous: false },
        six,
        () => undefined,
      ),
    );
    expect(error.status).toBe(422);
    expect(error.errors?.attachments?.[0]).toMatch(ARABIC);
    expect(toFormErrors(error, 'other').fields.attachments).toBeTruthy();
  });

  it('D-24 B01 a non-media item → 422 errors.attachments.N with a localized message', async () => {
    const error = await failure(
      mod.reportsApi.createWithAttachments(
        { report_type_id: typeId, description: 'B01 bad item', is_anonymous: false },
        [
          attachment('ok.png', PNG_1PX, 'image/png'),
          attachment('notes.jpg', NOT_AN_IMAGE, 'image/jpeg'),
        ],
        () => undefined,
      ),
    );
    expect(error.status).toBe(422);
    expect(error.errors?.['attachments.1']?.[0]).toMatch(ARABIC);
    expect(error.errors?.['attachments.0']).toBeUndefined();
    expect(toFormErrors(error, 'other').fields['attachments.1']).toBeTruthy();
  });

  it('FR-010 B02 own list filters with the comma status list and the open alias', async () => {
    const ids = [created.jsonAnonymous, created.jsonNamed, created.multipart];
    const open = await mod.myReportsApi.list({ status: ['open'], page: 1, per_page: 50 });
    const received = await mod.myReportsApi.list({
      status: ['received', 'closed'],
      page: 1,
      per_page: 50,
    });
    const closed = await mod.myReportsApi.list({ status: ['closed'], page: 1, per_page: 50 });
    for (const id of ids) {
      expect(open.data.map((report) => report.id)).toContain(id);
      expect(received.data.map((report) => report.id)).toContain(id);
    }
    expect(closed.data).toHaveLength(0);
    expect(open.meta.page).toBe(1);
  });

  it('FR-010 FR-009 B02 detail has the received timeline and attachment metadata with download_url', async () => {
    const report = await mod.myReportsApi.get(created.multipart!);
    expect(report.is_anonymous).toBe(true);
    expect(report.timeline.map((entry) => entry.status)).toEqual(['received']);
    const [file] = report.attachments;
    expect(file!.file_type).toBe('image');
    expect(file!.mime_type).toBe('image/png');
    expect(file!.download_url).toMatch(/^https?:\/\//);

    // Bearer required: the shared client downloads it, a bare request is refused.
    const download = await mod.auth.api.http.get<ArrayBuffer>(file!.download_url, {
      responseType: 'arraybuffer',
    });
    expect(download.status).toBe(200);
    // The downloaded bytes are a PNG (the image the citizen uploaded).
    expect(Array.from(new Uint8Array(download.data).subarray(0, 4))).toEqual([137, 80, 78, 71]);
    const bare = jest.requireActual('axios/dist/node/axios.cjs');
    const anonymous = await bare.get(file!.download_url, { validateStatus: () => true });
    expect(anonymous.status).toBe(401);
  });

  it('FR-010 B02 an unknown report id → 404', async () => {
    const error = await failure(mod.myReportsApi.get('00000000-0000-4000-8000-000000000000'));
    expect(error.status).toBe(404);
  });

  it('NFR-011 NFR-020 B01 the 16th manual report attempt in an hour → 429 rate_limited with Retry-After', async () => {
    // Six previous requests reached the limiter, including two rejected uploads.
    // Exercise the remaining slots without filling the operations room with reports.
    const attempt = () =>
      failure(
        mod.reportsApi.create({ report_type_id: typeId, description: '', is_anonymous: false }),
      );
    for (let i = 7; i <= 15; i += 1) {
      expect((await attempt()).status).toBe(422);
    }
    const limited = await attempt();
    expect(limited.status).toBe(429);
    expect(limited.code).toBe('rate_limited');
    expect(limited.retryAfterSeconds).toBeGreaterThan(0);
  });
});
