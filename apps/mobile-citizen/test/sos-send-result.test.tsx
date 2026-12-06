// S5 P3 (T6): what happens after the countdown sends POST /me/reports/sos (plan §D, Q6):
// 201/200 open the sent screen, offline / 429 / 5xx / timeout / 401 / 422 show the error panel
// (no design, needs review), and "Try again" resends at once with the same Idempotency-Key and
// body, never with a new countdown. API, location, AppState, BackHandler and AccessibilityInfo
// are replaced; the clock is Jest's fake clock.
import { ApiError } from '@istigaba/api-client';
import { resources } from '@istigaba/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderHook, screen } from '@testing-library/react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import type { ReactNode } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus, BackHandler } from 'react-native';
import { SosCountdownScreen } from '../src/features/sos';
import { sosApi, type CitizenReport } from '../src/features/sos/api/sos.api';
import { useSosFlow } from '../src/features/sos/hooks/useSosFlow';
import { useLanguageStore } from '../src/stores/language.store';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = {
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const ar = resources.ar;
const en = resources.en;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LIVE = { latitude: 33.5024, longitude: 36.2493 };
const START = Date.UTC(2026, 11, 6, 10, 0, 0);
const REPORT: CitizenReport = {
  id: '5e2a91c7-1111-4222-8333-444455556666',
  source: 'sos',
  report_type: { id: 1, name: 'SOS عام', category: 'طوارئ' },
  is_anonymous: false,
  status: 'received',
  severity: 'critical',
  location: LIVE,
  created_at: new Date(START + 5_000).toISOString(),
  timeline: [{ status: 'received', changed_at: new Date(START + 5_000).toISOString() }],
  attachments: [],
} as CitizenReport;

const permission = (status: string) =>
  ({ status, granted: status === 'granted', canAskAgain: true, expires: 'never' }) as never;
const fix = (point: { latitude: number; longitude: number }, timestamp: number) =>
  ({ coords: { ...point, accuracy: 15 }, timestamp }) as never;
const never = <T,>() => new Promise<T>(() => {});
const apiError = (status: number, code: string, extra: { retryAfterSeconds?: number } = {}) =>
  new ApiError({ status, code, message: `SQLSTATE raw ${code}`, request_id: 'req-9', ...extra });

let appStateListener: ((state: AppStateStatus) => void) | null = null;
type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
let backListener: BackListener | null = null;
let createSpy: jest.SpyInstance;
let queryClient: ReturnType<typeof useQueryClient> | null = null;

function CaptureClient({ children }: { children: ReactNode }) {
  queryClient = useQueryClient();
  return <>{children}</>;
}

function setAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}
async function moveAppTo(state: AppStateStatus) {
  setAppState(state);
  await act(async () => appStateListener?.(state));
}
async function flush() {
  for (let round = 0; round < 5; round += 1) {
    await act(() => jest.advanceTimersByTimeAsync(0));
  }
}
const advance = async (ms: number) => {
  await act(() => jest.advanceTimersByTimeAsync(ms));
  await flush();
};
const pressBack = async () => {
  let handled: boolean | null | undefined;
  await act(async () => {
    handled = backListener?.({} as Parameters<BackListener>[0]);
  });
  return handled;
};

/** Renders the SOS screen and lets the 5 s countdown reach zero (the first send). */
async function sendSos(language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  const view = await renderApp(
    <CaptureClient>
      <SosCountdownScreen />
    </CaptureClient>,
  );
  await flush();
  await advance(5_000);
  await flush();
  return view;
}

const sentBody = (call = 0) => createSpy.mock.calls[call]?.[0] as Record<string, unknown>;
const sentKey = (call = 0) => createSpy.mock.calls[call]?.[1] as string;
type ErrorCopy = { mobile: { sos: { errors: { retry: string; backHome: string } } } };
const retryButton = (lang: ErrorCopy = ar) =>
  screen.queryByRole('button', { name: lang.mobile.sos.errors.retry });
const homeButton = (lang: ErrorCopy = ar) =>
  screen.queryByRole('button', { name: lang.mobile.sos.errors.backHome });
