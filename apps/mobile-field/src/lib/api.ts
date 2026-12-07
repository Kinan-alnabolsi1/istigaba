// API + session wiring (S1). Access token in memory, refresh token in expo-secure-store through
// src/services/secure-store.ts; only Field Unit Representative accounts may use this app
// (S1-mobile decision 2).
// The API target (Prism mock or real Laravel API) is chosen explicitly by the start script
// (start:mock / start:api) through EXPO_PUBLIC_API_TARGET; see docs/engineering/API_ENVIRONMENTS.md.
import { createMobileAuth, resolveApiTarget } from '@istigaba/mobile-auth';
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

export const auth = createMobileAuth({
  baseURL: apiTarget.baseURL,
  storage: secureStore,
  getLanguage: () => useLanguageStore.getState().language,
  allowedRole: 'Field Unit Representative',
  // Prism only: GET /me asks for the field representative example (S7 P8a, CONTRACT_NOTES_TRACK_B.md).
  apiTarget: apiTarget.target,
});

export const api = auth.api;
