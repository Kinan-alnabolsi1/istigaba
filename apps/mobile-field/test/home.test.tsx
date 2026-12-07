import { colorsFor } from '@istigaba/config';
import { resources } from '@istigaba/i18n';
import { ThemeProvider, useTokens } from '@istigaba/ui';
import { act, render, screen } from '@testing-library/react-native';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { AppProviders } from '../src/components/AppProviders';
import { useLanguageStore } from '../src/stores/language.store';

describe('NFR-022 mobile-field shell', () => {
  // The S0 Home placeholder was removed in S7 P1 (owner Q1: Missions is the first tab); the shell
  // (providers, i18n, language switch) is checked with a probe instead.
  it('NFR-022 renders the field unit shell in Arabic by default and in English after switching', async () => {
    function Probe() {
      const { t } = useTranslation();
      return <Text>{t('apps:field')}</Text>;
    }
    await render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );
    expect(await screen.findByText(resources.ar.apps.field)).toBeTruthy();

    await act(async () => useLanguageStore.getState().setLanguage('en'));
    expect(await screen.findByText(resources.en.apps.field)).toBeTruthy();
  });

  it('NFR-022 ThemeProvider exposes the dark tokens when dark is chosen', async () => {
    function Probe() {
      return <Text>{useTokens().background}</Text>;
    }
    await render(
      <ThemeProvider preference="dark" app="field" lang="ar">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText(colorsFor('dark').background)).toBeTruthy();
  });
});
