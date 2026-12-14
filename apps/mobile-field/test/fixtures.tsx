// Shared test helpers for the S1 screens: providers, contract-shaped fixtures, session reset.
import { ApiError } from '@istigaba/api-client';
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

export function user(
  role: RoleName = 'Field Unit Representative',
  extra: Partial<CurrentUser> = {},
): CurrentUser {
  return {
    id: '7d1c2b8e-3f4a-4c55-9a11-0e5c6a1b2c3d',
    full_name: 'Omar Haddad',
    email: 'omar@example.com',
    phone: '+963900000000',
    role,
    field_unit:
      role === 'Field Unit Representative' ? { id: 3, name: 'Unit 7', unit_type: 'إسعاف' } : null,
    permissions:
      role === 'Field Unit Representative'
        ? ['assignment.view_own', 'mission.update', 'field_unit.update_own']
        : [],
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
export async function signInAs(
  role: RoleName = 'Field Unit Representative',
  extra: Partial<CurrentUser> = {},
) {
  jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
  jest.spyOn(auth.authApi, 'me').mockResolvedValue(user(role, extra));
  return auth.session.signIn({ email: 'omar@example.com', password: 'secret-123' });
}

// Unicode directional isolates (UAX #9), spelled out here so RTL tests check the real characters.
export const LRI = '\u2066';
export const PDI = '\u2069';
/** The display form of a Latin run isolated left-to-right: LRI + text + PDI. */
export const isolated = (text: string): string => `${LRI}${text}${PDI}`;
/** How many times a character occurs in a string (to rule out double isolation). */
export const countOf = (text: string, char: string): number => text.split(char).length - 1;
