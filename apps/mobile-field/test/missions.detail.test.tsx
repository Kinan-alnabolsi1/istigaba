// S7 P2: mission detail, read only (FR-031, NFR-013, NFR-022; designs 03, 04, 05, 07), against a
// mocked API client in the contract shape (getFieldAssignment, FieldAssignment, FieldReporter,
// AttachmentOut). Owner decisions (docs/plans/S7-mobile.md §10.3): Q3 images in an in-app viewer,
// video/audio through the system, no duration; Q4 "Directions" opens the system maps app, no map;
// Q7 neutral cancelled text; Q13 localized "Anonymous Reporter" label, never another reporter field.
// Not in P2: transition buttons and the footnote (P3, missions.transitions.test.tsx), field actions
// and "Back to missions" on a completed mission (P4), realtime (P7).
import type { Schema } from '@istigaba/api-types';
import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import type * as ReactModule from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import MissionDetailRoute from '../app/missions/[assignmentId]';
import { MissionsScreen } from '../src/features/missions';
import { missionsApi } from '../src/features/missions/api/missions.api';
import {
  formatCoordinates,
  isolateLtr,
  reportReference,
  shortId,
} from '../src/features/missions/format';
import { api } from '../src/lib/api';
import { directionsUrl } from '../src/services/external-links';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { LRI, PDI, apiError, countOf, isolated, renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof ReactModule>('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(() => effect(), [effect]);
    },
  };
});
jest.mock('expo-linking', () => ({
  ...jest.requireActual<object>('expo-linking'),
  openURL: jest.fn(async () => true),
}));
const openURL = Linking.openURL as jest.Mock;

type Detail = Schema<'FieldAssignment'>;
type Summary = Schema<'FieldAssignmentSummary'>;
type Attachment = Schema<'AttachmentOut'>;

const ar = resources.ar.mobile.missions;
const d = ar.detail;
const en = resources.en.mobile.missions.detail;
const sevAr = resources.ar.mobile.reports.severity;
const light = colorsFor('light', 'field');
const dark = colorsFor('dark', 'field');

const today = (h: number, m: number) => {
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toISOString();
};

function attachment(n: number, file_type: Attachment['file_type']): Attachment {
  return {
    id: `5b2f1d3e-0000-4000-8000-${String(n).padStart(12, '0')}`,
    file_type,
    mime_type: { image: 'image/jpeg', video: 'video/mp4', audio: 'audio/mp4' }[file_type],
    size_bytes: 120000,
    uploaded_at: today(22, 40),
    download_url: `https://files.example.test/signed/${file_type}-${n}?sig=abc`,
  };
}

// The wire value of ReporterAnonymous (openapi.yaml: is_anonymous const true). The generated type
// says is_anonymous: "ReporterAnonymous" (openapi-typescript adds it for the OperationsReporter
// discriminator on a boolean), so the fixture is cast to the real payload (S7-G10, Track A).
const ANONYMOUS = {
  is_anonymous: true,
  display_name: 'Anonymous Reporter',
} as unknown as Detail['reporter'];

// Design 03: a new gas-leak mission, anonymous reporter, no attachments.
const GAS: Detail = {
  id: 'a0000000-0000-4000-8000-00000000000a',
  report_id: 'c41e77a2-2222-4000-8000-000000000002',
  mission_status: 'assigned',
  assigned_at: today(22, 52),
  en_route_at: null,
  on_site_at: null,
  completed_at: null,
  cancelled_at: null,
  report: {
    report_type: { id: 2, category: 'الطوارئ المدنية', name: 'تسرب غاز' },
    severity: 'high',
    status: 'assigned',
    location_text: 'المزة، قرب ساحة المواساة، بناء الياسمين',
    location: { latitude: 33.5061, longitude: 36.2578 },
  },
  description: 'رائحة غاز قوية في مدخل البناء والطابق الأرضي منذ عشر دقائق. السكان بدأوا بالخروج.',
  reporter: ANONYMOUS,
  attachments: [],
};

