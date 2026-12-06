// API + session wiring (S1). Access token in memory, refresh token in expo-secure-store through
// src/services/secure-store.ts; only Citizen accounts may use this app (S1-mobile decision 2).
// The API target (Prism mock or real Laravel API) is chosen explicitly by the start script
// (start:mock / start:api) through EXPO_PUBLIC_API_TARGET; see docs/engineering/API_ENVIRONMENTS.md.
import { createMobileAuth, resolveApiTarget } from '@istigaba/mobile-auth';
import * as Crypto from 'expo-crypto';
import { secureStore } from '../services/secure-store';
import { useLanguageStore } from '../stores/language.store';

// Static process.env.EXPO_PUBLIC_* reads so Expo inlines them into the bundle. Throws when the
// selected target has no URL (never falls back to the other target), and outside development builds
// unless the target is explicitly "api".
export const apiTarget = resolveApiTarget(
  {
    target: process.env.EXPO_PUBLIC_API_TARGET,
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL,
    mockBaseUrl: process.env.EXPO_PUBLIC_MOCK_API_BASE_URL,
  },
  __DEV__,
);

/**
 * A new UUID v4 for an `Idempotency-Key` (D-10, S5 Q1): Hermes has no crypto.randomUUID. The client
 * uses it for keys it creates itself; the SOS flow calls it once per attempt to keep the key for retries.
 */
export const newIdempotencyKey = (): string => Crypto.randomUUID();

export const auth = createMobileAuth({
  baseURL: apiTarget.baseURL,
  storage: secureStore,
  getLanguage: () => useLanguageStore.getState().language,
  allowedRole: 'Citizen',
  generateId: newIdempotencyKey,
});

export const api = auth.api;
