// S3 P2: the manual report form (FR-007, FR-008, FR-009) against a mocked API client.
import { ApiError } from '@istigaba/api-client';
import type { Schema } from '@istigaba/api-types';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { Alert } from 'react-native';
import { NewReportScreen } from '../src/features/reports';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { apiError, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const ar = resources.ar.mobile.reports.form;
const en = resources.en.mobile.reports.form;
const fill = (s: string, params: Record<string, string | number>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)), s);

type ReportType = Schema<'ReportType'>;
const TYPES: ReportType[] = [
  { id: 1, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
  { id: 2, category: 'الطوارئ المدنية', name: 'تسرب غاز', responsible_authority: 'الدفاع المدني' },
  {
    id: 5,
    category: 'الحوادث المرورية',
    name: 'حادث مروري',
    responsible_authority: 'المرور والإسعاف',
  },
  { id: 6, category: 'البلاغات الأمنية', name: 'سرقة', responsible_authority: 'الشرطة' },
];

const created = { id: '0b9f2c4a-1111-4222-8333-444455556666', status: 'received' };

type Call = [string, string, { query?: unknown; body?: unknown } | undefined];
let request: jest.Mock;
let createResult: () => Promise<unknown>;

function mockApi() {
  createResult = async () => created;
  request = jest.fn(async (...[method, path]: Call) => {
    if (method === 'get' && path === '/report-types') return { data: TYPES };
    if (method === 'post' && path === '/me/reports') return createResult();
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const createCalls = () => request.mock.calls.filter((c: Call) => c[1] === '/me/reports');

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

/** Step 1 → pick a type → Continue → step 2. */
async function openStepTwo(typeName = 'حريق') {
  await renderApp(<NewReportScreen />);
  await fireEvent.press(await screen.findByRole('radio', { name: typeName }));
  await fireEvent.press(screen.getByRole('button', { name: ar.continue }));
  await screen.findByText(fill(ar.step, { step: 2, total: 2 }));
}

async function typeDescription(text: string) {
  await fireEvent.changeText(screen.getByLabelText(ar.incidentDescription), text);
}

async function submit() {
  await fireEvent.press(screen.getByRole('button', { name: ar.submit }));
}

beforeEach(async () => {
  await resetAll();
  mockParams = {};
  mockRouter.push.mockClear();
  mockRouter.back.mockClear();
  mockApi();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({
    coords: { latitude: 33.5138, longitude: 36.2765 },
    timestamp: 0,
  } as never);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await signInAs('Citizen');
});

describe('FR-008 report type step', () => {
  it('FR-008 new report lists types grouped by category with the suggested authority', async () => {
    await renderApp(<NewReportScreen />);

    expect(await screen.findByText('الطوارئ المدنية')).toBeTruthy();
    expect(screen.getByText('الحوادث المرورية')).toBeTruthy();
    expect(screen.getByText('البلاغات الأمنية')).toBeTruthy();
    expect(
      screen.getByText(fill(ar.suggestedAuthority, { authority: 'الدفاع المدني' })),
    ).toBeTruthy();
    expect(screen.getByText(fill(ar.suggestedAuthority, { authority: 'الشرطة' }))).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'حريق' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'تسرب غاز' })).toBeTruthy();
    expect(screen.getByText(fill(ar.step, { step: 1, total: 2 }))).toBeTruthy();
    // D-25: the SOS type is excluded server-side through the purpose filter.
    expect(request).toHaveBeenCalledWith('get', '/report-types', {
      query: { purpose: 'manual_report' },
    });
  });

  it('FR-008 Continue needs a type; the selection is shown by state, not colour alone', async () => {
    await renderApp(<NewReportScreen />);
    const fire = await screen.findByRole('radio', { name: 'حريق' });

    expect(screen.getByRole('button', { name: ar.continue })).toBeDisabled();
    await fireEvent.press(fire);
    expect(screen.getByRole('radio', { name: 'حريق' })).toBeSelected();
    expect(screen.getByRole('button', { name: ar.continue })).toBeEnabled();
  });

  it('FR-008 the security entry shows only the security category', async () => {
    mockParams = { focus: 'security' };
    await renderApp(<NewReportScreen />);

    expect(await screen.findByRole('radio', { name: 'سرقة' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'حريق' })).toBeNull();
    expect(screen.queryByText('الحوادث المرورية')).toBeNull();
  });

  it('FR-008 a failed type load shows the localized error and retries', async () => {
    let fail = true;
    request.mockImplementation(async (...[method, path]: Call) => {
      if (method === 'get' && path === '/report-types') {
        if (fail) throw apiError(0, 'network_error');
        return { data: TYPES };
      }
      throw new Error('unexpected');
    });
    await renderApp(<NewReportScreen />);

    // The query retries once (AppProviders) before showing the error.
    expect(await screen.findByText(ar.typesLoadError, {}, { timeout: 5000 })).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: ar.retry }));
    expect(await screen.findByRole('radio', { name: 'حريق' })).toBeTruthy();
  });
});

