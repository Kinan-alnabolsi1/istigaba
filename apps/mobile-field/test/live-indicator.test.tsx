// Connection indicator (plan S6-mobile §14.8, Track A TB-S7-1 item 5): the realtime connection state as
// a dot plus a localized label, never colour alone; hidden while realtime is idle (signed out,
// background, or Reverb not configured).
import { resources } from '@istigaba/i18n';
import { act, screen } from '@testing-library/react-native';
import { LiveIndicator } from '../src/components/LiveIndicator';
import { useLanguageStore } from '../src/stores/language.store';
import { useRealtimeStore } from '../src/stores/realtime.store';
import { renderApp, resetAll } from './fixtures';

const en = resources.en.mobile.live;
const ar = resources.ar.mobile.live;

beforeEach(async () => {
  await resetAll();
});

describe('live indicator', () => {
  it('NFR-004 NFR-018 shows each connection state as a text label (en)', async () => {
    useLanguageStore.getState().setLanguage('en');
    useRealtimeStore.setState({ status: 'connected' });
    await renderApp(<LiveIndicator />);
    expect(screen.getByText(en.connected)).toBeTruthy();
    expect(screen.getByLabelText(`${en.label}: ${en.connected}`)).toBeTruthy();

    await act(async () => useRealtimeStore.setState({ status: 'reconnecting' }));
    expect(screen.getByText(en.reconnecting)).toBeTruthy();
    await act(async () => useRealtimeStore.setState({ status: 'connecting' }));
    expect(screen.getByText(en.connecting)).toBeTruthy();
    await act(async () => useRealtimeStore.setState({ status: 'offline' }));
    expect(screen.getByText(en.offline)).toBeTruthy();
  });

  it('NFR-018 uses the Arabic labels by default', async () => {
    useRealtimeStore.setState({ status: 'connected' });
    await renderApp(<LiveIndicator />);
    expect(screen.getByText(ar.connected)).toBeTruthy();
    expect(screen.getByLabelText(`${ar.label}: ${ar.connected}`)).toBeTruthy();
  });

  it('NFR-004 is hidden while realtime is idle', async () => {
    await renderApp(<LiveIndicator />);
    expect(screen.queryByTestId('live-indicator')).toBeNull();
    await act(async () => useRealtimeStore.setState({ status: 'connected' }));
    expect(screen.getByTestId('live-indicator')).toBeTruthy();
  });
});
