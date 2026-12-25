// Jest setup: native modules are mocked; nothing touches a device.
// src/lib/api.ts requires an explicit target with a URL; tests never send real requests through it.
import type { TimeoutManager } from '@tanstack/react-query';

process.env.EXPO_PUBLIC_API_TARGET ??= 'mock';
process.env.EXPO_PUBLIC_MOCK_API_BASE_URL ??= 'http://prism.test';
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void store.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void store.delete(key)),
  };
});

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'ar' }] }));

jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  reloadAppAsync: jest.fn(async () => {}),
}));

// S5: Idempotency-Key generator (D-10). Node's crypto stands in for the native module.
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => (require('crypto') as { randomUUID: () => string }).randomUUID()),
}));

// S3 native modules. Each export is a jest.fn so a test can override the result it needs.
jest.mock('expo-location', () => ({
  Accuracy: { Lowest: 1, Low: 2, Balanced: 3, High: 4, Highest: 5, BestForNavigation: 6 },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  getForegroundPermissionsAsync: jest.fn(async () => ({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({
    status: 'granted',
    granted: true,
    canAskAgain: true,
  })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: 33.5138, longitude: 36.2765, accuracy: 10 },
    timestamp: 0,
  })),
  // S5 Q7: the cached fix used by the SOS when no live fix is available. None by default.
  getLastKnownPositionAsync: jest.fn(async () => null),
}));

jest.mock('expo-image-picker', () => ({
  UIImagePickerPreferredAssetRepresentationMode: {
    Automatic: 'automatic',
    Compatible: 'compatible',
    Current: 'current',
  },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  getMediaLibraryPermissionsAsync: jest.fn(async () => ({
    status: 'granted',
    granted: true,
    canAskAgain: true,
  })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    status: 'granted',
    granted: true,
    canAskAgain: true,
  })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock('expo-audio', () => {
  const recorder = {
    id: 'recorder-1',
    uri: null as string | null,
    isRecording: false,
    currentTime: 0,
    prepareToRecordAsync: jest.fn(async () => {}),
    record: jest.fn(),
    stop: jest.fn(async () => {}),
    getStatus: jest.fn(() => ({
      canRecord: true,
      isRecording: false,
      durationMillis: 0,
      mediaServicesDidReset: false,
      url: null,
    })),
  };
  // The status listener the app passed to useAudioRecorder, so a test can emit native events.
  const statusListener: { current: ((status: unknown) => void) | null } = { current: null };
  // The player used to read a finished file's duration. Defaults to "loaded, duration unknown"
  // (0 s), so the recorder falls back to its own measurement; a test sets `duration` in seconds.
  const playbackListener: { current: ((status: unknown) => void) | null } = { current: null };
  const player = {
    isLoaded: true,
    duration: 0,
    addListener: jest.fn((_event: string, listener: (status: unknown) => void) => {
      playbackListener.current = listener;
      return { remove: () => (playbackListener.current = null) };
    }),
    remove: jest.fn(),
  };
  return {
    __recorder: recorder,
    __statusListener: statusListener,
    __player: player,
    __playbackListener: playbackListener,
    createAudioPlayer: jest.fn(() => player),
    RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' }, LOW_QUALITY: { extension: '.m4a' } },
    requestRecordingPermissionsAsync: jest.fn(async () => ({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    })),
    getRecordingPermissionsAsync: jest.fn(async () => ({
      status: 'granted',
      granted: true,
      canAskAgain: true,
    })),
    setAudioModeAsync: jest.fn(async () => {}),
    useAudioRecorder: jest.fn((_options: unknown, listener?: (status: unknown) => void) => {
      statusListener.current = listener ?? null;
      return recorder;
    }),
    useAudioRecorderState: jest.fn(() => ({
      isRecording: false,
      durationMillis: 0,
      canRecord: true,
    })),
  };
});

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get exists() {
      return File.existing.has(this.uri);
    }
    get size() {
      return File.sizes.get(this.uri) ?? 0;
    }
    delete() {
      File.existing.delete(this.uri);
      File.deleted.push(this.uri);
    }
    static existing = new Set<string>();
    static sizes = new Map<string, number>();
    static deleted: string[] = [];
  }
  return {
    File,
    Paths: { cache: { uri: 'file:///cache/' }, document: { uri: 'file:///document/' } },
  };
});

// Multipart bodies: use React Native's FormData (as on the device) instead of Node's, which would
// turn the { uri, name, type } file descriptors into strings.
(globalThis as { FormData: unknown }).FormData =
  require('react-native/Libraries/Network/FormData').default;

// TanStack Query keeps an unused result for five minutes on a timer. Left ref'd, those timers keep the
// Jest process (or worker) alive after its tests. Global timers are read at call time, so fake timers work.
jest
  .requireActual<{ timeoutManager: TimeoutManager }>('@tanstack/react-query')
  .timeoutManager.setTimeoutProvider({
    setTimeout: (callback, delay) => {
      const timer = setTimeout(callback, delay);
      (timer as unknown as { unref?: () => void }).unref?.();
      return timer;
    },
    clearTimeout: (id) => clearTimeout(id as Parameters<typeof clearTimeout>[0]),
    setInterval: (callback, delay) => {
      const timer = setInterval(callback, delay);
      (timer as unknown as { unref?: () => void }).unref?.();
      return timer;
    },
    clearInterval: (id) => clearInterval(id as Parameters<typeof clearInterval>[0]),
  });