// Design 04: an en-route fire, identified reporter, one photo and one voice note.
const FIRE: Detail = {
  id: 'a0000000-0000-4000-8000-00000000000b',
  report_id: '0b9f2c4a-1111-4000-8000-000000000001',
  mission_status: 'en_route',
  assigned_at: today(22, 45),
  en_route_at: today(22, 47),
  on_site_at: null,
  completed_at: null,
  cancelled_at: null,
  report: {
    report_type: { id: 1, category: 'الطوارئ المدنية', name: 'حريق' },
    severity: 'critical',
    status: 'en_route',
    location_text: 'المزة، فيلات غربية، بناء 14، الطابق الثالث',
    location: { latitude: 33.5024, longitude: 36.2493 },
  },
  description: 'حريق في مطبخ شقة سكنية. دخان يخرج من النافذة ويوجد أطفال داخل الشقة.',
  reporter: { is_anonymous: false, display_name: 'سارة الأحمد' },
  attachments: [attachment(1, 'image'), attachment(2, 'audio')],
};

// Design 05 and 07: the same fire on site, then completed.
const ON_SITE: Detail = {
  ...FIRE,
  mission_status: 'on_site',
  on_site_at: today(22, 56),
  report: { ...FIRE.report, status: 'on_site' },
};
const COMPLETED: Detail = {
  ...ON_SITE,
  mission_status: 'mission_completed',
  completed_at: today(23, 28),
  report: { ...FIRE.report, status: 'mission_completed' },
};
// No design: cancelled after the unit set off (D-01 reassignment or D-03 early close).
const CANCELLED: Detail = {
  ...FIRE,
  mission_status: 'cancelled',
  cancelled_at: today(22, 50),
  report: { ...FIRE.report, status: 'assigned' },
};

type Options = { path?: Record<string, string>; query?: Record<string, unknown> };
type Call = [string, string, Options | undefined];
let request: jest.Mock;
let detailResult: (id: string) => Promise<unknown>;

function mockApi(detail: Detail = GAS) {
  detailResult = async () => detail;
  request = jest.fn(async (...[method, path, options]: Call) => {
    if (method === 'get' && path === '/field/assignments/{assignmentId}') {
      return detailResult(options?.path?.assignmentId ?? '');
    }
    if (method === 'get' && path === '/field/assignments') {
      const summary: Summary = {
        id: FIRE.id,
        report_id: FIRE.report_id,
        mission_status: FIRE.mission_status,
        assigned_at: FIRE.assigned_at,
        report: FIRE.report,
      };
      return { data: [summary], meta: { page: 1, per_page: 20, total: 1 } };
    }
    throw new Error(`unexpected ${method} ${path}`);
  });
  jest.spyOn(api, 'request').mockImplementation(request as never);
}

const detailCalls = () =>
  request.mock.calls.filter((c: Call) => c[1] === '/field/assignments/{assignmentId}');

async function open(detail: Detail) {
  mockApi(detail);
  mockParams = { assignmentId: detail.id };
  await renderApp(<MissionDetailRoute />);
  await screen.findByText(detail.report.report_type.name);
}

const step = (name: 'assigned' | 'en_route' | 'on_site' | 'completed') =>
  screen.getByTestId(`mission-step-${name}`);
const stepName = (name: 'assigned' | 'en_route' | 'on_site' | 'completed') =>
  String(step(name).props.accessibilityLabel);

let appStateListeners: Set<(state: AppStateStatus) => void>;
function setAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}
async function moveAppTo(state: AppStateStatus) {
  setAppState(state);
  await act(async () => {
    for (const listener of [...appStateListeners]) listener(state);
  });
}

beforeEach(async () => {
  await resetAll();
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  openURL.mockReset();
  openURL.mockResolvedValue(true);
  setAppState('active');
  appStateListeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.add(fn);
    return { remove: () => appStateListeners.delete(fn) } as never;
  });
  await signInAs('Field Unit Representative', {
    field_unit: { id: 3, name: 'إطفاء المزة 3', unit_type: 'الدفاع المدني' },
  });
  mockApi();
});

describe('FR-031 mission detail api', () => {
  it('FR-031 reads one assignment of the unit on the contract path', async () => {
    await expect(missionsApi.get(GAS.id)).resolves.toEqual(GAS);
    expect(request.mock.calls.map((c: Call) => [c[0], c[1], c[2]])).toEqual([
      ['get', '/field/assignments/{assignmentId}', { path: { assignmentId: GAS.id } }],
    ]);
  });

  it('FR-031 a mission card opens its detail route', async () => {
    await renderApp(<MissionsScreen />);
    const card = await screen.findByTestId(`mission-${FIRE.id}`);
    expect(card).toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(card);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/missions/[assignmentId]',
      params: { assignmentId: FIRE.id },
    });
  });
});

