import { describe, expect, it } from 'vitest';
import { createSessionController, RoleNotAllowedError } from '../src';
import { fakeAuthApi, httpError, memoryStorage, networkError, pair, user } from './fakes';

const credentials = { email: 'sara@example.com', password: 'secret-123' };

function setup(opts: { stored?: string; api?: Parameters<typeof fakeAuthApi>[0] } = {}) {
  const storage = memoryStorage(opts.stored);
  const api = fakeAuthApi(opts.api);
  const session = createSessionController({
    storage,
    getAuthApi: () => api,
    allowedRole: 'Citizen',
  });
  return { storage, api, session };
}

describe('session controller', () => {
  it('FR-002 login keeps access token in memory and refresh token in storage', async () => {
    const tokens = pair();
    const { storage, session } = setup({ api: { login: async () => tokens } });

    const me = await session.signIn(credentials);

    expect(me.role).toBe('Citizen');
    expect(session.getAccessToken()).toBe(tokens.access_token);
    expect(storage.value).toBe(tokens.refresh_token);
    expect(session.store.getState()).toEqual({ status: 'signedIn', reason: null });
  });

  it('NFR-006 refresh rotates and persists the new token before resolving', async () => {
    const rotated = pair();
    const { storage, api, session } = setup({
      stored: 'refresh-old',
      api: { refresh: async () => rotated },
    });

    const access = await session.refresh();

    expect(api.calls.refresh).toEqual([['refresh-old']]);
    expect(access).toBe(rotated.access_token);
    expect(storage.value).toBe(rotated.refresh_token);
    expect(session.getAccessToken()).toBe(rotated.access_token);
  });

  it('NFR-006 refresh rejects without a stored token and never calls the API', async () => {
    const { api, session } = setup();

    await expect(session.refresh()).rejects.toThrow();
    expect(api.calls.refresh).toHaveLength(0);
  });

  it('NFR-006 concurrent refresh calls share one rotation', async () => {
    const { api, session } = setup({ stored: 'refresh-old' });

    await Promise.all([session.refresh(), session.refresh(), session.refresh()]);

    expect(api.calls.refresh).toHaveLength(1);
  });

  it('FR-003 concurrent expiry signs out exactly once', async () => {
    const { storage, session } = setup();
    await session.signIn(credentials);
    const seen: string[] = [];
    session.store.subscribe((s) => seen.push(`${s.status}:${s.reason}`));

    session.expire();
    session.expire();
    session.expire();
    await Promise.resolve();

    expect(seen).toEqual(['signedOut:expired']);
    expect(session.getAccessToken()).toBeNull();
    expect(storage.value).toBeNull();
  });

  it('FR-003 logout revokes the refresh token on the server', async () => {
    const tokens = pair();
    const { api, session } = setup({ api: { login: async () => tokens } });
    await session.signIn(credentials);

    await session.signOut();

    expect(api.calls.logout).toEqual([[tokens.refresh_token]]);
    expect(session.store.getState()).toEqual({ status: 'signedOut', reason: null });
  });

  it('FR-003 logout clears storage even when the API call fails', async () => {
    const { storage, session } = setup({
      api: {
        logout: async () => {
          throw networkError();
        },
      },
    });
    await session.signIn(credentials);

    await session.signOut();

    expect(storage.value).toBeNull();
    expect(session.getAccessToken()).toBeNull();
    expect(session.store.getState().status).toBe('signedOut');
  });

  it('FR-004 rejects a role not allowed for this app and logs out', async () => {
    const { storage, api, session } = setup({ api: { me: async () => user('Dispatcher') } });

    await expect(session.signIn(credentials)).rejects.toBeInstanceOf(RoleNotAllowedError);

    expect(api.calls.logout).toHaveLength(1);
    expect(storage.value).toBeNull();
    expect(session.getAccessToken()).toBeNull();
    expect(session.store.getState()).toEqual({ status: 'signedOut', reason: 'roleNotAllowed' });
  });

  it('NFR-006 change password replaces both tokens', async () => {
    const fresh = pair();
    const { storage, session } = setup({ api: { changePassword: async () => fresh } });
    await session.signIn(credentials);

    await session.changePassword({ current_password: 'secret-123', new_password: 'secret-456' });

    expect(storage.value).toBe(fresh.refresh_token);
    expect(session.getAccessToken()).toBe(fresh.access_token);
  });

  it('FR-001 register then logs in with the same credentials', async () => {
    const { api, session } = setup();
    const body = {
      full_name: 'Sara Ahmad',
      phone: '+963900000000',
      otp: '123456',
      id_front: 'YQ==',
      id_back: 'Yg==',
      ...credentials,
    };

    const me = await session.register(body);

    expect(api.calls.register).toEqual([[body]]);
    expect(api.calls.login).toEqual([[credentials]]);
    expect(me.email).toBe(credentials.email);
    expect(session.store.getState().status).toBe('signedIn');
  });

  it('FR-002 bootstrap without a stored token is signed out', async () => {
    const { api, session } = setup();

    expect(await session.bootstrap()).toBeNull();

    expect(api.calls.refresh).toHaveLength(0);
    expect(session.store.getState()).toEqual({ status: 'signedOut', reason: null });
  });

  it('FR-002 bootstrap restores a stored session', async () => {
    const { session } = setup({ stored: 'refresh-old' });

    const me = await session.bootstrap();

    expect(me?.role).toBe('Citizen');
    expect(session.store.getState().status).toBe('signedIn');
  });

  it('FR-002 bootstrap keeps the session on a network failure', async () => {
    const { storage, session } = setup({
      stored: 'refresh-old',
      api: {
        refresh: async () => {
          throw networkError();
        },
      },
    });

    expect(await session.bootstrap()).toBeNull();

    expect(storage.value).toBe('refresh-old');
    expect(session.store.getState().status).toBe('offline');
  });

  it('FR-002 bootstrap clears a revoked session', async () => {
    const { storage, session } = setup({
      stored: 'refresh-old',
      api: {
        refresh: async () => {
          throw httpError(401, 'unauthenticated');
        },
      },
    });

    expect(await session.bootstrap()).toBeNull();

    expect(storage.value).toBeNull();
    expect(session.store.getState()).toEqual({ status: 'signedOut', reason: 'expired' });
  });

  it('FR-004 bootstrap signs out a stored session of another role', async () => {
    const { storage, session } = setup({
      stored: 'refresh-old',
      api: { me: async () => user('Field Unit Representative') },
    });

    expect(await session.bootstrap()).toBeNull();

    expect(storage.value).toBeNull();
    expect(session.store.getState()).toEqual({ status: 'signedOut', reason: 'roleNotAllowed' });
  });
});
