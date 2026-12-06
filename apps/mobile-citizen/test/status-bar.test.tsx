// S5 P5 fix: the SOS countdown sets a light status bar. Without an app-wide status bar, Android kept
// the light (white) icons after the countdown closed, so they were unreadable on the light screens
// (home, the sent screen). The app-wide status bar follows the app theme; a screen that sets its own
// (the countdown) wins while it is open, and the app-wide style returns when it closes.
import { act, screen } from '@testing-library/react-native';
import type * as ReactNative from 'react-native';
import { Text } from 'react-native';
import { ThemedStatusBar } from '../src/components/ThemedStatusBar';
import { useThemeStore } from '../src/stores/theme.store';
import { renderApp, resetAll } from './fixtures';

jest.mock('expo-status-bar', () => {
  const { Text: MockText } = jest.requireActual<typeof ReactNative>('react-native');
  return {
    StatusBar: ({ style }: { style?: string }) => <MockText testID="status-bar">{style}</MockText>,
  };
});

beforeEach(async () => {
  await resetAll();
});

describe('NFR-022 app-wide status bar', () => {
  it('NFR-022 light theme: dark status bar icons, readable on the light background', async () => {
    useThemeStore.setState({ preference: 'light' });
    await renderApp(<ThemedStatusBar />);
    expect(screen.getByTestId('status-bar')).toHaveTextContent('dark');
  });

  it('NFR-022 dark theme: light status bar icons, readable on the dark background', async () => {
    useThemeStore.setState({ preference: 'dark' });
    await renderApp(<ThemedStatusBar />);
    expect(screen.getByTestId('status-bar')).toHaveTextContent('light');
  });

  it('NFR-022 follows a theme change while the app is open', async () => {
    useThemeStore.setState({ preference: 'light' });
    await renderApp(
      <>
        <ThemedStatusBar />
        <Text>home</Text>
      </>,
    );
    await act(async () => useThemeStore.getState().setPreference('dark'));
    expect(screen.getByTestId('status-bar')).toHaveTextContent('light');
  });
});
