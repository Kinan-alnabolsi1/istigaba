import { resources } from '@istigaba/i18n';
import { render, screen } from '@testing-library/react-native';
import { AppProviders } from '../src/components/AppProviders';
import { DevApiTargetBadge } from '../src/components/DevApiTargetBadge';
import { apiTarget } from '../src/lib/api';

describe('NFR-022 dev API target badge (API_ENVIRONMENTS.md)', () => {
  it('NFR-022 uses the explicitly selected Prism mock target from test/setup.ts', () => {
    expect(apiTarget).toEqual({ target: 'mock', baseURL: 'http://prism.test' });
  });

  it('NFR-022 shows the active target in development builds with i18n text', async () => {
    await render(
      <AppProviders>
        <DevApiTargetBadge visible />
      </AppProviders>,
    );
    const label = resources.ar.mobile.dev.apiTargetBadge.replace(
      '{{target}}',
      resources.ar.mobile.dev.apiTargets.mock,
    );
    expect(await screen.findByText(label)).toBeTruthy();
  });

  it('NFR-022 leaves the real API screen clear even during development', async () => {
    const original = apiTarget.target;
    try {
      apiTarget.target = 'api';
      await render(
        <AppProviders>
          <DevApiTargetBadge visible />
        </AppProviders>,
      );
      expect(screen.queryByTestId('dev-api-target')).toBeNull();
    } finally {
      apiTarget.target = original;
    }
  });

  it('NFR-022 renders nothing in release builds', async () => {
    await render(
      <AppProviders>
        <DevApiTargetBadge visible={false} />
      </AppProviders>,
    );
    expect(screen.queryByTestId('dev-api-target')).toBeNull();
  });
});
