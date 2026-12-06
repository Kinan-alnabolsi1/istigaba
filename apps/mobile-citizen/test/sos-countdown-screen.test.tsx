// S5 P2 (T3, T4, T5): the SOS countdown screen (design 06) and its flow: countdown length (Q2),
// cancel paths, background (decision 5), location (decision 2, Q7), one request with one key, the
// sending state, reduced motion and both languages. API, location, AppState, BackHandler and
// AccessibilityInfo are replaced; the clock is Jest's fake clock.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  type AppStateStatus,
  BackHandler,
  Pressable,
  Text,
} from 'react-native';
import { SosCountdownScreen, usePublicSettings } from '../src/features/sos';
import { sosApi } from '../src/features/sos/api/sos.api';
import { useLanguageStore } from '../src/stores/language.store';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const ar = resources.ar.mobile.sos;
const en = resources.en.mobile.sos;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT = { id: '0b9f2c4a-1111-4222-8333-444455556666', status: 'received' } as never;
const LIVE = { latitude: 33.5024, longitude: 36.2493 };
const CACHED = { latitude: 33.51, longitude: 36.28 };
const START = Date.UTC(2026, 11, 6, 10, 0, 0);

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;
const fix = (point: { latitude: number; longitude: number }, timestamp: number) =>
  ({ coords: { ...point, accuracy: 15 }, timestamp }) as never;
const never = <T,>() => new Promise<T>(() => {});

let appStateListener: ((state: AppStateStatus) => void) | null = null;
type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
let backListener: BackListener | null = null;
let createSpy: jest.SpyInstance;

function setAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}
async function moveAppTo(state: AppStateStatus) {
  setAppState(state);
  await act(async () => appStateListener?.(state));
}
/** Moves the wall clock without running any timer: JS suspended by the OS in the background. */
async function suspendFor(ms: number) {
  jest.setSystemTime(Date.now() + ms);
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

async function renderScreen(language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  const view = await renderApp(<SosCountdownScreen />);
  await flush();
  return view;
}

const sentBody = (call = 0) => createSpy.mock.calls[call]?.[0] as Record<string, unknown>;
const sentKey = (call = 0) => createSpy.mock.calls[call]?.[1] as string;

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  jest.useFakeTimers({ now: START });
  mockRouter.back.mockClear();
  mockRouter.replace.mockClear();
  mockRouter.canGoBack.mockReturnValue(true);

  // Settings never answer unless a test says so: the countdown must not wait for them.
  jest.spyOn(sosApi, 'getPublicSettings').mockImplementation(() => never());
  createSpy = jest.spyOn(sosApi, 'create').mockResolvedValue(REPORT);

  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockClear();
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

describe('FR-006 SOS countdown: length and start (Q2)', () => {
  it('FR-006 starts at once with 5 s while the settings request is still pending, then sends at zero', async () => {
    await renderScreen();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText(ar.countdown.heading)).toBeTruthy();
    expect(createSpy).not.toHaveBeenCalled();

    await advance(1_000);
    expect(screen.getByText('4')).toBeTruthy();
    await advance(1_000);
    expect(screen.getByText('3')).toBeTruthy();
    await advance(2_999);
    expect(createSpy).not.toHaveBeenCalled();
    await advance(1);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 FR-036 a failed settings request still gives a 5 s countdown', async () => {
    jest.spyOn(sosApi, 'getPublicSettings').mockRejectedValue(new Error('offline'));
    await renderScreen();
    expect(screen.getByText('5')).toBeTruthy();
    await advance(5_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 FR-036 a valid cached sos_cancel_timeout_seconds sets the countdown length', async () => {
    jest.spyOn(sosApi, 'getPublicSettings').mockResolvedValue({ sos_cancel_timeout_seconds: 12 });
    function Harness() {
      usePublicSettings();
      const [open, setOpen] = useState(false);
      return open ? (
        <SosCountdownScreen />
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setOpen(true)}>
          <Text>open</Text>
        </Pressable>
      );
    }
    await renderApp(<Harness />);
    await flush();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'open' })));
    await flush();

    expect(screen.getByText('12')).toBeTruthy();
    await advance(11_000);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();
    await advance(1_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 FR-036 an invalid cached value (0 from Prism) uses 5 s', async () => {
    jest.spyOn(sosApi, 'getPublicSettings').mockResolvedValue({ sos_cancel_timeout_seconds: 0 });
    function Harness() {
      const settings = usePublicSettings();
      return settings.isSuccess ? <SosCountdownScreen /> : null;
    }
    await renderApp(<Harness />);
    await flush();
    expect(screen.getByText('5')).toBeTruthy();
  });

  it('FR-006 FR-036 a settings answer that arrives during the countdown does not change it', async () => {
    let answer: (value: { sos_cancel_timeout_seconds: number }) => void = () => {};
    jest
      .spyOn(sosApi, 'getPublicSettings')
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await renderScreen();
    await advance(2_000);
    expect(screen.getByText('3')).toBeTruthy();

    await act(async () => answer({ sos_cancel_timeout_seconds: 30 }));
    await flush();
    expect(screen.getByText('3')).toBeTruthy();
    await advance(3_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });
});