const sentRoute = { pathname: '/sos/sent/[id]', params: { id: REPORT.id } };
/** AsyncStorage may hold the theme and language only: no SOS attempt, report or location. */
const storedSosData = (setItem: jest.SpyInstance) =>
  setItem.mock.calls.filter(([key, value]: [string, string]) =>
    /sos|report|location|idempotency|36\.2493/i.test(`${key} ${value}`),
  );

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  jest.useFakeTimers({ now: START });
  queryClient = null;
  mockRouter.back.mockClear();
  mockRouter.replace.mockClear();
  mockRouter.dismissTo.mockClear();
  mockRouter.canGoBack.mockReturnValue(true);

  jest.spyOn(sosApi, 'getPublicSettings').mockImplementation(() => never());
  createSpy = jest.spyOn(sosApi, 'create').mockResolvedValue(REPORT);

  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.getCurrentPositionAsync).mockReset();
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue(fix(LIVE, START));
  jest.mocked(Location.getLastKnownPositionAsync).mockReset();
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);

  setAppState('active');
  appStateListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (state: AppStateStatus) => void;
    return { remove: () => (appStateListener = null) } as never;
  });
  backListener = null;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, listener) => {
    backListener = listener;
    return { remove: () => (backListener = null) } as never;
  });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
});