describe('FR-031 mission detail views (designs 03, 04, 05, 07)', () => {
  it('FR-031 a new mission (design 03): title, status chip, summary, anonymous reporter, stepper, location, no attachments', async () => {
    await open(GAS);
    expect(detailCalls()[0]?.[2]).toEqual({ path: { assignmentId: GAS.id } });
    expect(screen.getByRole('header', { name: d.titleAssigned })).toBeTruthy();
    expect(d.titleAssigned).toBe('مهمة جديدة');
    expect(within(screen.getByTestId('mission-status-badge')).getByText(ar.status.assigned));

    const summary = within(screen.getByTestId('mission-summary'));
    expect(summary.getByText('تسرب غاز')).toBeTruthy();
    expect(summary.getByText(`الطوارئ المدنية · ${isolated('#C41E77A2')}`)).toBeTruthy();
    expect(summary.getByText(`الخطورة: ${sevAr.high}`)).toBeTruthy();
    expect(summary.getByText(GAS.description ?? '')).toBeTruthy();
    expect(summary.getByText(d.reporter)).toBeTruthy();
    // Q13: the localized label, not the contract's English const.
    expect(summary.getByText(d.anonymousReporter)).toBeTruthy();
    expect(d.anonymousReporter).toBe('مبلّغ مجهول');
    expect(screen.queryByText('Anonymous Reporter')).toBeNull();
    expect(summary.getByTestId('reporter-anonymous')).toBeTruthy();

    expect(within(step('assigned')).getByText('22:52')).toBeTruthy();
    for (const name of ['en_route', 'on_site', 'completed'] as const) {
      expect(within(step(name)).getByText('—')).toBeTruthy();
    }

    const location = within(screen.getByTestId('mission-location-card'));
    expect(location.getByText('المزة، قرب ساحة المواساة، بناء الياسمين')).toBeTruthy();
    expect(location.getByText(isolated('33.5061, 36.2578'))).toBeTruthy();
    expect(location.getByRole('button', { name: d.directions })).toBeTruthy();
    expect(screen.getByText(d.noAttachments)).toBeTruthy();
    // No map until a dev build with MapLibre (Q4). Since P3 only the next step (en route) is
    // offered; the transition rules are tested in missions.transitions.test.tsx.
    expect(screen.queryByTestId('mission-map')).toBeNull();
    expect(screen.queryByRole('button', { name: /وصلنا|اكتملت/ })).toBeNull();
  });

  it('FR-031 an en-route mission (design 04): active title, identified reporter name only, two steps reached, attachments', async () => {
    await open(FIRE);
    expect(screen.getByRole('header', { name: d.titleActive })).toBeTruthy();
    expect(d.titleActive).toBe('مهمة جارية');
    const summary = within(screen.getByTestId('mission-summary'));
    expect(summary.getByText('سارة الأحمد')).toBeTruthy();
    expect(summary.getByTestId('reporter-identified')).toBeTruthy();
    expect(summary.queryByTestId('reporter-anonymous')).toBeNull();

    expect(within(step('assigned')).getByText('22:45')).toBeTruthy();
    expect(within(step('en_route')).getByText('22:47')).toBeTruthy();
    expect(within(step('on_site')).getByText('—')).toBeTruthy();

    expect(screen.getByRole('header', { name: d.attachments })).toBeTruthy();
    expect(screen.getByRole('button', { name: d.attachmentType.image })).toBeTruthy();
    expect(screen.getByRole('button', { name: d.attachmentType.audio })).toBeTruthy();
    // S7-G8: no voice duration in AttachmentOut, so none is shown.
    const voice = screen.getByRole('button', { name: d.attachmentType.audio });
    expect(within(voice).queryByText(/\d:\d\d/)).toBeNull();
    expect(screen.queryByText(d.noAttachments)).toBeNull();
  });

  it('FR-031 an on-site mission (design 05) reaches three steps', async () => {
    await open(ON_SITE);
    expect(screen.getByRole('header', { name: d.titleActive })).toBeTruthy();
    expect(within(step('on_site')).getByText('22:56')).toBeTruthy();
    expect(within(step('completed')).getByText('—')).toBeTruthy();
    expect(within(screen.getByTestId('mission-status-badge')).getByText(ar.status.on_site));
  });

  it('FR-031 a completed mission (design 07): compact summary with the location line, every step reached', async () => {
    await open(COMPLETED);
    expect(screen.getByRole('header', { name: d.titleCompleted })).toBeTruthy();
    expect(d.titleCompleted).toBe('مهمة مكتملة');
    expect(
      within(screen.getByTestId('mission-status-badge')).getByText(ar.status.mission_completed),
    );
    const summary = within(screen.getByTestId('mission-summary'));
    expect(summary.getByText('المزة، فيلات غربية، بناء 14، الطابق الثالث')).toBeTruthy();
    // Design 07: no description, reporter, location card or attachments on the completed view.
    expect(summary.queryByText(FIRE.description ?? '')).toBeNull();
    expect(summary.queryByText(d.reporter)).toBeNull();
    expect(screen.queryByTestId('mission-location-card')).toBeNull();
    expect(screen.queryByRole('header', { name: d.attachments })).toBeNull();
    expect(within(step('completed')).getByText('23:28')).toBeTruthy();
  });

  it('FR-031 a cancelled mission (no design): cancelled title, neutral notice (Q7), only the reached steps', async () => {
    await open(CANCELLED);
    expect(screen.getByRole('header', { name: d.titleCancelled })).toBeTruthy();
    expect(within(screen.getByTestId('mission-status-badge')).getByText(ar.status.cancelled));
    expect(screen.getByText(d.cancelledNotice)).toBeTruthy();
    expect(within(step('assigned')).getByText('22:45')).toBeTruthy();
    expect(within(step('en_route')).getByText('22:47')).toBeTruthy();
    expect(within(step('on_site')).getByText('—')).toBeTruthy();
    expect(stepName('en_route')).toContain(d.stepState.done);
    expect(stepName('on_site')).toContain(d.stepState.pending);
    // No step is "current" on a cancelled mission.
    for (const name of ['assigned', 'en_route', 'on_site', 'completed'] as const) {
      expect(stepName(name)).not.toContain(d.stepState.current);
    }
  });

  it('NFR-022 each step announces its name, time and state (never shape or colour alone)', async () => {
    await open(FIRE);
    expect(screen.getByLabelText(d.progressLabel)).toBeTruthy();
    expect(stepName('assigned')).toContain(d.step.assigned);
    expect(stepName('assigned')).toContain('22:45');
    expect(stepName('assigned')).toContain(d.stepState.done);
    expect(stepName('en_route')).toContain(d.stepState.current);
    expect(stepName('on_site')).toContain(d.stepState.pending);
    expect(stepName('completed')).toContain(d.step.completed);
  });

  it('FR-031 a missing description, location or attachment list draws no empty rows', async () => {
    const bare: Detail = {
      ...GAS,
      description: '   ',
      report: { ...GAS.report, severity: null, location_text: null, location: null },
    };
    await open(bare);
    expect(screen.getByText(ar.severityNone)).toBeTruthy();
    expect(screen.queryByTestId('mission-description')).toBeNull();
    expect(screen.queryByTestId('mission-location-card')).toBeNull();
    expect(screen.queryByText('null')).toBeNull();
  });

  it('FR-031 an address without coordinates shows the text but no coordinates and no Directions', async () => {
    await open({ ...GAS, report: { ...GAS.report, location: null } });
    const location = within(screen.getByTestId('mission-location-card'));
    expect(location.getByText('المزة، قرب ساحة المواساة، بناء الياسمين')).toBeTruthy();
    expect(location.queryByText(/33\.5061/)).toBeNull();
    expect(location.queryByRole('button', { name: d.directions })).toBeNull();
  });
});

