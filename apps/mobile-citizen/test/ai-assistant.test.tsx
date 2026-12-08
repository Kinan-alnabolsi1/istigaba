// S8 P1: the AI assistant screen shell reached from the home card (FR-013, NFR-014, NFR-022; design
// 09-ai-assistant): header with title and subtitle, intro bubble, identity note and the composer.
// Sending a description arrives in P2, so the composer is shown disabled and nothing is requested.
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AssistantScreen } from '../src/features/ai-draft';
import { aiDraftsApi } from '../src/features/ai-draft/api/aiDrafts.api';
import { api } from '../src/lib/api';
import { useLanguageStore } from '../src/stores/language.store';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

const ar = resources.ar.mobile.aiDraft.assistant;
const en = resources.en.mobile.aiDraft.assistant;
const HIDDEN = { includeHiddenElements: true };

beforeEach(async () => {
  await resetAll();
  mockRouter.push.mockClear();
  mockRouter.back.mockClear();
  await signInAs('Citizen');
});

describe('FR-013 AI assistant screen (S8 P1 shell)', () => {
  it('FR-013 shows the header, the intro bubble and the identity note in Arabic', async () => {
    await renderApp(<AssistantScreen />);

    expect(await screen.findByRole('header', { name: ar.title })).toBeTruthy();
    expect(screen.getByText(ar.subtitle)).toBeTruthy();
    expect(screen.getByText(ar.intro)).toBeTruthy();
    expect(screen.getByText(ar.privacy)).toBeTruthy();
    expect(screen.getByTestId('ai-bubble-assistant')).toBeTruthy();
  });

  it('FR-013 NFR-022 shows the English copy and mirrors the back arrow for LTR', async () => {
    await act(async () => useLanguageStore.getState().setLanguage('en'));
    await renderApp(<AssistantScreen />);

    expect(await screen.findByRole('header', { name: en.title })).toBeTruthy();
    expect(screen.getByText(en.subtitle)).toBeTruthy();
    expect(screen.getByText(en.intro)).toBeTruthy();
    expect(screen.getByText(en.privacy)).toBeTruthy();
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();
    expect(screen.getByPlaceholderText(en.placeholder)).toBeTruthy();
  });

  it('NFR-022 the Arabic header uses the RTL back arrow and Back returns to home', async () => {
    await renderApp(<AssistantScreen />);

    expect(await screen.findByTestId('back-arrow-right')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: resources.ar.mobile.reports.form.back }),
    );

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('FR-013 FR-017 the composer is disabled until P2 and creates no draft or report', async () => {
    const request = jest.spyOn(api, 'request');
    const textDraft = jest.spyOn(aiDraftsApi, 'createFromText');
    const audioDraft = jest.spyOn(aiDraftsApi, 'createFromAudio');
    await renderApp(<AssistantScreen />);

    const input = await screen.findByPlaceholderText(ar.placeholder);
    expect(input.props.editable).toBe(false);
    const send = screen.getByRole('button', { name: ar.send });
    const voice = screen.getByRole('button', { name: ar.voice });
    expect(send.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(voice.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));

    await fireEvent.press(send);
    await fireEvent.press(voice);

    expect(textDraft).not.toHaveBeenCalled();
    expect(audioDraft).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('NFR-014 the identity note carries a lock icon and is read as one sentence', async () => {
    await renderApp(<AssistantScreen />);

    const note = await screen.findByTestId('ai-privacy-note');
    expect(note.props.accessibilityLabel).toBe(ar.privacy);
    expect(screen.getByTestId('ai-privacy-lock', HIDDEN)).toBeTruthy();
  });
});
