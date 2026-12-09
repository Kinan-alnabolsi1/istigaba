// S5 P3 (T6): the "SOS sent" screen (design 07). It reads the report the send just cached, so it
// makes no request of its own. The map (D3) stays hidden; the chat button arrived in S9 P2 (see
// chat-entry.test.tsx). Without a point,
// it says the request went without a location (no design, needs review).
import { resources } from '@istigaba/i18n';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useQueryClient } from '@tanstack/react-query';
import type * as ReactModule from 'react';
import { useState, type ReactNode } from 'react';
import { BackHandler } from 'react-native';
import { SosSentScreen } from '../src/features/sos';
import type { CitizenReport } from '../src/features/sos/api/sos.api';
import { myReportsApi } from '../src/features/my-reports/api/myReports.api';
import { useLanguageStore } from '../src/stores/language.store';
import { renderApp, resetAll, signInAs } from './fixtures';

const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
const mockParams: { id?: string } = {};
// Focus follows mounting; `mockFocus.blur()` runs the effect's cleanup, as when another screen
// (tracking, from "Track report status") is pushed on top of the sent screen.
const mockFocus: { blur: (() => void) | null } = { blur: null };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof ReactModule>('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) =>
      useEffect(() => {
        const cleanup = effect();
        mockFocus.blur = () => cleanup?.();
        return cleanup;
      }, [effect]),
  };
});

const ar = resources.ar;
const en = resources.en;
const ID = '5e2a91c7-1111-4222-8333-444455556666';
const NOW = new Date();
NOW.setHours(22, 58, 0, 0);

function report(extra: Partial<CitizenReport> = {}): CitizenReport {
  return {
    id: ID,
    source: 'sos',
    report_type: { id: 1, name: 'SOS عام', category: 'طوارئ' },
    is_anonymous: false,
    status: 'received',
    severity: 'critical',
    location: { latitude: 33.5024, longitude: 36.2493 },
    created_at: NOW.toISOString(),
    timeline: [{ status: 'received', changed_at: NOW.toISOString() }],
    attachments: [],
    ...extra,
  } as CitizenReport;
}

type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
let backListener: BackListener | null = null;

/** Puts the report in the cache the way the countdown does after a 201/200. */
function Seeded({ data, children }: { data: CitizenReport; children: ReactNode }) {
  const client = useQueryClient();
  useState(() => client.setQueryData(['my-reports', 'detail', data.id], data));
  return <>{children}</>;
}

async function renderSent(data: CitizenReport = report(), language: 'ar' | 'en' = 'ar') {
  useLanguageStore.getState().setLanguage(language);
  mockParams.id = data.id;
  const view = await renderApp(
    <Seeded data={data}>
      <SosSentScreen />
    </Seeded>,
  );
  return view;
}

let getSpy: jest.SpyInstance;

beforeEach(async () => {
  await resetAll();
  await signInAs('Citizen');
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  getSpy = jest.spyOn(myReportsApi, 'get').mockImplementation(() => new Promise(() => {}));
  backListener = null;
  mockFocus.blur = null;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, listener) => {
    backListener = listener;
    return { remove: () => (backListener = null) } as never;
  });
});