describe('FR-031 directions and attachments (owner Q3, Q4)', () => {
  it('FR-031 directionsUrl uses geo: on Android and maps: on iOS with the incident coordinates', () => {
    const point = { latitude: 33.5061, longitude: 36.2578 };
    expect(directionsUrl(point, 'android')).toBe('geo:33.5061,36.2578?q=33.5061,36.2578');
    expect(directionsUrl(point, 'ios')).toBe('maps:?daddr=33.5061,36.2578');
  });

  it('FR-031 Directions opens the system maps app; a failure shows a localized message', async () => {
    await open(GAS);
    await fireEvent.press(screen.getByRole('button', { name: d.directions }));
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(String(openURL.mock.calls[0]?.[0])).toMatch(/^(geo|maps):.*33\.5061,36\.2578/);

    openURL.mockRejectedValueOnce(new Error('no maps app'));
    await fireEvent.press(screen.getByRole('button', { name: d.directions }));
    expect(await screen.findByText(d.directionsFailed)).toBeTruthy();
  });

  it('FR-031 a photo opens in the in-app viewer with its signed url, and the viewer closes', async () => {
    await open(FIRE);
    await fireEvent.press(screen.getByRole('button', { name: d.attachmentType.image }));
    const image = await screen.findByTestId('attachment-viewer-image');
    expect(image.props.source).toEqual({ uri: FIRE.attachments[0]?.download_url });
    expect(openURL).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: d.closeViewer }));
    await waitFor(() => expect(screen.queryByTestId('attachment-viewer-image')).toBeNull());
  });

  it('FR-031 video and audio open through the system; a failure shows a localized message', async () => {
    await open({ ...FIRE, attachments: [attachment(3, 'video'), attachment(4, 'audio')] });
    await fireEvent.press(screen.getByRole('button', { name: d.attachmentType.video }));
    expect(openURL).toHaveBeenLastCalledWith('https://files.example.test/signed/video-3?sig=abc');
    openURL.mockRejectedValueOnce(new Error('no player'));
    await fireEvent.press(screen.getByRole('button', { name: d.attachmentType.audio }));
    expect(openURL).toHaveBeenLastCalledWith('https://files.example.test/signed/audio-4?sig=abc');
    expect(await screen.findByText(d.attachmentFailed)).toBeTruthy();
  });
});

