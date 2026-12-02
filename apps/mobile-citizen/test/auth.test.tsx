import { ApiError } from '@istigaba/api-client';
import { resources } from '@istigaba/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { LoginScreen, RegisterScreen } from '../src/features/auth';
import { i18next } from '../src/i18n/init';
import { auth } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { apiError, renderApp, resetAll, tokens, user } from './fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const ar = resources.ar.mobile;
const en = resources.en.mobile;

async function fillLogin(
  email: string,
  password: string,
  labels: { email: string; password: string; loginButton: string } = ar.auth,
) {
  await fireEvent.changeText(screen.getByLabelText(labels.email), email);
  await fireEvent.changeText(screen.getByLabelText(labels.password), password);
  await fireEvent.press(screen.getByRole('button', { name: labels.loginButton }));
}

beforeEach(resetAll);

describe('mobile-citizen login', () => {
  it('NFR-022 the login language switch changes the UI language to English', async () => {
    await renderApp(<LoginScreen />);
    expect(await screen.findByText(resources.ar.apps.citizen)).toBeTruthy();

    await fireEvent.press(screen.getByRole('radio', { name: resources.ar.language.en }));

    expect(useLanguageStore.getState().language).toBe('en');
    expect(await screen.findByText(resources.en.apps.citizen)).toBeTruthy();
  });

  it('FR-002 login screen signs in and keeps the refresh token only in secure storage', async () => {
    const login = jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user('Citizen'));
    await renderApp(<LoginScreen />);

    await fillLogin(' sara@example.com ', 'secret-123');

    await waitFor(() => expect(auth.session.store.getState().status).toBe('signedIn'));
    expect(login).toHaveBeenCalledWith({ email: 'sara@example.com', password: 'secret-123' });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'istigaba.refresh_token',
      tokens.refresh_token,
      expect.anything(),
    );
    // CLAUDE.md §9: AsyncStorage holds only the theme and language preferences.
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.every((k) => k === 'istigaba-theme' || k === 'istigaba-lang')).toBe(true);
    const stored = await AsyncStorage.multiGet(keys);
    expect(JSON.stringify(stored)).not.toContain(tokens.refresh_token);
    expect(JSON.stringify(stored)).not.toContain(tokens.access_token);
  });

  it('FR-002 shows the invalid-credentials message in Arabic', async () => {
    jest.spyOn(auth.authApi, 'login').mockRejectedValue(apiError(401, 'invalid_credentials'));
    await renderApp(<LoginScreen />);

    await fillLogin('sara@example.com', 'wrong-pass');

    expect(await screen.findByText(resources.ar.errors.invalid_credentials)).toBeTruthy();
    expect(auth.session.store.getState().status).toBe('signedOut');
  });

  it('FR-002 shows the invalid-credentials message in English', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    jest.spyOn(auth.authApi, 'login').mockRejectedValue(apiError(401, 'invalid_credentials'));
    await renderApp(<LoginScreen />);

    await fillLogin('sara@example.com', 'wrong-pass', en.auth);

    expect(await screen.findByText(resources.en.errors.invalid_credentials)).toBeTruthy();
  });

  it('FR-002 shows 403 account_deactivated', async () => {
    jest.spyOn(auth.authApi, 'login').mockRejectedValue(apiError(403, 'account_deactivated'));
    await renderApp(<LoginScreen />);

    await fillLogin('sara@example.com', 'secret-123');

    expect(await screen.findByText(resources.ar.errors.account_deactivated)).toBeTruthy();
  });

  it('NFR-011 shows the lockout with the minutes left from Retry-After', async () => {
    jest.spyOn(auth.authApi, 'login').mockRejectedValue(
      new ApiError({
        status: 429,
        code: 'account_locked',
        message: 'locked',
        request_id: 'r',
        retryAfterSeconds: 840,
      }),
    );
    await renderApp(<LoginScreen />);

    await fillLogin('sara@example.com', 'wrong-pass');

    expect(await screen.findByText(i18next.t('auth:lockedMinutes', { count: 14 }))).toBeTruthy();
  });

  it('FR-002 validates the form before calling the API', async () => {
    const login = jest.spyOn(auth.authApi, 'login');
    await renderApp(<LoginScreen />);

    await fillLogin('', '');

    expect(await screen.findAllByText(resources.ar.validation.required)).toHaveLength(2);
    expect(login).not.toHaveBeenCalled();
  });

  it('FR-004 citizen app rejects a Dispatcher account', async () => {
    jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user('Dispatcher'));
    const logout = jest.spyOn(auth.authApi, 'logout').mockResolvedValue(undefined);
    await renderApp(<LoginScreen />);

    await fillLogin('dispatcher@example.com', 'secret-123');

    expect(await screen.findByText(resources.ar.errors.wrong_app_role)).toBeTruthy();
    expect(logout).toHaveBeenCalledWith(tokens.refresh_token);
    expect(auth.session.store.getState()).toEqual({
      status: 'signedOut',
      reason: 'roleNotAllowed',
    });
    expect(await SecureStore.getItemAsync('istigaba.refresh_token')).toBeNull();
  });
});

