// API + session wiring (S1). Access token in memory, refresh token in expo-secure-store through
// src/services/secure-store.ts; only Field Unit Representative accounts may use this app
// (S1-mobile decision 2).
import { createMobileAuth } from '@istigaba/mobile-auth';
import { secureStore } from '../services/secure-store';
import { useLanguageStore } from '../stores/language.store';

export const auth = createMobileAuth({
  baseURL: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  storage: secureStore,
  getLanguage: () => useLanguageStore.getState().language,
  allowedRole: 'Field Unit Representative',
});

export const api = auth.api;
