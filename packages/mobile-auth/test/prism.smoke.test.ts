// Contract smoke test against the Prism mock of docs/api/openapi.yaml (`pnpm mock:api`).
// Opt-in: PRISM_URL=http://127.0.0.1:4010 pnpm --filter @istigaba/mobile-auth test
import { createApiClient } from '@istigaba/api-client';
import { describe, expect, it } from 'vitest';
import { createAuthApi } from '../src';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const PRISM_URL = env?.PRISM_URL;

describe.skipIf(!PRISM_URL)('Prism contract smoke', () => {
  let accessToken: string | null = null;
  const api = createApiClient({
    baseURL: PRISM_URL ?? '',
    getAccessToken: () => accessToken,
    refresh: () => Promise.reject(new Error('not used')),
    getLanguage: () => 'ar',
  });
  const auth = createAuthApi(api);

  it('FR-002 login returns a bearer token pair', async () => {
    const pair = await auth.login({ email: 'sara@example.com', password: 'secret-123' });
    expect(pair.token_type).toBe('Bearer');
    expect(typeof pair.access_token).toBe('string');
    expect(typeof pair.refresh_token).toBe('string');
    expect(typeof pair.expires_in).toBe('number');
    accessToken = pair.access_token;
  });

  it('FR-004 /me returns the role and permissions', async () => {
    const me = await auth.me();
    expect(me.role).toEqual(expect.any(String));
    expect(Array.isArray(me.permissions)).toBe(true);
  });

  it('FR-001 register returns the created citizen', async () => {
    const created = await auth.register({
      otp: '123456',
      id_front: 'YQ==',
      id_back: 'Yg==',
      full_name: 'Sara Ahmad',
      email: 'sara@example.com',
      phone: '+963900000000',
      password: 'secret-123',
    });
    expect(created.role).toBe('Citizen');
  });

  it('NFR-006 refresh, password change, consent and logout match the contract', async () => {
    expect((await auth.refresh('opaque')).token_type).toBe('Bearer');
    expect(
      (await auth.changePassword({ current_password: 'secret-123', new_password: 'secret-456' }))
        .token_type,
    ).toBe('Bearer');
    await expect(auth.setLocationConsent(true)).resolves.toBeUndefined();
    await expect(auth.logout('opaque')).resolves.toBeUndefined();
  });
});
