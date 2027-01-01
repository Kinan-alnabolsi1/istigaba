// The real citizen screens driven against Track A's real S1 backend (no API mocks).
// Opt-in: start the isolated SMTP test server described in docs/plans/S1.md, then
//   REAL_API_URL=http://127.0.0.1:8018/api/v1 pnpm --filter mobile-citizen exec jest test/real-api.ui.test.tsx
// Registers one new citizen per run (unique email/phone).
import { resources } from '@istigaba/i18n';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { registration, samples } from '../../../packages/mobile-auth/test/registration.cjs';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import type * as Providers from '../src/components/AppProviders';
import type * as AuthFeature from '../src/features/auth';
import type * as ProfileFeature from '../src/features/profile';
import type * as Api from '../src/lib/api';

const REAL_API_URL = process.env.REAL_API_URL;
const run = REAL_API_URL ? describe : describe.skip;

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to the real server.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));
jest.mock('expo-router', () => ({
  useFocusEffect: (focus: () => void) => require('react').useEffect(focus, [focus]),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

const ar = resources.ar;

run('mobile-citizen screens against the real backend', () => {
  jest.setTimeout(60000);
  const stamp = Date.now();
  const email = `ui-citizen-${stamp}@example.com`;
  const phone = `+9639${String(stamp).slice(-8)}`;
  // Loaded lazily so lib/api.ts reads the real base URL.
  let mod: {
    AppProviders: typeof Providers.AppProviders;
    auth: typeof Api.auth;
    screens: typeof AuthFeature & typeof ProfileFeature;
  };

  beforeAll(() => {
    // The single-worker local API serializes profile, identity and session requests.
    // Only this opt-in suite waits beyond the default 1 s for real UI transitions.
    configure({ asyncUtilTimeout: 10000 });
    process.env.EXPO_PUBLIC_API_TARGET = 'api';
    process.env.EXPO_PUBLIC_API_BASE_URL = REAL_API_URL;
    mod = {
      AppProviders: require('../src/components/AppProviders').AppProviders,
      auth: require('../src/lib/api').auth,
      screens: { ...require('../src/features/auth'), ...require('../src/features/profile') },
    };
  });

  const show = (ui: React.ReactElement) => render(<mod.AppProviders>{ui}</mod.AppProviders>);
  const type = async (label: string, value: string) =>
    fireEvent.changeText(await screen.findByLabelText(label), value);
  const press = async (name: string) =>
    fireEvent.press(await screen.findByRole('button', { name }));

  let proof: Awaited<ReturnType<typeof registration>>;
  async function register(withEmail: string, withPhone: string) {
    await show(<mod.screens.RegisterScreen />);
    await type(ar.mobile.auth.fullName, 'UI Citizen');
    await type(ar.mobile.auth.email, withEmail);
    await type(ar.mobile.auth.phone, withPhone);
    await type(ar.mobile.auth.password, 'secret-123');
    await type(ar.mobile.auth.passwordConfirmation, 'secret-123');
    const labels = ar.common.identity;
    await press(labels.continueDetails);
    for (const [label, bytes] of [
      [labels.front, samples.id_front],
      [labels.back, samples.id_back],
    ] as const) {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file:///fixture.png', base64: bytes, width: 50, height: 30 }],
      });
      await press(label);
    }
    if (proof) await press(labels.haveCode);
    else
      proof = await registration(REAL_API_URL, withEmail, async () => {
        await press(labels.send);
        await screen.findByText(labels.sent);
      });
    await type(labels.otp, proof.otp);
    await press(ar.mobile.auth.registerButton);
  }

  it('FR-001 register screen creates the account and signs in', async () => {
    await register(email, phone);
    await waitFor(() => expect(mod.auth.session.store.getState().status).toBe('signedIn'));
  });

  it('FR-002 profile screen shows the server data with the localized role', async () => {
    await show(<mod.screens.ProfileScreen />);
    expect(await screen.findByText(email)).toBeTruthy();
    expect(await screen.findByText(ar.common.identity.pending)).toBeTruthy();
    // ProfileInfo prefixes a left-to-right mark so "+963…" keeps its order in RTL.
    expect(screen.getByText(`‎${phone}`)).toBeTruthy();
    expect(screen.getByText(ar.mobile.profile.roles.citizen)).toBeTruthy();
  });

  it('FR-027 consent switch updates the server', async () => {
    await show(<mod.screens.ProfileScreen />);
    await fireEvent(await screen.findByTestId('location-consent'), 'valueChange', true);
    await waitFor(async () => expect((await mod.auth.authApi.me()).location_consent).toBe(true));
    await fireEvent(await screen.findByTestId('location-consent'), 'valueChange', false);
    await waitFor(async () => expect((await mod.auth.authApi.me()).location_consent).toBe(false));
  });

  it('FR-002 edit profile screen saves a new name on the server', async () => {
    await show(<mod.screens.EditProfileScreen />);
    await type(ar.mobile.profile.fullName, 'UI Citizen Renamed');
    await press(ar.mobile.profile.save);
    await waitFor(async () =>
      expect((await mod.auth.authApi.me()).full_name).toBe('UI Citizen Renamed'),
    );
  });

  it('NFR-006 password screen shows the server error, then changes the password', async () => {
    await show(<mod.screens.ChangePasswordScreen />);
    await type(ar.mobile.profile.currentPassword, 'wrong-pass');
    await type(ar.mobile.profile.newPassword, 'secret-456');
    await type(ar.mobile.profile.newPasswordConfirmation, 'secret-456');
    await press(ar.mobile.profile.changePassword);
    expect(await screen.findAllByText(ar.errors.invalid_current_password)).toHaveLength(2);

    await type(ar.mobile.profile.currentPassword, 'secret-123');
    await press(ar.mobile.profile.changePassword);
    expect(await screen.findByText(ar.mobile.profile.passwordChanged)).toBeTruthy();
  });

  it('FR-003 logout from the profile screen ends the session', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _b, buttons) => buttons?.[1]?.onPress?.());
    await show(<mod.screens.ProfileScreen />);
    await press(ar.mobile.profile.logout);
    await waitFor(() => expect(mod.auth.session.store.getState().status).toBe('signedOut'));
    expect(mod.auth.session.getAccessToken()).toBeNull();
  });

  it('FR-002 login screen shows the server invalid_credentials message, then signs in', async () => {
    await show(<mod.screens.LoginScreen />);
    await type(ar.mobile.auth.email, email);
    await type(ar.mobile.auth.password, 'secret-123'); // old password
    await press(ar.mobile.auth.loginButton);
    expect(await screen.findByText(ar.errors.invalid_credentials)).toBeTruthy();

    await type(ar.mobile.auth.password, 'secret-456');
    await press(ar.mobile.auth.loginButton);
    await waitFor(() => expect(mod.auth.session.store.getState().status).toBe('signedIn'));
  });

  it('FR-001 register screen shows the server email_taken message', async () => {
    await register(email, `+9638${String(stamp).slice(-8)}`);
    expect(await screen.findAllByText(ar.errors.email_taken)).toHaveLength(2);
  });
});
