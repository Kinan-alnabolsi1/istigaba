// Server data must not outlive the session that read it (NFR-016). Runs the real AuthGate and session
// controller; only the navigator is replaced, so nothing refills the cache.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { AuthGate } from '../src/features/auth';
import { auth } from '../src/lib/api';
import { renderApp, resetAll, signInAs } from './fixtures';

jest.mock('expo-router', () => {
  const Stack = Object.assign(() => null, { Protected: () => null, Screen: () => null });
  return { Stack, useRouter: () => ({ push: jest.fn(), back: jest.fn() }) };
});

const KEYS = [
  ['my-reports', 'list'],
  ['area-alerts', 'list'],
  ['notifications', 'list'],
];
let queryClient: QueryClient;

function App() {
  queryClient = useQueryClient();
  return <AuthGate onReady={() => undefined} />;
}

const cached = () => KEYS.filter((key) => queryClient.getQueryData(key) !== undefined);

beforeEach(resetAll);

it('FR-003 FR-010 FR-012 NFR-016 an expired session removes the server data from memory', async () => {
  await renderApp(<App />);
  await act(async () => void (await signInAs('Citizen')));
  await act(async () => KEYS.forEach((key) => queryClient.setQueryData(key, ['private'])));
  expect(cached()).toEqual(KEYS);

  await act(async () => auth.session.expire());

  expect(auth.session.store.getState()).toMatchObject({ status: 'signedOut', reason: 'expired' });
  expect(cached()).toEqual([]);
  expect(queryClient.getQueryData(['me'])).toBeUndefined();
  expect(await SecureStore.getItemAsync('istigaba.refresh_token')).toBeNull();
});
