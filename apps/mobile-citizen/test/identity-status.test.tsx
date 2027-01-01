import { resources } from '@istigaba/i18n';
import { fireEvent, screen, within, waitFor } from '@testing-library/react-native';
import * as Picker from 'expo-image-picker';
import { IdentityStatus } from '../src/features/profile/components/IdentityStatus';
import { api } from '../src/lib/api';
import { renderApp, resetAll, signInAs, user } from './fixtures';

jest.mock('expo-router', () => ({
  useFocusEffect: (focus: () => void) => require('react').useEffect(focus, [focus]),
}));

const labels = resources.ar.common.identity;
beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
});
afterEach(() => jest.restoreAllMocks());

it.each(['legacy', 'pending', 'approved'] as const)(
  'FR-001 shows status %s without document controls',
  async (status) => {
    jest.spyOn(api, 'request').mockResolvedValueOnce({ status, revision: 1, portrait: null });
    await renderApp(<IdentityStatus user={user('Citizen')} />);
    expect(await screen.findByText(labels[status])).toBeTruthy();
    const card = within(screen.getByTestId('citizen-profile-card'));
    expect(card.getByText(labels[status])).toBeTruthy();
    expect(card.getByText('Sara Ahmad')).toBeTruthy();
    expect(screen.queryByText(labels.resubmit)).toBeNull();
  },
);

it('FR-001 requires both replacement images and returns to pending', async () => {
  const send = jest
    .spyOn(api, 'request')
    .mockResolvedValueOnce({ status: 'rejected', revision: 1, portrait: null })
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({ status: 'pending', revision: 2, portrait: null });
  await renderApp(<IdentityStatus user={user('Citizen')} />);
  expect(await screen.findByText(labels.rejected)).toBeTruthy();
  const button = (name: string) => screen.getByRole('button', { name });
  for (const [label, base64] of [
    [labels.front, 'YWJj'],
    [labels.back, 'MTIz'],
  ] as const) {
    expect(button(labels.resubmit)).toBeDisabled();
    jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///example.jpg', base64, width: 10, height: 10 }],
    });
    await fireEvent.press(button(label));
  }
  await waitFor(() => expect(button(labels.resubmit)).toBeEnabled());
  await fireEvent.press(button(labels.resubmit));
  expect(await screen.findByText(labels.pending)).toBeTruthy();
  expect(send).toHaveBeenCalledWith('post', '/me/identity', {
    body: { revision: 1, id_front: 'YWJj', id_back: 'MTIz' },
  });
  expect(screen.queryByText(labels.resubmit)).toBeNull();
});
