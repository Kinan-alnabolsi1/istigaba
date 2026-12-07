import type { ApiClient } from '@istigaba/api-client';
import type { AuthApi, LoginRequest } from './types';

/**
 * Thin typed calls over the shared API client; no logic lives here. `meExample` names a Prism
 * example for GET /me only (`Prefer: example=<name>`); the caller passes it for the mock target only.
 */
export function createAuthApi(
  api: ApiClient,
  application?: LoginRequest['application'],
  meExample?: string,
): AuthApi {
  const meConfig = meExample ? { config: { headers: { Prefer: `example=${meExample}` } } } : {};
  return {
    login: (body) =>
      api.request('post', '/auth/login', { body: application ? { ...body, application } : body }),
    register: (body) => api.request('post', '/auth/register', { body }),
    refresh: (refreshToken) =>
      api.request('post', '/auth/refresh', { body: { refresh_token: refreshToken } }),
    async logout(refreshToken) {
      await api.request('post', '/auth/logout', { body: { refresh_token: refreshToken } });
    },
    me: () => api.request('get', '/me', meConfig),
    updateProfile: (body) => api.request('patch', '/me', { body }),
    changePassword: (body) => api.request('post', '/me/password', { body }),
    async setLocationConsent(value) {
      await api.request('put', '/me/location-consent', { body: { location_consent: value } });
    },
  };
}
