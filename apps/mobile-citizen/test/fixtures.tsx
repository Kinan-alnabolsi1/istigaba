// Shared test helpers for the S1 screens: providers, contract-shaped fixtures, session reset.
import { ApiError } from '@istigaba/api-client';
import type { Schema } from '@istigaba/api-types';
import type { CurrentUser, RoleName, TokenPair } from '@istigaba/mobile-auth';
import { render } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import type { ReactElement } from 'react';
import { AppProviders } from '../src/components/AppProviders';
import { auth } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { useRealtimeStore } from '../src/stores/realtime.store';

export const tokens: TokenPair = {
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  token_type: 'Bearer',
  expires_in: 900,
};

export function user(role: RoleName = 'Citizen', extra: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: '7d1c2b8e-3f4a-4c55-9a11-0e5c6a1b2c3d',
    full_name: 'Sara Ahmad',
    email: 'sara@example.com',
    phone: '+963900000000',
    role,
    field_unit: null,
    permissions: [],
    is_active: true,
    location_consent: false,
    ...extra,
  };
}

export const apiError = (
  status: number,
  code: string,
  extra: Partial<{ errors: Record<string, string[]> }> = {},
) => new ApiError({ status, code, message: code, request_id: 'req-1', ...extra });

// S8: contract-shaped AI drafts (openapi.yaml AiDraft, ConfirmAiDraftResponse). Tests use these,
// never Prism's generated placeholders (S8 plan §15, S8-G1).
export const DRAFT_ID = '5e0c8f1a-2b3c-4d5e-8f60-718293a4b5c6';

export function draft(extra: Partial<Schema<'AiDraft'>> = {}): Schema<'AiDraft'> {
  return {
    id: DRAFT_ID,
    input_mode: 'text',
    input_text: 'في حريق بمطبخ بيت جيراننا بالمزة فيلات غربية، بناء 14 الطابق التالت',
    extracted_type: { id: 3, category: 'الطوارئ المدنية', name: 'حريق' },
    extracted_severity: 'critical',
    extracted_location_text: 'المزة، فيلات غربية، بناء 14، الطابق الثالث',
    extracted_description: 'حريق في مطبخ شقة سكنية، والدخان يخرج من النافذة.',
    is_anonymous: false,
    status: 'pending_review',
    report_id: null,
    confirmed_at: null,
    created_at: '2026-12-08T19:41:00Z',
    ...extra,
  };
}

export function confirmedDraft(): Schema<'ConfirmAiDraftResponse'> {
  const reportId = '0b9f2c4a-1111-4222-8333-444455556666';
  return {
    draft: draft({
      status: 'confirmed',
      report_id: reportId,
      confirmed_at: '2026-12-08T19:43:00Z',
    }),
    report: {
      id: reportId,
      source: 'ai_bot',
      report_type: { id: 3, category: 'الطوارئ المدنية', name: 'حريق' },
      is_anonymous: false,
      status: 'received',
      location_text: 'المزة، فيلات غربية، بناء 14، الطابق الثالث',
      created_at: '2026-12-08T19:43:00Z',
      description: 'حريق في مطبخ شقة سكنية، والدخان يخرج من النافذة.',
      severity: 'critical',
      location: null,
      timeline: [],
      attachments: [],
    },
  };
}

export function renderApp(ui: ReactElement) {
  return render(<AppProviders>{ui}</AppProviders>);
}

export async function resetAll(): Promise<void> {
  jest.restoreAllMocks();
  await SecureStore.deleteItemAsync('istigaba.refresh_token');
  auth.session.store.setState({ status: 'signedOut', reason: null });
  useThemeStore.setState({ preference: 'system' });
  useRealtimeStore.setState({ status: 'idle' });
  useLanguageStore.getState().setLanguage('ar');
}

/** Signs in through the real session controller with a mocked auth API. */
export async function signInAs(role: RoleName = 'Citizen', extra: Partial<CurrentUser> = {}) {
  jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
  jest.spyOn(auth.authApi, 'me').mockResolvedValue(user(role, extra));
  return auth.session.signIn({ email: 'sara@example.com', password: 'secret-123' });
}
