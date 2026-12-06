/**
 * @jest-environment node
 */
// Node environment: real HTTP to Prism (the React Native test environment has no network).
// Contract smoke test of the notification calls (S6 P1) against the Prism mock of
// docs/api/openapi.yaml. Opt-in: start `pnpm mock:api`, then
// PRISM_URL=http://127.0.0.1:4010 pnpm --filter mobile-citizen test
import type * as ApiClient from '@istigaba/api-client';
import { notificationsApi } from '../src/features/notifications/api/notifications.api';

const PRISM_URL = process.env.PRISM_URL;

// The feature's API module runs unchanged; only the client points at Prism with a dummy bearer.
jest.mock('../src/lib/api', () => {
  const { createApiClient: create } = jest.requireActual<typeof ApiClient>('@istigaba/api-client');
  return {
    api: create({
      baseURL: process.env.PRISM_URL ?? 'http://prism.invalid',
      getAccessToken: () => 'prism-token',
      refresh: () => Promise.reject(new Error('not used')),
      getLanguage: () => 'ar',
    }),
  };
});

const describeIfPrism = PRISM_URL ? describe : describe.skip;

describeIfPrism('Prism contract smoke: notifications', () => {
  it('FR-011 FR-038 listMyNotifications returns notifications and a page with unread_count', async () => {
    const result = await notificationsApi.list({ page: 1, per_page: 20 });
    expect(Array.isArray(result.data)).toBe(true);
    for (const notification of result.data) {
      expect(notification).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          type: expect.stringMatching(/^(status_update|assignment|closure|geographic_alert)$/),
          title: expect.any(String),
          is_read: expect.any(Boolean),
          created_at: expect.any(String),
        }),
      );
    }
    expect(result.meta).toEqual(
      expect.objectContaining({
        page: expect.any(Number),
        per_page: expect.any(Number),
        total: expect.any(Number),
      }),
    );
    // Optional in PageMeta (Track A N-G2); Prism sends the example value.
    expect(typeof result.meta.unread_count).toBe('number');
  });

  it('FR-011 the bell count request (per_page=1) is accepted and carries meta.unread_count', async () => {
    // S6 P2: the home bell reads only `meta.unread_count` from this one-row page.
    const result = await notificationsApi.list({ per_page: 1 });
    expect(Array.isArray(result.data)).toBe(true);
    expect(typeof result.meta.unread_count).toBe('number');
  });

  it('FR-011 markNotificationRead answers 204 (no body)', async () => {
    await expect(
      notificationsApi.markRead('5c1e0a7b-0000-4000-8000-000000000001'),
    ).resolves.toBeUndefined();
  });

  it('FR-011 markAllNotificationsRead answers 204 (no body)', async () => {
    await expect(notificationsApi.markAllRead()).resolves.toBeUndefined();
  });
});
