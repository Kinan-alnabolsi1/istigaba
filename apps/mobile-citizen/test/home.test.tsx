import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { ThemeProvider, useTokens } from '@istigaba/ui';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { HomeScreen } from '../src/components/HomeScreen';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const ar = resources.ar.mobile.reports.home;
const en = resources.en.mobile.reports.home;

beforeEach(async () => {
  await resetAll();
  mockRouter.push.mockClear();
  await signInAs('Citizen');
  // The active report card (S3 P4) reads GET /me/reports; no open report here.
  jest
    .spyOn(api, 'request')
    .mockResolvedValue({ data: [], meta: { page: 1, per_page: 1, total: 0 } } as never);
});

describe('mobile-citizen home', () => {
  it('FR-007 home greets the citizen and opens the manual report', async () => {
    await renderApp(<HomeScreen />);

    expect(await screen.findByText(ar.welcome)).toBeTruthy();
    expect(await screen.findByText('Sara Ahmad')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: ar.manualTitle }));

    expect(mockRouter.push).toHaveBeenCalledWith('/reports/new');
  });

  it('FR-008 the security report card opens the type step on the security category', async () => {
    await renderApp(<HomeScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: ar.securityTitle }));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reports/new',
      params: { focus: 'security' },
    });
  });

  it('NFR-022 home shows no entry for later slices (AI assistant, alerts) and switches to English', async () => {
    await renderApp(<HomeScreen />);
    await screen.findByText(ar.welcome);

    // S5 adds the SOS banner and S6 P2 the bell (no unread count here, so its name is the title);
    // the AI assistant (S8) and area alerts (S10) stay hidden.
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      resources.ar.mobile.notifications.title,
      resources.ar.mobile.sos.home.title,
      ar.securityTitle,
      ar.manualTitle,
    ]);

    await act(async () => useLanguageStore.getState().setLanguage('en'));
    expect(await screen.findByText(en.manualTitle)).toBeTruthy();
    expect(screen.getByText(en.securityBody)).toBeTruthy();
  });

  it('NFR-022 ThemeProvider exposes the dark tokens when dark is chosen', async () => {
    function Probe() {
      return <Text>{useTokens().background}</Text>;
    }
    await render(
      <ThemeProvider preference="dark" app="citizen" lang="ar">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText(colorsFor('dark').background)).toBeTruthy();
  });
});
