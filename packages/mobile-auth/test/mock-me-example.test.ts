// S7 P8a (Track A approval, CONTRACT_NOTES_TRACK_B.md "S7 P8a"): against the Prism mock only, the field
// app asks for the `fieldUnitRepresentative` example on GET /me (Prism's default is `citizen`). The
// header is per request; it never reaches the real API, PATCH /me, sign-in or any other call.
import { describe, expect, it } from 'vitest';
import { createMobileAuth, type ApiTarget, type MobileAuthOptions } from '../src';
import { memoryStorage, pair, user } from './fakes';

type Seen = { method: string; url: string; prefer: string | undefined };

function makeAuth(
  allowedRole: MobileAuthOptions['allowedRole'],
  apiTarget: ApiTarget | undefined,
  storage = memoryStorage(),
) {
  const auth = createMobileAuth({
    baseURL: 'http://mock.test',
    storage,
    getLanguage: () => 'ar',
    allowedRole,
    ...(apiTarget !== undefined ? { apiTarget } : {}),
  });
  const seen: Seen[] = [];
  auth.api.http.defaults.adapter = async (config) => {
    const prefer = config.headers.get('Prefer');
    seen.push({
      method: (config.method ?? '').toUpperCase(),
      url: config.url ?? '',
      prefer: typeof prefer === 'string' ? prefer : undefined,
    });
    const isPair = config.url === '/auth/login' || config.url === '/auth/refresh';
    return {
      config,
      data: isPair ? pair() : user(allowedRole),
      headers: {},
      status: 200,
      statusText: 'OK',
    };
  };
  return { auth, seen };
}

const credentials = { email: 'rep@example.test', password: 'password-123' };
const PREFER = 'example=fieldUnitRepresentative';

describe('Prism field profile example on GET /me (S7 P8a)', () => {
  it('FR-002 FR-004 field app on the mock target asks Prism for the field profile on GET /me only', async () => {
    const { auth, seen } = makeAuth('Field Unit Representative', 'mock');

    await auth.session.signIn(credentials);
    await auth.authApi.me();
    await auth.authApi.updateProfile({ full_name: 'Rep' });

    expect(seen).toEqual([
      { method: 'POST', url: '/auth/login', prefer: undefined },
      { method: 'GET', url: '/me', prefer: PREFER },
      { method: 'GET', url: '/me', prefer: PREFER },
      { method: 'PATCH', url: '/me', prefer: undefined },
    ]);
  });

  it('FR-004 field app on the mock target also asks for it when restoring a session', async () => {
    const { auth, seen } = makeAuth('Field Unit Representative', 'mock', memoryStorage('stored'));

    await expect(auth.session.bootstrap()).resolves.toMatchObject({
      role: 'Field Unit Representative',
    });

    expect(seen).toEqual([
      { method: 'POST', url: '/auth/refresh', prefer: undefined },
      { method: 'GET', url: '/me', prefer: PREFER },
    ]);
  });

  it('NFR-007 field app on the real API target never sends the Prism header', async () => {
    const { auth, seen } = makeAuth('Field Unit Representative', 'api');

    await auth.session.signIn(credentials);
    await auth.authApi.me();

    expect(seen.map((s) => s.prefer)).toEqual([undefined, undefined, undefined]);
  });

  it('NFR-007 no Prism header when the target is not given', async () => {
    const { auth, seen } = makeAuth('Field Unit Representative', undefined);

    await auth.session.signIn(credentials);

    expect(seen.map((s) => s.prefer)).toEqual([undefined, undefined]);
  });

  it('FR-002 citizen app on the mock target keeps the default /me example', async () => {
    const { auth, seen } = makeAuth('Citizen', 'mock');

    await auth.session.signIn(credentials);

    expect(seen.map((s) => s.prefer)).toEqual([undefined, undefined]);
  });
});
