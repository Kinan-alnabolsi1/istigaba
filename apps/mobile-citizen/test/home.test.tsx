import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { ThemeProvider, useTokens } from '@istigaba/ui';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { HomeScreen } from '../src/components/HomeScreen';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { settleInAct } from './area-alerts-fixtures';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  // S10: home refetches the area alerts badge on focus; focus is not driven in this suite.
  useFocusEffect: () => undefined,
}));

const ar = resources.ar.mobile.reports.home;
const en = resources.en.mobile.reports.home;
const arAi = resources.ar.mobile.aiDraft.home;
const enAi = resources.en.mobile.aiDraft.home;
// Chevrons are decorative and hidden from screen readers; tests look them up anyway.
const HIDDEN = { includeHiddenElements: true };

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
  // S10: let the area alerts badge request finish inside act before RNTL cleanup.
  afterEach(settleInAct);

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

  it('NFR-022 FR-005 home shows the entries in design order (with area alerts, S10) and switches to English', async () => {
    await renderApp(<HomeScreen />);
    await screen.findByText(ar.welcome);

    // S5 adds the SOS banner, S6 P2 the bell (no unread count here, so its name is the title),
    // S8 P1 the AI assistant card and S10 "My area alerts" beside the security card (design 01).
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      resources.ar.mobile.notifications.title,
      resources.ar.mobile.sos.home.title,
      ar.securityTitle,
      resources.ar.mobile.areaAlerts.homeTitle,
      arAi.title,
      ar.manualTitle,
    ]);

    await act(async () => useLanguageStore.getState().setLanguage('en'));
    expect(await screen.findByText(en.manualTitle)).toBeTruthy();
    expect(screen.getByText(en.securityBody)).toBeTruthy();
  });

  it('FR-013 the AI assistant card sits between the security/area alerts row and the manual card with the design copy (ar)', async () => {
    await renderApp(<HomeScreen />);

    const card = await screen.findByRole('button', { name: arAi.title });
    expect(card.props.accessibilityHint).toBe(arAi.body);
    expect(within(card).getByText(arAi.title)).toBeTruthy();
    expect(within(card).getByText(arAi.body)).toBeTruthy();
    // RTL: the trailing chevron points left (design 01-home.ar).
    expect(within(card).getByTestId('entry-chevron-left', HIDDEN)).toBeTruthy();
    expect(within(card).queryByTestId('entry-chevron-right', HIDDEN)).toBeNull();
    const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(labels.indexOf(arAi.title)).toBe(
      labels.indexOf(resources.ar.mobile.areaAlerts.homeTitle) + 1,
    );
    expect(labels.indexOf(arAi.title)).toBe(labels.indexOf(ar.manualTitle) - 1);
  });

  it('FR-013 NFR-022 the AI assistant card shows the English copy with an LTR chevron', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await renderApp(<HomeScreen />);

    const card = await screen.findByRole('button', { name: enAi.title });
    expect(card.props.accessibilityHint).toBe(enAi.body);
    expect(within(card).getByText(enAi.body)).toBeTruthy();
    expect(within(card).getByTestId('entry-chevron-right', HIDDEN)).toBeTruthy();
    expect(within(card).queryByTestId('entry-chevron-left', HIDDEN)).toBeNull();
  });

  it('FR-013 pressing the AI assistant card opens the assistant (/ai-draft) without any API call', async () => {
    const request = jest.mocked(api.request);
    await renderApp(<HomeScreen />);
    await screen.findByText('Sara Ahmad');
    const callsBefore = request.mock.calls.length;

    await fireEvent.press(screen.getByRole('button', { name: arAi.title }));

    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith('/ai-draft');
    // Opening the assistant creates nothing: no draft request, no report (FR-017, H5).
    expect(request.mock.calls.length).toBe(callsBefore);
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
