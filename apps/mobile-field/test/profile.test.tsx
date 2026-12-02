import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Alert, I18nManager } from 'react-native';
import { ChangePasswordScreen, ProfileScreen } from '../src/features/profile';
import { auth } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { useThemeStore } from '../src/stores/theme.store';
import { renderApp, resetAll, signInAs, tokens } from './fixtures';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: jest.fn(),
}));

const ar = resources.ar.mobile;
const en = resources.en.mobile;

beforeEach(resetAll);

describe('mobile-field profile', () => {
  it('FR-002 shows the representative, the localized role and the unit', async () => {
    await signInAs();
    await renderApp(<ProfileScreen />);

    expect(await screen.findByText('Omar Haddad')).toBeTruthy();
    expect(screen.getByText(ar.profile.roles.fieldUnitRepresentative)).toBeTruthy();
    // The unit row shows the name, then the unit type with the "set by the administrator" note.
    expect(screen.getByText('Unit 7')).toBeTruthy();
    expect(screen.getByText(`إسعاف · ${ar.profile.unitAssignedByAdmin}`)).toBeTruthy();
    // Location consent belongs to the citizen app only.
    expect(screen.queryByText(ar.profile.locationConsentTitle)).toBeNull();
  });

  it('FR-003 logout asks for confirmation, revokes the token and returns to sign-in', async () => {
    await signInAs();
    const logout = jest.spyOn(auth.authApi, 'logout').mockResolvedValue(undefined);
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    await renderApp(<ProfileScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: ar.profile.logout }));

    await waitFor(() => expect(auth.session.store.getState().status).toBe('signedOut'));
    expect(logout).toHaveBeenCalledWith(tokens.refresh_token);
    expect(await SecureStore.getItemAsync('istigaba.refresh_token')).toBeNull();
  });

  it('NFR-022 profile renders in Dark mode and in English (LTR)', async () => {
    await signInAs();
    const forceRTL = jest.spyOn(I18nManager, 'forceRTL');
    await act(async () => {
      useThemeStore.getState().setPreference('dark');
      useLanguageStore.getState().setLanguage('en');
    });
    await renderApp(<ProfileScreen />);

    expect(await screen.findByText(en.profile.title)).toBeTruthy();
    expect(await screen.findByText(en.profile.roles.fieldUnitRepresentative)).toBeTruthy();
    expect(forceRTL).toHaveBeenLastCalledWith(false);
  });

  it('NFR-022 the account settings switch the theme to dark', async () => {
    await signInAs();
    await renderApp(<ProfileScreen />);

    await fireEvent.press(await screen.findByRole('radio', { name: resources.ar.theme.dark }));

    expect(useThemeStore.getState().preference).toBe('dark');
  });

  it('NFR-006 change password stores the new token pair', async () => {
    await signInAs();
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
  });
});
