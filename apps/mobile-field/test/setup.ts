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

// S7 P4: photo picking for the field action report. Each test sets the answer it needs.
jest.mock('expo-image-picker', () => ({
  UIImagePickerPreferredAssetRepresentationMode: {
    Automatic: 'automatic',
    Compatible: 'compatible',
    Current: 'current',
  },
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

// S7 P5a: foreground unit location. Permission undetermined and a Damascus fix by default; each test
// sets the answers it needs. No background API exists in the mock (D-32).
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
}));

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