describe('FR-006 SOS countdown: sending once (D-10)', () => {
  it('FR-006 FR-009 at zero it sends POST /me/reports/sos exactly once with a UUID key and only location', async () => {
    await renderScreen();
    await advance(5_000);
    await flush();
    await advance(30_000);
    await flush();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(sentKey()).toMatch(UUID_V4);
    expect(Object.keys(sentBody())).toEqual(['location']);
    expect(sentBody()).not.toHaveProperty('is_anonymous');
  });

  it('FR-006 each opening of the screen is a new attempt with a new Idempotency-Key', async () => {
    const first = await renderScreen();
    await advance(5_000);
    await flush();
    await first.unmount();
    await renderScreen();
    await advance(5_000);
    await flush();

    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(sentKey(1)).toMatch(UUID_V4);
    expect(sentKey(1)).not.toBe(sentKey(0));
  });

  it('FR-006 while the request is in flight the screen shows the sending state and cannot be cancelled', async () => {
    createSpy.mockImplementation(() => never());
    await renderScreen();
    await advance(5_000);
    await flush();

    expect(screen.getByText(ar.countdown.sending)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ar.countdown.cancel })).toBeNull();
    const busy = screen.getByRole('button', { name: ar.countdown.sending });
    expect(busy.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(await pressBack()).toBe(true);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 a failed send is not retried or queued by itself', async () => {
    createSpy.mockRejectedValue(new Error('Network Error'));
    await renderScreen();
    await advance(5_000);
    await flush();
    await advance(60_000);
    await moveAppTo('background');
    await moveAppTo('active');
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });
});

describe('FR-006 SOS countdown: cancel paths (plan §B)', () => {
  it('FR-006 the cancel button stops the countdown, goes back and sends nothing', async () => {
    await renderScreen();
    await advance(2_000);
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: ar.countdown.cancel })),
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await advance(30_000);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('FR-006 cancelling with no screen to go back to goes home instead', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    await renderScreen();
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: ar.countdown.cancel })),
    );
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    await advance(10_000);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('FR-006 Android back cancels the countdown and sends nothing', async () => {
    await renderScreen();
    await advance(1_000);
    expect(await pressBack()).toBe(true);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await advance(30_000);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('FR-006 leaving the screen (iOS back gesture, sign-out) cancels and sends nothing', async () => {
    const view = await renderScreen();
    await advance(4_000);
    await view.unmount();
    await advance(30_000);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('FR-006 cancelling 1 ms before zero wins over the expiry', async () => {
    await renderScreen();
    await advance(4_999);
    expect(await pressBack()).toBe(true);
    await advance(1);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();
  });
});

describe('FR-006 SOS countdown: background and foreground (decision 5)', () => {
  it('FR-006 backgrounded past zero with JS suspended: sent once when the app comes back', async () => {
    await renderScreen();
    await advance(2_000);
    await moveAppTo('background');
    await suspendFor(5_000);
    expect(createSpy).not.toHaveBeenCalled();

    await moveAppTo('active');
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
    // The timer that was pending when the OS suspended JS fires later: no second request.
    await advance(10_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 the countdown keeps running in the background and is sent on return, not lost', async () => {
    await renderScreen();
    await advance(2_000);
    await moveAppTo('background');
    await advance(5_000);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();

    await moveAppTo('active');
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 returning before zero continues the countdown with the right digit (no reset)', async () => {
    await renderScreen();
    await advance(1_000);
    await moveAppTo('background');
    await suspendFor(2_000);
    await moveAppTo('active');
    await flush();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.queryByText('5')).toBeNull();
    expect(createSpy).not.toHaveBeenCalled();

    await advance(2_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 rapid background and foreground changes after zero still send only once', async () => {
    await renderScreen();
    await moveAppTo('background');
    await suspendFor(6_000);
    await moveAppTo('active');
    await moveAppTo('background');
    await moveAppTo('active');
    await moveAppTo('inactive');
    await moveAppTo('active');
    await flush();
    await advance(10_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it('FR-006 leaving the screen while it waits in the background after zero sends nothing', async () => {
    const view = await renderScreen();
    await moveAppTo('background');
    await suspendFor(6_000);
    await view.unmount();
    await moveAppTo('active');
    await advance(10_000);
    await flush();
    expect(createSpy).not.toHaveBeenCalled();
  });
});

describe('FR-006 SOS countdown: location (decision 2, Q7)', () => {
  it('FR-006 permission not granted: no prompt, the panel says it goes without location, location is null', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('denied'));
    await renderScreen();

    expect(screen.getByText(ar.location.off)).toBeTruthy();
    expect(screen.getByText(ar.location.withoutLocation)).toBeTruthy();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();

    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: null });
  });

  it('FR-006 the live fix arrives before zero: the panel shows the coordinates and the body carries them', async () => {
    await renderScreen();
    expect(screen.getByText(ar.location.found)).toBeTruthy();
    expect(screen.getByText(/33\.5024, 36\.2493/)).toBeTruthy();
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mayShowUserSettingsDialog: false }),
    );

    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: LIVE });
  });

  it('FR-006 while the fix is pending the panel says it is locating, and the countdown does not wait', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockImplementation(() => never());
    await renderScreen();
    expect(screen.getByText(ar.location.locating)).toBeTruthy();
    await advance(2_000);
    expect(screen.getByText('3')).toBeTruthy();
    await advance(3_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(sentBody()).toEqual({ location: null });
  });

  it('FR-006 the live fix fails and no last-known position exists: unavailable, sent without location', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error('no fix'));
    await renderScreen();
    expect(screen.getByText(ar.location.unavailable)).toBeTruthy();
    expect(screen.getByText(ar.location.withoutLocation)).toBeTruthy();
    await advance(1_000);
    expect(screen.getByText('4')).toBeTruthy();
    await advance(4_000);
    await flush();
    expect(sentBody()).toEqual({ location: null });
  });

  it('FR-006 no live fix by zero: a last-known position 1 min 59 s old at send time is used and shown', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockImplementation(() => never());
    jest
      .mocked(Location.getLastKnownPositionAsync)
      .mockResolvedValue(fix(CACHED, START + 5_000 - 119_000));
    await renderScreen();
    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: CACHED });
    expect(screen.getByText(ar.location.found)).toBeTruthy();
    expect(screen.getByText(/33\.5100, 36\.2800/)).toBeTruthy();
  });

  it('FR-006 the live fix fails: a fresh last-known position (1 min) is shown as found and sent', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error('no fix'));
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fix(CACHED, START - 60_000));
    await renderScreen();
    expect(screen.getByText(ar.location.found)).toBeTruthy();
    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: CACHED });
  });

  it('FR-006 a last-known position exactly 2 min old at send time is rejected', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error('no fix'));
    jest
      .mocked(Location.getLastKnownPositionAsync)
      .mockResolvedValue(fix(CACHED, START + 5_000 - 120_000));
    await renderScreen();
    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: null });
    expect(screen.getByText(ar.location.unavailable)).toBeTruthy();
  });

  it('FR-006 a last-known position 3 min old is rejected', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error('no fix'));
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fix(CACHED, START - 180_000));
    await renderScreen();
    expect(screen.getByText(ar.location.unavailable)).toBeTruthy();
    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: null });
  });

  it('FR-006 a live fix is preferred over a fresh last-known position', async () => {
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fix(CACHED, START - 10_000));
    await renderScreen();
    await advance(5_000);
    await flush();
    expect(sentBody()).toEqual({ location: LIVE });
  });
});

