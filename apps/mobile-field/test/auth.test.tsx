import { resources } from '@istigaba/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { LoginScreen } from '../src/features/auth';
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

describe('mobile-field login', () => {
  it('FR-002 login screen signs in a field unit representative', async () => {
    const login = jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user());
    await renderApp(<LoginScreen />);

    await fillLogin('omar@example.com', 'secret-123');

    await waitFor(() => expect(auth.session.store.getState().status).toBe('signedIn'));
    expect(login).toHaveBeenCalledWith({ email: 'omar@example.com', password: 'secret-123' });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'istigaba.refresh_token',
      tokens.refresh_token,
      expect.anything(),
    );
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.every((k) => k === 'istigaba-theme' || k === 'istigaba-lang')).toBe(true);
    expect(JSON.stringify(await AsyncStorage.multiGet(keys))).not.toContain(tokens.refresh_token);
  });

  it('FR-002 shows that accounts are created by the administrator and offers no registration', async () => {
    await renderApp(<LoginScreen />);

    expect(await screen.findByText(ar.auth.adminCreatedAccounts)).toBeTruthy();
    expect(screen.queryByText(ar.auth.goToRegister)).toBeNull();
    expect(screen.getByText(ar.auth.fieldAppBadge)).toBeTruthy();
  });

  it('NFR-022 the login language switch changes the UI language to English', async () => {
    await renderApp(<LoginScreen />);

    await fireEvent.press(await screen.findByRole('radio', { name: resources.ar.language.en }));

    expect(useLanguageStore.getState().language).toBe('en');
    expect(await screen.findByText(en.auth.fieldAppBadge)).toBeTruthy();
  });

  it('FR-002 shows the invalid-credentials message in English', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    jest.spyOn(auth.authApi, 'login').mockRejectedValue(apiError(401, 'invalid_credentials'));
    await renderApp(<LoginScreen />);

    await fillLogin('omar@example.com', 'wrong-pass', en.auth);

    expect(await screen.findByText(resources.en.errors.invalid_credentials)).toBeTruthy();
  });

  it('FR-004 field app rejects a Citizen account', async () => {
    jest.spyOn(auth.authApi, 'login').mockResolvedValue(tokens);
    jest.spyOn(auth.authApi, 'me').mockResolvedValue(user('Citizen'));
    const logout = jest.spyOn(auth.authApi, 'logout').mockResolvedValue(undefined);
    await renderApp(<LoginScreen />);

    await fillLogin('sara@example.com', 'secret-123');

    expect(await screen.findByText(resources.ar.errors.wrong_app_role)).toBeTruthy();
    expect(logout).toHaveBeenCalledWith(tokens.refresh_token);
    expect(auth.session.store.getState()).toEqual({
      status: 'signedOut',
      reason: 'roleNotAllowed',
    });
    expect(await SecureStore.getItemAsync('istigaba.refresh_token')).toBeNull();
  });
});