describe('FR-031 mission detail navigation and errors', () => {
  it('FR-031 the back arrow goes back (mirrored for RTL)', async () => {
    await open(GAS);
    const back = screen.getByRole('button', { name: d.back });
    expect(within(back).getByTestId('back-arrow-right', { includeHiddenElements: true }));
    await fireEvent.press(back);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('FR-031 a 404 (not this unit, or gone) says not found, is not retried, refreshes the list and offers the way back', async () => {
    const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    mockApi();
    detailResult = async () => {
      throw apiError(404, 'not_found');
    };
    mockParams = { assignmentId: GAS.id };
    await renderApp(<MissionDetailRoute />);
    expect(await screen.findByText(resources.ar.errors.not_found)).toBeTruthy();
    expect(detailCalls()).toHaveLength(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['missions', 'list'] });
    await fireEvent.press(screen.getByRole('button', { name: d.backToMissions }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(screen.queryByText(GAS.report.report_type.name)).toBeNull();
  });

  it('FR-031 a network failure shows the load error, and retry loads the mission', async () => {
    let fail = true;
    mockApi();
    detailResult = async () => {
      if (fail) throw apiError(0, 'network_error');
      return GAS;
    };
    mockParams = { assignmentId: GAS.id };
    await renderApp(<MissionDetailRoute />);
    expect(await screen.findByText(d.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.network_error)).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: resources.ar.common.retry }));
    expect(await screen.findByText('تسرب غاز')).toBeTruthy();
  });

  it('FR-031 a 403 shows the localized forbidden message', async () => {
    mockApi();
    detailResult = async () => {
      throw apiError(403, 'forbidden');
    };
    mockParams = { assignmentId: GAS.id };
    await renderApp(<MissionDetailRoute />);
    expect(await screen.findByText(d.loadError, {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText(resources.ar.errors.forbidden)).toBeTruthy();
  });

  it('FR-031 the open mission refetches when the app returns to the foreground (no polling)', async () => {
    await open(GAS);
    expect(detailCalls()).toHaveLength(1);
    await moveAppTo('background');
    detailResult = async () => FIRE;
    await moveAppTo('active');
    await waitFor(() => expect(detailCalls()).toHaveLength(2));
    expect(await screen.findByRole('header', { name: d.titleActive })).toBeTruthy();
  });
});

describe('NFR-013 mission detail privacy (H1)', () => {
  const secrets = [
    'Hidden Reporter',
    '+963911111111',
    'hidden@example.com',
    'aa11bb22',
    '33.9999',
    'Pixel 7',
  ];
  const leaks = {
    reporter_id: 'aa11bb22-0000-4000-8000-000000000061',
    reporter_name: 'Hidden Reporter',
    reporter_phone: '+963911111111',
    reporter_email: 'hidden@example.com',
    reporter_location: { latitude: 33.9999, longitude: 36.9999 },
    device_info: 'Pixel 7',
  };

  /** The whole rendered tree: every text, accessibility label and hint. */
  function allLabels(): string {
    return JSON.stringify(screen.toJSON());
  }

  it('NFR-013 an anonymous mission draws and announces no reporter field, even if the payload carries some', async () => {
    const leaky = {
      ...GAS,
      ...leaks,
      reporter: {
        is_anonymous: true,
        display_name: 'Hidden Reporter',
        phone: '+963911111111',
        email: 'hidden@example.com',
      },
    } as unknown as Detail;
    await open(leaky);
    expect(screen.getByText(d.anonymousReporter)).toBeTruthy();
    const labels = allLabels();
    for (const secret of secrets) {
      expect(screen.queryByText(new RegExp(secret.replace('+', '\\+')))).toBeNull();
      expect(labels).not.toContain(secret);
    }
  });

  it('NFR-013 an identified reporter shows the display name only (D-19), never phone or email', async () => {
    const leaky = {
      ...FIRE,
      ...leaks,
      reporter: {
        is_anonymous: false,
        display_name: 'سارة الأحمد',
        phone: '+963911111111',
        email: 'hidden@example.com',
      },
    } as unknown as Detail;
    await open(leaky);
    expect(screen.getByText('سارة الأحمد')).toBeTruthy();
    const labels = allLabels();
    for (const secret of secrets.filter((s) => s !== 'Hidden Reporter')) {
      expect(screen.queryByText(new RegExp(secret.replace('+', '\\+')))).toBeNull();
      expect(labels).not.toContain(secret);
    }
  });

  it('NFR-013 nothing of the mission is written to AsyncStorage (server data stays in the query cache)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    const multiSet = jest.spyOn(AsyncStorage, 'multiSet');
    await open(FIRE);
    const written = JSON.stringify([setItem.mock.calls, multiSet.mock.calls]);
    for (const value of [
      FIRE.id,
      FIRE.report_id,
      FIRE.description ?? '',
      'سارة الأحمد',
      FIRE.report.location_text ?? '',
      '33.5024',
      'files.example.test',
    ]) {
      expect(written).not.toContain(value);
    }
  });
});

describe('NFR-022 bidi isolation of report references and coordinates (P8a)', () => {
  const REPORT_ID = '0b9f2c4a-1111-4000-8000-000000000001';

  it('NFR-022 reportReference isolates "#0B9F2C4A" LTR once and leaves the report id and shortId unchanged', () => {
    expect(reportReference(REPORT_ID)).toBe(`${LRI}#0B9F2C4A${PDI}`);
    expect(countOf(reportReference(REPORT_ID), LRI)).toBe(1);
    expect(countOf(reportReference(REPORT_ID), PDI)).toBe(1);
    // The data and the plain short id never carry isolate characters.
    expect(REPORT_ID).toBe('0b9f2c4a-1111-4000-8000-000000000001');
    expect(shortId(REPORT_ID)).toBe('0B9F2C4A');
  });

  it('NFR-022 isolateLtr wraps once and never isolates an already isolated run again', () => {
    expect(isolateLtr('#0B9F2C4A')).toBe(isolated('#0B9F2C4A'));
    expect(isolateLtr(isolateLtr('#0B9F2C4A'))).toBe(isolated('#0B9F2C4A'));
    expect(isolateLtr(formatCoordinates({ latitude: 1, longitude: 2 }))).toBe(
      isolated('1.0000, 2.0000'),
    );
  });

  it.each([
    [{ latitude: 33.5061, longitude: 36.2578 }, '33.5061, 36.2578'],
    [{ latitude: -33.86882, longitude: 151.20929 }, '-33.8688, 151.2093'],
    [{ latitude: 40.7128, longitude: -74.006 }, '40.7128, -74.0060'],
    [{ latitude: -0.5, longitude: -0.25 }, '-0.5000, -0.2500'],
  ])(
    'NFR-022 formatCoordinates %j keeps latitude, comma, longitude with 4 decimals in one LTR isolate',
    (point, plain) => {
      const text = formatCoordinates(point);
      expect(text).toBe(`${LRI}${plain}${PDI}`);
      expect(countOf(text, LRI)).toBe(1);
      expect(countOf(text, PDI)).toBe(1);
      // The comma sits between latitude and longitude inside the isolate.
      const [lat, lng] = text.slice(1, -1).split(', ');
      expect(Number(lat)).toBeCloseTo(point.latitude, 4);
      expect(Number(lng)).toBeCloseTo(point.longitude, 4);
    },
  );
});

describe('NFR-022 mission detail language, direction and theme', () => {
  it('NFR-022 the detail reads in English (LTR) with the English strings (design 03 en)', async () => {
    useLanguageStore.getState().setLanguage('en');
    await open(GAS);
    expect(screen.getByRole('header', { name: 'New mission' })).toBeTruthy();
    expect(screen.getByText('Anonymous Reporter')).toBeTruthy();
    expect(screen.getByText('Reporter')).toBeTruthy();
    expect(screen.getByText('Severity: High')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Directions' })).toBeTruthy();
    expect(screen.getByText('No attachments with this report.')).toBeTruthy();
    expect(within(step('assigned')).getByText('Assigned')).toBeTruthy();
    const back = screen.getByRole('button', { name: en.back });
    expect(within(back).getByTestId('back-arrow-left', { includeHiddenElements: true }));
    // Arabic server text keeps its own direction inside the English UI.
    expect(screen.getByText(GAS.description ?? '')).toHaveStyle({ writingDirection: 'rtl' });
    expect(screen.getByText('تسرب غاز').props.className).toContain('text-start');
    // Reference and coordinates keep the same LTR isolate in English (no LTR regression).
    const summary = within(screen.getByTestId('mission-summary'));
    expect(summary.getByText(`الطوارئ المدنية · ${isolated('#C41E77A2')}`)).toBeTruthy();
    const location = within(screen.getByTestId('mission-location-card'));
    expect(location.getByText(isolated('33.5061, 36.2578'))).toBeTruthy();
  });

  it('NFR-022 the Arabic summary isolates "#C41E77A2" and the coordinates once each (P8a bidi)', async () => {
    await open(GAS);
    const reference = within(screen.getByTestId('mission-summary')).getByText(/C41E77A2/);
    const refText = String(reference.props.children);
    expect(refText.endsWith(`${LRI}#C41E77A2${PDI}`)).toBe(true);
    expect(countOf(refText, LRI)).toBe(1);
    expect(countOf(refText, PDI)).toBe(1);
    const coords = within(screen.getByTestId('mission-location-card')).getByText(/33\.5061/);
    const coordText = String(coords.props.children);
    // Latitude first, the comma between both values, all inside one LTR run.
    expect(coordText).toBe(`${LRI}33.5061, 36.2578${PDI}`);
    expect(countOf(coordText, LRI)).toBe(1);
    // iOS also honours the LTR writing direction on the coordinates line.
    expect(coords).toHaveStyle({ writingDirection: 'ltr' });
    // The request still uses the plain assignment id.
    expect(detailCalls()[0]?.[2]).toEqual({ path: { assignmentId: GAS.id } });
  });

  it('NFR-022 dark mode uses the dark tokens for the bar and the chips', async () => {
    await act(async () => useThemeStore.getState().setPreference('dark'));
    await open(FIRE);
    expect(screen.getByRole('header', { name: d.titleActive })).toHaveStyle({
      color: dark['field-header-foreground'],
    });
    expect(screen.getByTestId('severity-badge')).toHaveStyle({
      backgroundColor: dark['sev-critical-bg'],
    });
    expect(screen.getByTestId('mission-status-badge')).toHaveStyle({
      backgroundColor: dark['status-progress-bg'],
    });
  });

  it('NFR-022 light mode keeps the light tokens for the chips', async () => {
    await open(FIRE);
    expect(screen.getByTestId('severity-badge')).toHaveStyle({
      backgroundColor: light['sev-critical-bg'],
    });
  });

  it('NFR-022 every mission detail string exists in ar and en and differs between them', () => {
    const flat = (obj: object, prefix = ''): [string, string][] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null
          ? flat(v as object, `${prefix}${k}.`)
          : [[`${prefix}${k}`, String(v)] as [string, string]],
      );
    const arKeys = flat(d);
    const enMap = new Map(flat(en));
    expect(arKeys.map(([k]) => k).sort()).toEqual([...enMap.keys()].sort());
    for (const [key, value] of arKeys) {
      expect(value.trim()).not.toBe('');
      expect(enMap.get(key)).not.toBe(value);
    }
  });
});