describe('FR-007 report details step', () => {
  it('FR-007 submit is blocked without a description; the error is shown as text', async () => {
    await openStepTwo();

    await submit();

    expect(await screen.findByText(resources.ar.validation.required)).toBeTruthy();
    expect(createCalls()).toHaveLength(0);
  });

  it('FR-007 sends report_type_id, description, location_text and the GPS point as JSON', async () => {
    // Undetermined permission: the localized explanation comes first, then the system prompt.
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('undetermined'));
    // Granting in the system prompt is what the OS reports from then on.
    jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(async () => {
      jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
      return permission('granted');
    });
    jest.mocked(Alert.alert).mockImplementation((_title, _body, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    await openStepTwo();
    await typeDescription('  حريق في مطبخ شقة سكنية  ');
    await fireEvent.changeText(screen.getByLabelText(ar.locationDescription), 'المزة، فيلات غربية');

    await fireEvent.press(screen.getByRole('button', { name: ar.myCurrentLocation }));
    expect(await screen.findByText(ar.locationAttached)).toBeTruthy();
    expect(Alert.alert).toHaveBeenCalledWith(
      resources.ar.mobile.permissions.location.title,
      resources.ar.mobile.permissions.location.body,
      expect.any(Array),
    );
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();

    await submit();

    await waitFor(() => expect(createCalls()).toHaveLength(1));
    expect(createCalls()[0]).toEqual([
      'post',
      '/me/reports',
      {
        body: {
          report_type_id: 1,
          description: 'حريق في مطبخ شقة سكنية',
          location_text: 'المزة، فيلات غربية',
          location: { latitude: 33.5138, longitude: 36.2765 },
          is_anonymous: false,
        },
      },
    ]);
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(Alert.alert).toHaveBeenCalledWith(ar.submitted);
  });

  it('FR-007 a removed location is not sent, and an empty address is left out', async () => {
    await openStepTwo();
    await typeDescription('دخان كثيف');
    await fireEvent.press(screen.getByRole('button', { name: ar.myCurrentLocation }));
    await fireEvent.press(await screen.findByRole('button', { name: ar.removeLocation }));

    await submit();

    await waitFor(() => expect(createCalls()).toHaveLength(1));
    expect(createCalls()[0]?.[2]).toEqual({
      body: { report_type_id: 1, description: 'دخان كثيف', is_anonymous: false },
    });
  });

  it('FR-007 any integer type id from the API is sent (the contract sets no minimum)', async () => {
    request.mockImplementation(async (...[method, path]: Call) => {
      if (method === 'get' && path === '/report-types') return { data: [{ ...TYPES[0], id: 0 }] };
      if (method === 'post' && path === '/me/reports') return created;
      throw new Error('unexpected');
    });
    await openStepTwo();
    await typeDescription('دخان');

    await submit();

    await waitFor(() => expect(createCalls()).toHaveLength(1));
    expect(createCalls()[0]?.[2]).toMatchObject({ body: { report_type_id: 0 } });
  });

  it('FR-009 the anonymous toggle sends is_anonymous=true and explains the location note', async () => {
    await openStepTwo();
    await typeDescription('نشاط مشبوه');

    await fireEvent(screen.getByTestId('anonymous-switch'), 'valueChange', true);
    // The location note appears only once a GPS point is attached (Q3).
    expect(screen.queryByText(ar.anonymousLocationNote)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: ar.myCurrentLocation }));
    expect(await screen.findByText(ar.anonymousLocationNote)).toBeTruthy();
    await submit();

    await waitFor(() => expect(createCalls()).toHaveLength(1));
    expect(createCalls()[0]?.[2]).toMatchObject({ body: { is_anonymous: true } });
  });

  it('FR-007 location permission denied shows the localized message and the report can still be sent', async () => {
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('denied', false));
    jest.mocked(Location.getCurrentPositionAsync).mockClear();
    await openStepTwo();
    await typeDescription('تسرب غاز في البناء');

    await fireEvent.press(screen.getByRole('button', { name: ar.myCurrentLocation }));

    expect(await screen.findByText(resources.ar.mobile.permissions.location.denied)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: resources.ar.mobile.permissions.openSettings }),
    ).toBeTruthy();
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();

    await submit();
    await waitFor(() => expect(createCalls()).toHaveLength(1));
    expect(createCalls()[0]?.[2]).toEqual({
      body: { report_type_id: 1, description: 'تسرب غاز في البناء', is_anonymous: false },
    });
  });

  it('FR-007 a location that cannot be read shows the localized message', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error('no fix'));
    await openStepTwo();

    await fireEvent.press(screen.getByRole('button', { name: ar.myCurrentLocation }));

    expect(await screen.findByText(ar.locationUnavailable)).toBeTruthy();
  });

  it('FR-007 "Change" returns to the type step and keeps the description', async () => {
    await openStepTwo();
    await typeDescription('وصف أولي');

    await fireEvent.press(screen.getByRole('button', { name: ar.change }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'تسرب غاز' }));
    await fireEvent.press(screen.getByRole('button', { name: ar.continue }));

    expect(await screen.findByDisplayValue('وصف أولي')).toBeTruthy();
    expect(screen.getByText('تسرب غاز')).toBeTruthy();
  });
});