describe('NFR-022 SOS countdown: languages and accessibility', () => {
  it('NFR-022 Arabic: RTL copy, Latin digit, the Arabic plural of seconds and a mirrored ring', async () => {
    await renderScreen('ar');
    expect(screen.getByText(ar.countdown.label)).toBeTruthy();
    expect(screen.getByText(ar.countdown.heading)).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText(ar.countdown.seconds_few)).toBeTruthy();
    expect(screen.getByText(ar.countdown.note)).toBeTruthy();
    expect(screen.getByText(ar.countdown.cancelNote)).toBeTruthy();
    expect(screen.getByRole('button', { name: ar.countdown.cancel })).toBeTruthy();
    expect(screen.getByTestId('sos-ring-arc').props.style).toEqual(
      expect.objectContaining({ transform: [{ scaleX: -1 }] }),
    );
  });

  it('NFR-022 English: LTR copy, plural seconds, the ring is not mirrored', async () => {
    await renderScreen('en');
    expect(screen.getByText(en.countdown.heading)).toBeTruthy();
    expect(screen.getByText(en.countdown.seconds_other)).toBeTruthy();
    expect(screen.getByRole('button', { name: en.countdown.cancel })).toBeTruthy();
    expect(screen.getByText(en.location.found)).toBeTruthy();
    expect(screen.getByTestId('sos-ring-arc').props.style).toEqual(
      expect.objectContaining({ transform: [{ scaleX: 1 }] }),
    );
  });

  it('NFR-022 the remaining time is exposed as text to assistive tech and the start is announced', async () => {
    await renderScreen('en');
    const timer = screen.getByTestId('sos-countdown');
    expect(timer.props.accessibilityLabel).toBe('5 seconds');
    expect(timer.props.accessibilityLiveRegion).toBe('polite');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(en.countdown.a11yStart);
    await advance(4_000);
    expect(screen.getByTestId('sos-countdown').props.accessibilityLabel).toBe('1 second');
  });

  it('NFR-022 without reduced motion the ring animates linearly through each second', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await renderScreen();
    await advance(1_000);
    expect(timing).toHaveBeenCalled();
    expect(timing.mock.calls.at(-1)?.[1]).toMatchObject({ duration: 1_000 });
  });

  it('NFR-022 under reduced motion the ring steps once per second without animation', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    await renderScreen();
    await advance(3_000);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.getByText('2')).toBeTruthy();
    await advance(2_000);
    await flush();
    expect(createSpy).toHaveBeenCalledTimes(1);
  });
});