describe('mobile-citizen register', () => {
  async function fillRegister(values: Record<string, string>) {
    const labels: Record<string, string> = {
      full_name: ar.auth.fullName,
      email: ar.auth.email,
      phone: ar.auth.phone,
      password: ar.auth.password,
      password_confirmation: ar.auth.passwordConfirmation,
    };
    for (const [field, value] of Object.entries(values)) {
      await fireEvent.changeText(screen.getByLabelText(labels[field] as string), value);
    }
    await fireEvent.press(screen.getByRole('button', { name: ar.auth.registerButton }));
  }

  it('FR-001 register shows validation messages and does not call the API', async () => {
    const register = jest.spyOn(auth.authApi, 'register');
    await renderApp(<RegisterScreen />);

    await fillRegister({
      full_name: 'Sara',
      email: 'not-an-email',
      phone: '0933123456',
      password: 'short',
      password_confirmation: 'other',
    });

    expect(await screen.findByText(resources.ar.validation.email)).toBeTruthy();
    // E.164 is required (docs/plans/S1.md contract note 8).
    expect(screen.getByText(resources.ar.validation.phone)).toBeTruthy();
    expect(screen.getByText(resources.ar.validation.passwordMin)).toBeTruthy();
    expect(screen.getByText(resources.ar.password.mismatch)).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it('FR-001 register creates the citizen account and signs in', async () => {
    const register = jest.spyOn(auth.authApi, 'register').mockResolvedValue(user('Citizen'));
    jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user('Citizen'));
    await renderApp(<RegisterScreen />);

    await fillRegister({
      full_name: 'Sara Ahmad',
      email: 'sara@example.com',
      phone: '+963900000000',
      password: 'secret-123',
      password_confirmation: 'secret-123',
    });

    await waitFor(() => expect(auth.session.store.getState().status).toBe('signedIn'));
    expect(register).toHaveBeenCalledWith({
      full_name: 'Sara Ahmad',
      email: 'sara@example.com',
      phone: '+963900000000',
      password: 'secret-123',
    });
  });

  it('FR-001 register shows 409 phone_taken on the phone field and the form', async () => {
    jest.spyOn(auth.authApi, 'register').mockRejectedValue(apiError(409, 'phone_taken'));
    await renderApp(<RegisterScreen />);

    await fillRegister({
      full_name: 'Sara Ahmad',
      email: 'sara@example.com',
      phone: '+963900000000',
      password: 'secret-123',
      password_confirmation: 'secret-123',
    });

    expect(await screen.findAllByText(resources.ar.errors.phone_taken)).toHaveLength(2);
    expect(screen.queryByText(resources.ar.errors.email_taken)).toBeNull();
  });
});
