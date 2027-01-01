import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Alert, I18nManager } from 'react-native';
import { ChangePasswordScreen, EditProfileScreen, ProfileScreen } from '../src/features/profile';
import { auth } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { apiError, renderApp, resetAll, signInAs, tokens, user } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn(), useRouter: () => mockRouter }));

const ar = resources.ar.mobile;
const en = resources.en.mobile;

beforeEach(async () => {
  await resetAll();
  mockRouter.back.mockClear();
});

describe('mobile-citizen profile', () => {
  it('FR-002 shows the signed-in user with a localized role', async () => {
    await signInAs('Citizen');
    await renderApp(<ProfileScreen />);

    expect(await screen.findByText('Sara Ahmad')).toBeTruthy();
    expect(screen.getByText('sara@example.com')).toBeTruthy();
    expect(screen.getByText(ar.profile.roles.citizen)).toBeTruthy();
    // The phone keeps its left-to-right order (left-to-right mark) inside an RTL layout.
    expect(screen.getByText('‎+963900000000')).toBeTruthy();
  });

  it('NFR-022 the account settings switch the theme to dark', async () => {
    await signInAs('Citizen');
    await renderApp(<ProfileScreen />);
    await screen.findByText('Sara Ahmad');

    await fireEvent.press(screen.getByRole('radio', { name: resources.ar.theme.dark }));

    expect(useThemeStore.getState().preference).toBe('dark');
  });

  it('FR-003 logout asks for confirmation, revokes the token and returns to sign-in', async () => {
    await signInAs('Citizen');
    const logout = jest.spyOn(auth.authApi, 'logout').mockResolvedValue(undefined);
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    await renderApp(<ProfileScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: ar.profile.logout }));

    await waitFor(() => expect(auth.session.store.getState().status).toBe('signedOut'));
    expect(logout).toHaveBeenCalledWith(tokens.refresh_token);
    expect(await SecureStore.getItemAsync('istigaba.refresh_token')).toBeNull();
    expect(auth.session.getAccessToken()).toBeNull();
  });

  it('FR-027 location consent toggle sends the new value', async () => {
    await signInAs('Citizen');
    const consent = jest.spyOn(auth.authApi, 'setLocationConsent').mockResolvedValue(undefined);
    await renderApp(<ProfileScreen />);

    await fireEvent(await screen.findByTestId('location-consent'), 'valueChange', true);

    await waitFor(() => expect(consent).toHaveBeenCalledWith(true));
  });

  it('NFR-022 the location consent switch uses the toggle tokens and a white thumb in Dark mode', async () => {
    await signInAs('Citizen');
    await act(async () => useThemeStore.getState().setPreference('dark'));
    await renderApp(<ProfileScreen />);

    const toggle = await screen.findByTestId('location-consent');
    const dark = colorsFor('dark', 'citizen');
    // Jest renders the iOS switch: trackColor.false/true → tintColor/onTintColor, thumbColor →
    // thumbTintColor.
    expect(toggle.props.tintColor).toBe(dark['toggle-off']);
    expect(toggle.props.onTintColor).toBe(dark['toggle-on']);
    expect(toggle.props.thumbTintColor).toBe('#FFFFFF');
  });

  it('NFR-022 profile renders in Dark mode and in English (LTR)', async () => {
    await signInAs('Citizen');
    const forceRTL = jest.spyOn(I18nManager, 'forceRTL');
    await act(async () => {
      useThemeStore.getState().setPreference('dark');
      useLanguageStore.getState().setLanguage('en');
    });
    await renderApp(<ProfileScreen />);

    expect(await screen.findByText(en.profile.title)).toBeTruthy();
    expect(await screen.findByText(en.profile.roles.citizen)).toBeTruthy();
    expect(forceRTL).toHaveBeenLastCalledWith(false);
  });

  it('NFR-022 profile renders in Arabic (RTL)', async () => {
    await signInAs('Citizen');
    const forceRTL = jest.spyOn(I18nManager, 'forceRTL');
    await act(async () => useLanguageStore.getState().setLanguage('ar'));
    await renderApp(<ProfileScreen />);

    expect(await screen.findByText(ar.profile.title)).toBeTruthy();
    expect(forceRTL).toHaveBeenLastCalledWith(true);
  });
});

describe('mobile-citizen edit profile and password', () => {
  it('FR-002 edit profile sends only the changed fields', async () => {
    await signInAs('Citizen');
    const update = jest
      .spyOn(auth.authApi, 'updateProfile')
      .mockResolvedValue(user('Citizen', { full_name: 'Sara A.' }));
    await renderApp(<EditProfileScreen />);

    await fireEvent.changeText(await screen.findByLabelText(ar.profile.fullName), 'Sara A.');
    await fireEvent.press(screen.getByRole('button', { name: ar.profile.save }));

    await waitFor(() => expect(update).toHaveBeenCalledWith({ full_name: 'Sara A.' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('FR-002 edit profile without changes sends nothing', async () => {
    await signInAs('Citizen');
    const update = jest.spyOn(auth.authApi, 'updateProfile');
    await renderApp(<EditProfileScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: ar.profile.save }));

    expect(await screen.findByText(ar.profile.noChanges)).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it('NFR-006 change password stores the new token pair', async () => {
    await signInAs('Citizen');
    const fresh = { ...tokens, access_token: 'access-2', refresh_token: 'refresh-2' };
    jest.spyOn(auth.authApi, 'changePassword').mockResolvedValue(fresh);
    await renderApp(<ChangePasswordScreen />);

    await fireEvent.changeText(screen.getByLabelText(ar.profile.currentPassword), 'secret-123');
    await fireEvent.changeText(screen.getByLabelText(ar.profile.newPassword), 'secret-456');
    await fireEvent.changeText(
      screen.getByLabelText(ar.profile.newPasswordConfirmation),
      'secret-456',
    );
    await fireEvent.press(screen.getByRole('button', { name: ar.profile.changePassword }));

    expect(await screen.findByText(ar.profile.passwordChanged)).toBeTruthy();
    expect(await SecureStore.getItemAsync('istigaba.refresh_token')).toBe('refresh-2');
    expect(auth.session.getAccessToken()).toBe('access-2');
  });

  it('NFR-006 change password shows a wrong current password', async () => {
    await signInAs('Citizen');
    jest
      .spyOn(auth.authApi, 'changePassword')
      .mockRejectedValue(apiError(422, 'invalid_current_password'));
    await renderApp(<ChangePasswordScreen />);

    await fireEvent.changeText(screen.getByLabelText(ar.profile.currentPassword), 'wrong-pass');
    await fireEvent.changeText(screen.getByLabelText(ar.profile.newPassword), 'secret-456');
    await fireEvent.changeText(
      screen.getByLabelText(ar.profile.newPasswordConfirmation),
      'secret-456',
    );
    await fireEvent.press(screen.getByRole('button', { name: ar.profile.changePassword }));

    expect(await screen.findAllByText(resources.ar.errors.invalid_current_password)).toHaveLength(
      2,
    );
  });
});
