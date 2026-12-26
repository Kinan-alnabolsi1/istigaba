import MockAdapter from 'axios-mock-adapter';
import { describe, expect, it } from 'vitest';
import {
  ApiError,
  REALTIME_CHANNELS,
  REALTIME_EVENTS,
  authorizeChannel,
  broadcastingAuthUrl,
  createApiClient,
} from '../src';

function setup() {
  const client = createApiClient({
    baseURL: 'http://api.test/api/v1',
    getAccessToken: () => 'access-1',
    refresh: async () => 'access-2',
    onSessionExpired: () => undefined,
    getLanguage: () => 'en',
  });
  return { client, mock: new MockAdapter(client.http) };
}

describe('S6 realtime channel authorization', () => {
  it('NFR-007 derives the auth endpoint outside /api/v1 (S6-D5)', () => {
    expect(broadcastingAuthUrl('http://127.0.0.1:8000/api/v1')).toBe(
      'http://127.0.0.1:8000/broadcasting/auth',
    );
    expect(broadcastingAuthUrl('https://api.example.org/api/v1/')).toBe(
      'https://api.example.org/broadcasting/auth',
    );
    expect(broadcastingAuthUrl('https://example.org/backend/api/v1')).toBe(
      'https://example.org/backend/broadcasting/auth',
    );
  });

  it('NFR-007 posts socket_id and channel_name with the Bearer token', async () => {
    const { client, mock } = setup();
    mock.onPost('http://api.test/broadcasting/auth').reply((config) => [
      200,
      {
        auth: `${String(config.headers?.Authorization)}|${String(config.data)}`,
      },
    ]);

    const result = await authorizeChannel(client.http, {
      socketId: '1.2',
      channelName: 'private-operations',
    });

    expect(result.auth).toBe(
      'Bearer access-1|{"socket_id":"1.2","channel_name":"private-operations"}',
    );
  });

  it('NFR-007 a refused subscription rejects with the normalized ApiError', async () => {
    const { client, mock } = setup();
    mock
      .onPost('http://api.test/broadcasting/auth')
      .reply(403, { code: 'forbidden', message: 'No', request_id: 'r1' });

    await expect(
      authorizeChannel(client.http, { socketId: '1.2', channelName: 'private-operations' }),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('FR-012 FR-027 keeps the personal delivery and operations hint distinct', () => {
    expect(REALTIME_EVENTS.geographicAlertReceived).toBe('geographic_alert.received');
    expect(REALTIME_EVENTS.alertCreated).toBe('alert.created');
  });

  it('FR-025 names the report-scoped hint for Echo without a double private prefix', () => {
    expect(REALTIME_CHANNELS.reportChat('r-1')).toBe('report-chat.r-1');
    expect(REALTIME_EVENTS.chatMessageCreated).toBe('chat.message.created');
  });

  it('FR-011 names the private channels as the server authorizes them', () => {
    expect(REALTIME_CHANNELS.operations).toBe('operations');
    expect(REALTIME_CHANNELS.user('u-1')).toBe('user.u-1');
    expect(REALTIME_CHANNELS.fieldUnit(4)).toBe('field-unit.4');
  });
});