describe('FR-007 server errors', () => {
  it('FR-007 422 field errors land under their fields', async () => {
    createResult = async () => {
      throw apiError(422, 'validation_failed', {
        errors: { description: ['الوصف غير صالح.'], location_text: ['العنوان طويل جداً.'] },
      });
    };
    await openStepTwo();
    await typeDescription('x');
    await submit();

    expect(await screen.findByText('الوصف غير صالح.')).toBeTruthy();
    expect(screen.getByText('العنوان طويل جداً.')).toBeTruthy();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('FR-007 sos_type_not_allowed lands under the type field', async () => {
    createResult = async () => {
      throw apiError(422, 'sos_type_not_allowed');
    };
    await openStepTwo();
    await typeDescription('x');
    await submit();

    expect(await screen.findAllByText(resources.ar.errors.sos_type_not_allowed)).not.toHaveLength(
      0,
    );
    expect(screen.getByTestId('type-error')).toHaveTextContent(
      resources.ar.errors.sos_type_not_allowed,
    );
  });

  it('FR-007 429 shows the retry time and offline shows the no-connection message', async () => {
    createResult = async () => {
      throw new ApiError({
        status: 429,
        code: 'rate_limited',
        message: 'rate_limited',
        request_id: 'req-1',
        retryAfterSeconds: 30,
      });
    };
    await openStepTwo();
    await typeDescription('x');
    await submit();
    expect(
      await screen.findByText(fill(resources.ar.mobile.errors.rateLimitedRetry, { seconds: 30 })),
    ).toBeTruthy();

    createResult = async () => {
      throw apiError(0, 'network_error');
    };
    await submit();
    expect(await screen.findByText(resources.ar.errors.network_error)).toBeTruthy();
    // Not queued offline: exactly the two attempts the user made.
    expect(createCalls()).toHaveLength(2);
  });

  it('FR-007 413 payload_too_large shows the localized form-level message and is not replayed (S3 A02)', async () => {
    createResult = async () => {
      throw apiError(413, 'payload_too_large');
    };
    await openStepTwo();
    await typeDescription('x');
    await submit();

    expect(await screen.findByText(resources.ar.errors.payload_too_large)).toBeTruthy();
    expect(screen.queryByTestId('type-error')).toBeNull();
    expect(mockRouter.back).not.toHaveBeenCalled();
    // S3 A02: the manual POST is never replayed automatically.
    expect(createCalls()).toHaveLength(1);
  });
});

describe('NFR-022 report form languages and theme', () => {
  it('NFR-022 renders in English (LTR) and Dark; type names stay as stored (S2 Q12)', async () => {
    await act(async () => {
      useThemeStore.getState().setPreference('dark');
      useLanguageStore.getState().setLanguage('en');
    });
    await renderApp(<NewReportScreen />);

    expect(await screen.findByText(en.type)).toBeTruthy();
    expect(screen.getByText(fill(en.step, { step: 1, total: 2 }))).toBeTruthy();
    expect(await screen.findByRole('radio', { name: 'حريق' })).toBeTruthy();
    expect(
      screen.getByText(fill(en.suggestedAuthority, { authority: 'الدفاع المدني' })),
    ).toBeTruthy();
  });
});