describe('FR-006 SOS send: success (201 created, 200 replay)', () => {
  it('FR-006 201: sending → sent; replaces the countdown with the sent screen of the returned report', async () => {
    let resolve: (report: CitizenReport) => void = () => {};
    createSpy.mockImplementation(() => new Promise((r) => (resolve = r)));
    await sendSos();
    expect(screen.getByText(ar.mobile.sos.countdown.sending)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();

    await act(async () => resolve(REPORT));
    await flush();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
  });

  it('FR-006 200 (idempotent replay) is a success too, not an error', async () => {
    // sosApi resolves with the body for any 2xx; the status itself is covered in sos-api.test.ts.
    createSpy.mockResolvedValue({ ...REPORT });
    await sendSos();
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
    expect(homeButton()).toBeNull();
    expect(retryButton()).toBeNull();
  });

  it('FR-006 the returned report is cached for the sent screen and tracking (no copy elsewhere)', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    await sendSos();
    expect(queryClient?.getQueryData(['my-reports', 'detail', REPORT.id])).toEqual(REPORT);
    expect(storedSosData(setItem)).toEqual([]);
  });

  it('FR-006 a success that arrives after the user left the screen navigates nowhere', async () => {
    let resolve: (report: CitizenReport) => void = () => {};
    createSpy.mockImplementation(() => new Promise((r) => (resolve = r)));
    const view = await sendSos();
    await view.unmount();
    await act(async () => resolve(REPORT));
    await flush();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('FR-006 SOS send: offline fails fast and is never queued', () => {
  it('FR-006 no connection: the localized offline message at once, Try again and Back to home', async () => {
    createSpy.mockRejectedValue(apiError(0, 'network_error'));
    await sendSos();
    expect(screen.getByText(ar.mobile.sos.errors.offline)).toBeTruthy();
    expect(retryButton()).toBeTruthy();
    expect(homeButton()).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      ar.mobile.sos.errors.offline,
    );
  });

  it('FR-006 offline: nothing is stored or sent later, even when the app returns or time passes', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    createSpy.mockRejectedValue(apiError(0, 'network_error'));
    await sendSos();
    await moveAppTo('background');
    await moveAppTo('active');
    await advance(10 * 60_000);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(storedSosData(setItem)).toEqual([]);
    expect(screen.queryByText('5')).toBeNull();
  });

  it('FR-006 a timeout (status 0) shows Try again; Try again resends at once with the same key', async () => {
    createSpy.mockRejectedValueOnce(apiError(0, 'network_error')).mockResolvedValueOnce(REPORT);
    await sendSos();
    await fireEvent.press(retryButton()!);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(sentKey(1)).toBe(sentKey(0));
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
  });
});

describe('FR-006 SOS send: server error and Try again (Q6, D-10)', () => {
  it('FR-006 503: the localized failure, Try again and Back to home; never the raw server text', async () => {
    createSpy.mockRejectedValue(apiError(503, 'internal_error'));
    await sendSos();
    expect(screen.getByText(ar.mobile.sos.errors.failed)).toBeTruthy();
    expect(retryButton()).toBeTruthy();
    expect(homeButton()).toBeTruthy();
    expect(screen.queryByText(/SQLSTATE/)).toBeNull();
  });

  it('FR-006 Try again sends at once with the same Idempotency-Key and the same body, without a countdown', async () => {
    createSpy.mockRejectedValueOnce(apiError(503, 'internal_error')).mockResolvedValueOnce(REPORT);
    await sendSos();
    // The live fix changes after the first send: the retry still carries the original point.
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockResolvedValue(fix({ latitude: 1, longitude: 2 }, Date.now()));

    await fireEvent.press(retryButton()!);
    // No new countdown: neither the heading nor a digit appears, the request goes out at once.
    expect(screen.queryByText(ar.mobile.sos.countdown.heading)).toBeNull();
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(sentKey(1)).toMatch(UUID_V4);
    expect(sentKey(1)).toBe(sentKey(0));
    expect(sentBody(1)).toEqual(sentBody(0));
    expect(sentBody(1)).toEqual({ location: LIVE });
    await flush();
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
  });

  it('FR-006 while the retry is in flight the sending state shows and a second press sends nothing', async () => {
    createSpy
      .mockRejectedValueOnce(apiError(500, 'internal_error'))
      .mockImplementation(() => never());
    await sendSos();
    const button = retryButton()!;
    await fireEvent.press(button);
    await fireEvent.press(button);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByText(ar.mobile.sos.countdown.sending)).toBeTruthy();
    expect(retryButton()).toBeNull();
    expect(await pressBack()).toBe(true);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('FR-006 two retry calls in the same frame send one request (in-flight guard)', async () => {
    createSpy
      .mockRejectedValueOnce(apiError(503, 'internal_error'))
      .mockImplementation(() => never());
    const { result } = await renderHook(() =>
      useSosFlow({ timeoutSeconds: 5, resolveLocation: () => LIVE }),
    );
    await advance(5_000);
    expect(result.current.state.phase).toBe('failed');

    let accepted: boolean[] = [];
    await act(async () => {
      accepted = [result.current.retry(), result.current.retry(), result.current.retry()];
    });
    expect(accepted).toEqual([true, false, false]);
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(sentKey(1)).toBe(sentKey(0));
    expect(result.current.state.phase).toBe('sending');
  });

  it('FR-006 retry does nothing after a final error or before any failure', async () => {
    createSpy.mockRejectedValueOnce(apiError(422, 'anonymous_sos_not_allowed'));
    const { result } = await renderHook(() =>
      useSosFlow({ timeoutSeconds: 5, resolveLocation: () => null }),
    );
    let early = true;
    await act(async () => {
      early = result.current.retry();
    });
    expect(early).toBe(false);
    await advance(5_000);
    let late = true;
    await act(async () => {
      late = result.current.retry();
    });
    expect(late).toBe(false);
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 a retry that answers 200 (replay of the first, lost answer) opens the sent screen once', async () => {
    createSpy.mockRejectedValueOnce(apiError(502, 'unknown_error')).mockResolvedValueOnce(REPORT);
    await sendSos();
    await fireEvent.press(retryButton()!);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
  });

  it('FR-006 a retry that fails again shows the error again and keeps the same key for the next try', async () => {
    createSpy
      .mockRejectedValueOnce(apiError(503, 'internal_error'))
      .mockRejectedValueOnce(apiError(0, 'network_error'))
      .mockResolvedValueOnce(REPORT);
    await sendSos();
    await fireEvent.press(retryButton()!);
    await flush();
    expect(screen.getByText(ar.mobile.sos.errors.offline)).toBeTruthy();
    await fireEvent.press(retryButton()!);
    await flush();
    expect(new Set([sentKey(0), sentKey(1), sentKey(2)]).size).toBe(1);
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
  });

  it('FR-006 Back to home and Android back leave the error without sending', async () => {
    createSpy.mockRejectedValue(apiError(503, 'internal_error'));
    await sendSos();
    await fireEvent.press(homeButton()!);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(await pressBack()).toBe(true);
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(2);
    expect(createSpy).toHaveBeenCalledTimes(1);
  });
});

describe('FR-006 NFR-011 SOS send: 429 rate limit', () => {
  it('FR-006 NFR-011 429 with Retry-After: the wait is shown and Try again stays disabled until it passes', async () => {
    createSpy
      .mockRejectedValueOnce(apiError(429, 'rate_limited', { retryAfterSeconds: 30 }))
      .mockResolvedValueOnce(REPORT);
    await sendSos();
    expect(screen.getByText('طلبات كثيرة. حاول مجدداً بعد 30 ثانية.')).toBeTruthy();
    const button = () => retryButton()!;
    expect(button().props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button());
    expect(createSpy).toHaveBeenCalledTimes(1);

    await advance(29_000);
    expect(screen.getByText('طلبات كثيرة. حاول مجدداً بعد 1 ثانية.')).toBeTruthy();
    expect(button().props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button());
    expect(createSpy).toHaveBeenCalledTimes(1);

    await advance(1_000);
    expect(button().props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(button());
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(sentKey(1)).toBe(sentKey(0));
    expect(mockRouter.replace).toHaveBeenCalledWith(sentRoute);
  });

  it('FR-006 NFR-011 429 in English uses the plural message with the server seconds', async () => {
    createSpy.mockRejectedValue(apiError(429, 'rate_limited', { retryAfterSeconds: 12 }));
    await sendSos('en');
    expect(screen.getByText('Too many requests. Try again in 12 seconds.')).toBeTruthy();
  });

  it('FR-006 NFR-011 429 without Retry-After shows the general message and guesses no wait', async () => {
    createSpy.mockRejectedValue(apiError(429, 'rate_limited'));
    await sendSos();
    expect(screen.getByText(ar.errors.rate_limited)).toBeTruthy();
    expect(retryButton()!.props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('FR-006 NFR-011 Retry-After: 0 (what Prism sends) allows Try again at once with the general message', async () => {
    createSpy
      .mockRejectedValueOnce(apiError(429, 'rate_limited', { retryAfterSeconds: 0 }))
      .mockResolvedValueOnce(REPORT);
    await sendSos();
    expect(screen.getByText(ar.errors.rate_limited)).toBeTruthy();
    await fireEvent.press(retryButton()!);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(sentKey(1)).toBe(sentKey(0));
  });

  it('FR-006 NFR-011 the wait follows the clock even if the app was in the background', async () => {
    createSpy.mockRejectedValueOnce(apiError(429, 'rate_limited', { retryAfterSeconds: 30 }));
    await sendSos();
    await moveAppTo('background');
    jest.setSystemTime(Date.now() + 31_000);
    await moveAppTo('active');
    await advance(1_000);
    expect(retryButton()!.props.accessibilityState).toMatchObject({ disabled: false });
  });
});

describe('FR-006 FR-009 SOS send: final errors (401, 422)', () => {
  it('FR-006 401: the localized session message, no Try again, Back to home', async () => {
    createSpy.mockRejectedValue(apiError(401, 'unauthenticated'));
    await sendSos();
    expect(screen.getByText(ar.errors.unauthenticated)).toBeTruthy();
    expect(retryButton()).toBeNull();
    expect(homeButton()).toBeTruthy();
    expect(screen.queryByText(/SQLSTATE/)).toBeNull();
  });

  it('FR-006 FR-009 422 anonymous_sos_not_allowed: the localized message, no Try again, no automatic resend', async () => {
    createSpy.mockRejectedValue(apiError(422, 'anonymous_sos_not_allowed'));
    await sendSos();
    expect(screen.getByText(ar.errors.anonymous_sos_not_allowed)).toBeTruthy();
    expect(retryButton()).toBeNull();
    await advance(60_000);
    await moveAppTo('background');
    await moveAppTo('active');
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 422 with a code this client does not know shows the general message, never raw text', async () => {
    createSpy.mockRejectedValue(apiError(422, 'brand_new_code'));
    await sendSos('en');
    expect(screen.getByText(en.errors.unknown_error)).toBeTruthy();
    expect(screen.queryByText(/SQLSTATE|brand_new_code/)).toBeNull();
    expect(retryButton(en)).toBeNull();
    expect(homeButton(en)).toBeTruthy();
  });
});