describe('FR-006 SOS sent screen (design 07)', () => {
  it('FR-006 shows the success heading, the summary of the returned report and the location sent', async () => {
    await renderSent();
    const sent = ar.mobile.sos.sent;
    expect(screen.getByText(sent.header)).toBeTruthy();
    expect(screen.getByText(sent.title)).toBeTruthy();
    expect(screen.getByText(sent.body)).toBeTruthy();
    expect(screen.getByText('SOS عام')).toBeTruthy();
    expect(screen.getByText('‎#5E2A91C7')).toBeTruthy();
    expect(screen.getByText('الخطورة: حرجة')).toBeTruthy();
    expect(screen.getByText(ar.reports.status.received)).toBeTruthy();
    expect(screen.getByText(/22:58/)).toBeTruthy();
    expect(screen.getByText(sent.locationSent)).toBeTruthy();
    expect(screen.getByText('‎33.5024, 36.2493')).toBeTruthy();
    expect(screen.queryByText(sent.noLocation)).toBeNull();
  });

  it('FR-006 needs no request of its own: it reads the report the send cached', async () => {
    await renderSent();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('FR-006 without a location: says it was sent without one, shows no coordinates and no map', async () => {
    await renderSent(report({ location: null }));
    const sos = ar.mobile.sos;
    expect(screen.getByText(sos.sent.noLocation)).toBeTruthy();
    expect(screen.getByText(sos.location.unavailable)).toBeTruthy();
    expect(screen.queryByText(sos.sent.locationSent)).toBeNull();
    expect(screen.queryByText(/\d+\.\d{4}, \d+\.\d{4}/)).toBeNull();
  });

  it('FR-006 a missing location field is treated like null (never an invented point)', async () => {
    const data = report();
    delete (data as { location?: unknown }).location;
    await renderSent(data);
    expect(screen.getByText(ar.mobile.sos.sent.noLocation)).toBeTruthy();
  });

  it('FR-006 FR-025 no map (D3); the buttons are back, chat (S9 P2) and track', async () => {
    await renderSent();
    expect(screen.queryByTestId('sos-sent-map')).toBeNull();
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names).toEqual([
      ar.mobile.sos.errors.backHome,
      ar.mobile.chat.open,
      ar.mobile.sos.sent.track,
    ]);
  });

  it('FR-006 Track report status opens the tracking screen of this report', async () => {
    await renderSent();
    await fireEvent.press(screen.getByRole('button', { name: ar.mobile.sos.sent.track }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/reports/[id]', params: { id: ID } });
  });

  it('FR-006 the header back arrow goes home, never back to the countdown', async () => {
    await renderSent();
    await fireEvent.press(screen.getByRole('button', { name: ar.mobile.sos.errors.backHome }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('FR-006 Android back goes home too', async () => {
    await renderSent();
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = backListener?.({} as Parameters<BackListener>[0]);
    });
    expect(handled).toBe(true);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('FR-006 Android back on a screen opened over the sent screen is left to that screen', async () => {
    await renderSent();
    expect(backListener).not.toBeNull();
    await act(async () => mockFocus.blur?.());
    expect(backListener).toBeNull();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('FR-006 without severity in the response no severity badge is invented', async () => {
    await renderSent(report({ severity: null }));
    expect(screen.queryByText(/الخطورة/)).toBeNull();
  });
});

describe('NFR-022 SOS sent screen: languages', () => {
  it('NFR-022 Arabic: Arabic copy; the stored Arabic type name; Latin digits with LRM', async () => {
    await renderSent();
    expect(useLanguageStore.getState().language).toBe('ar');
    expect(screen.getByText(ar.mobile.sos.sent.track)).toBeTruthy();
    expect(screen.getByText('‎33.5024, 36.2493')).toBeTruthy();
  });

  it('NFR-022 English: English copy, the same stored Arabic type name (S3 D1)', async () => {
    await renderSent(report(), 'en');
    const sent = en.mobile.sos.sent;
    expect(screen.getByText(sent.title)).toBeTruthy();
    expect(screen.getByText(sent.track)).toBeTruthy();
    expect(screen.getByText('Severity: Critical')).toBeTruthy();
    expect(screen.getByText(en.reports.status.received)).toBeTruthy();
    expect(screen.getByText('SOS عام')).toBeTruthy();
    expect(screen.getByText(/Today 22:58/)).toBeTruthy();
  });

  it('NFR-022 English without a location', async () => {
    await renderSent(report({ location: null }), 'en');
    expect(screen.getByText(en.mobile.sos.sent.noLocation)).toBeTruthy();
    expect(screen.getByText(en.mobile.sos.location.unavailable)).toBeTruthy();
  });

  it('NFR-022 the back arrow points to the start edge (right in Arabic, left in English)', async () => {
    const view = await renderSent();
    expect(screen.getByTestId('back-arrow-right')).toBeTruthy();
    await view.unmount();
    await renderSent(report(), 'en');
    expect(screen.getByTestId('back-arrow-left')).toBeTruthy();
  });
});
