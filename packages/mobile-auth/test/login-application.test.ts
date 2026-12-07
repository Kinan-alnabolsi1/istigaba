import { expect, it } from 'vitest';
import { createMobileAuth } from '../src';
import { memoryStorage, pair, user } from './fakes';

it.each([
  ['Citizen', 'mobile-citizen'],
  ['Field Unit Representative', 'mobile-field'],
] as const)(
  'FR-002 sends the fixed mobile application for %s sign-in',
  async (allowedRole, application) => {
    const auth = createMobileAuth({
      baseURL: 'http://api.test/api/v1',
      storage: memoryStorage(),
      getLanguage: () => 'ar',
      allowedRole,
    });
    const paths: (string | undefined)[] = [];
    const credentials = { email: 'sara@example.com', password: 'password-123' };
    auth.api.http.defaults.adapter = async (config) => {
      paths.push(config.url);
      if (config.url === '/auth/login') {
        expect(JSON.parse(config.data)).toEqual({ ...credentials, application });
      }
      return {
        config,
        data: config.url === '/auth/login' ? pair() : user(allowedRole),
        headers: {},
        status: 200,
        statusText: 'OK',
      };
    };

    await expect(auth.session.signIn(credentials)).resolves.toMatchObject({ role: allowedRole });
    expect(paths).toEqual(['/auth/login', '/me']);
  },
);
