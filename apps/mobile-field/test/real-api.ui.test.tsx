// The real field-app screens driven against Track A's real S1 backend (no API mocks).
// Opt-in: REAL_API_URL plus a seeded field representative and another-role account:
//   REAL_API_URL=… FIELD_EMAIL=… FIELD_PASSWORD=… OTHER_EMAIL=… OTHER_PASSWORD=… \
//   pnpm --filter mobile-field exec jest test/real-api.ui.test.tsx
import { resources } from '@istigaba/i18n';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import type * as Providers from '../src/components/AppProviders';
import type * as AuthFeature from '../src/features/auth';
import type * as ProfileFeature from '../src/features/profile';
import type * as Api from '../src/lib/api';

const { REAL_API_URL, FIELD_EMAIL, FIELD_PASSWORD, OTHER_EMAIL, OTHER_PASSWORD } = process.env;
const run = REAL_API_URL && FIELD_EMAIL && FIELD_PASSWORD ? describe : describe.skip;

// The React Native test environment mocks fetch, which axios' browser build uses; Node's build
// talks to the real server.
jest.mock('axios', () => jest.requireActual('axios/dist/node/axios.cjs'));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: jest.fn(),
}));

const ar = resources.ar;

run('mobile-field screens against the real backend', () => {
  jest.setTimeout(60000);
  let mod: {
    AppProviders: typeof Providers.AppProviders;
    auth: typeof Api.auth;
    screens: typeof AuthFeature & typeof ProfileFeature;
  };

  beforeAll(() => {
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

  async function login(email: string, password: string) {
    await show(<mod.screens.LoginScreen />);
    await type(ar.mobile.auth.email, email);
    await type(ar.mobile.auth.password, password);
    await press(ar.mobile.auth.loginButton);
  }

  it('FR-004 login screen rejects an account of another role (403, no session issued)', async () => {
    if (!OTHER_EMAIL || !OTHER_PASSWORD) return;
    await login(OTHER_EMAIL, OTHER_PASSWORD);
    expect(await screen.findByText(ar.errors.wrong_app_role)).toBeTruthy();
    expect(mod.auth.session.store.getState()).toEqual({
      status: 'signedOut',
      reason: 'roleNotAllowed',
    });
    expect(mod.auth.session.getAccessToken()).toBeNull();
  });

  it('FR-002 login screen signs in the field unit representative', async () => {
    await login(FIELD_EMAIL as string, FIELD_PASSWORD as string);
    await waitFor(() => expect(mod.auth.session.store.getState().status).toBe('signedIn'));
  });

  it('FR-002 profile screen shows the role and the unit from the server', async () => {
    await show(<mod.screens.ProfileScreen />);
    expect(await screen.findByText(FIELD_EMAIL as string)).toBeTruthy();
    expect(screen.getByText(ar.mobile.profile.roles.fieldUnitRepresentative)).toBeTruthy();
    const me = await mod.auth.authApi.me();
    const unit = me.field_unit;
    expect(unit).toBeTruthy();
    // PreferencesSection: unit name as the row title, unit type plus the admin note as its subtitle.
    expect(screen.getByText(unit?.name as string)).toBeTruthy();
    expect(
      screen.getByText(`${unit?.unit_type} · ${ar.mobile.profile.unitAssignedByAdmin}`),
    ).toBeTruthy();
  });

  it('FR-003 logout from the profile screen ends the session', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _b, buttons) => buttons?.[1]?.onPress?.());
    await show(<mod.screens.ProfileScreen />);
    await press(ar.mobile.profile.logout);
    await waitFor(() => expect(mod.auth.session.store.getState().status).toBe('signedOut'));
  });
});
