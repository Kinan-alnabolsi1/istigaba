// S7 P8a (Track A approval, CONTRACT_NOTES_TRACK_B.md "S7 P8a"): the field app's GET /me asks Prism for
// the `fieldUnitRepresentative` example on the mock target only; the real API target never gets it.
import type * as Api from '../src/lib/api';

function preferOnMe(api: typeof Api): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    api.auth.api.http.defaults.adapter = async (config) => {
      const prefer = config.headers.get('Prefer');
      resolve(typeof prefer === 'string' ? prefer : undefined);
      return { config, data: {}, headers: {}, status: 200, statusText: 'OK' };
    };
    api.auth.authApi.me().catch(reject);
  });
}

function loadApi(target: 'mock' | 'api'): typeof Api {
  const saved = { ...process.env };
  let api!: typeof Api;
  process.env.EXPO_PUBLIC_API_TARGET = target;
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://laravel.test/api/v1';
  process.env.EXPO_PUBLIC_MOCK_API_BASE_URL = 'http://prism.test';
  jest.isolateModules(() => {
    api = require('../src/lib/api');
  });
  process.env = saved;
  return api;
}

describe('field GET /me Prism example (S7 P8a)', () => {
  it('FR-004 NFR-022 the mock target asks Prism for the field representative profile', async () => {
    const api = loadApi('mock');
    expect(api.apiTarget.target).toBe('mock');
    await expect(preferOnMe(api)).resolves.toBe('example=fieldUnitRepresentative');
  });

  it('NFR-007 the real API target sends no Prism header', async () => {
    const api = loadApi('api');
    expect(api.apiTarget.target).toBe('api');
    await expect(preferOnMe(api)).resolves.toBeUndefined();
  });
});
