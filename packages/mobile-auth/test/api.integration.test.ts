// End-to-end check of the mobile session flow against Track A's real S1 backend.
// Opt-in: start the isolated SMTP test server described in docs/plans/S1.md, then
//   API_URL=http://127.0.0.1:8018/api/v1 pnpm --filter @istigaba/mobile-auth test
// Each run registers one new citizen (unique email/phone) and makes 5 login attempts, staying
// under the approved limits (registration 15/hour and 45/day per IP, login 10/min). Lockout is not exercised here: it
// would lock the test account for 15 minutes.
import { createApiClient, isApiError, type ApiError } from '@istigaba/api-client';
import { describe, expect, it } from 'vitest';
import { createMobileAuth, toFormErrors, type MobileAuth } from '../src';
import { registration } from './registration.cjs';
import { memoryStorage } from './fakes';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const API_URL = env?.API_URL;

async function apiErrorOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('Expected the call to fail');
}

/** A client that only ever sends the given access token (no refresh), to probe revocation. */
function rawClient(token: string) {
  return createApiClient({
    baseURL: API_URL ?? '',
    getAccessToken: () => token,
    refresh: () => Promise.reject(new Error('no refresh in probes')),
    getLanguage: () => 'en',
  });
}

describe.skipIf(!API_URL)('real S1 backend (Track A)', () => {
  const stamp = Date.now();
  const email = `s1-mobile-${stamp}@example.com`;
  const phone = `+9639${String(stamp).slice(-8)}`;
  let proof: Awaited<ReturnType<typeof registration>>;
  let password = 'secret-123';
  const storage = memoryStorage();
  const make = (role: 'Citizen' | 'Field Unit Representative', s = storage): MobileAuth =>
    createMobileAuth({
      baseURL: API_URL ?? '',
      storage: s,
      getLanguage: () => 'ar',
      allowedRole: role,
    });
  const citizen = make('Citizen');

  it('FR-002 a wrong password returns 401 invalid_credentials', async () => {
    const error = await apiErrorOf(
      citizen.session.signIn({ email: `nobody-${stamp}@example.com`, password: 'wrong-pass' }),
    );
    expect(error.status).toBe(401);
    expect(error.code).toBe('invalid_credentials');
    expect(toFormErrors(error, 'login').form).toEqual({ key: 'errors:invalid_credentials' });
    expect(citizen.session.getAccessToken()).toBeNull();
  });

  it('FR-001 registers a citizen, then signs in and stores the refresh token', async () => {
    proof = await registration(API_URL, email);
    const me = await citizen.session.register({
      ...proof,
      full_name: 'S1 Mobile Test',
      email,
      phone,
      password,
    });

    expect(me.role).toBe('Citizen');
    expect(me.email).toBe(email);
    expect(citizen.session.store.getState()).toEqual({ status: 'signedIn', reason: null });
    expect(citizen.session.getAccessToken()).toEqual(expect.any(String));
    expect(storage.value).toEqual(expect.any(String));
  });

  it('FR-001 a duplicate email returns 409 email_taken on the email field', async () => {
    const error = await apiErrorOf(
      citizen.authApi.register({
        ...proof,
        full_name: 'Dup',
        email,
        phone: '+963911111111',
        password,
      }),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe('email_taken');
    expect(toFormErrors(error, 'register').fields).toEqual({
      email: { key: 'errors:email_taken' },
    });
  });

  it('FR-004 /me returns the citizen without permission codes (D-34)', async () => {
    const me = await citizen.authApi.me();
    expect(me).toMatchObject({ email, phone, role: 'Citizen', permissions: [], is_active: true });
    expect(me.location_consent).toBe(false);
  });

  it('FR-002 PATCH /me updates the profile', async () => {
    const me = await citizen.authApi.updateProfile({ full_name: 'S1 Mobile Renamed' });
    expect(me.full_name).toBe('S1 Mobile Renamed');
  });

  it('FR-027 location consent can be granted and revoked (D-15)', async () => {
    await citizen.authApi.setLocationConsent(true);
    expect((await citizen.authApi.me()).location_consent).toBe(true);
    await citizen.authApi.setLocationConsent(false);
    const me = await citizen.authApi.me();
    expect(me.location_consent).toBe(false);
    expect(me.location_updated_at ?? null).toBeNull();
  });

  it('NFR-006 refresh rotates the refresh token and the new access token works', async () => {
    const before = storage.value;
    await citizen.session.refresh();
    expect(storage.value).not.toBe(before);
    expect((await citizen.authApi.me()).email).toBe(email);
  });

  it('FR-002 bootstrap restores the stored session in a fresh app start', async () => {
    const restarted = make('Citizen');
    const me = await restarted.session.bootstrap();
    expect(me?.email).toBe(email);
    expect(restarted.session.store.getState().status).toBe('signedIn');
  });

  it('NFR-006 a wrong current password returns 422 invalid_current_password', async () => {
    const error = await apiErrorOf(
      citizen.authApi.changePassword({
        current_password: 'wrong-pass',
        new_password: 'x'.repeat(9),
      }),
    );
    expect(error.status).toBe(422);
    expect(error.code).toBe('invalid_current_password');
    expect(toFormErrors(error, 'password').fields).toHaveProperty('current_password');
  });

  it('NFR-006 change password stores the new pair; only the new password signs in', async () => {
    const before = storage.value;
    await citizen.session.changePassword({
      current_password: password,
      new_password: 'secret-456',
    });
    password = 'secret-456';
    expect(storage.value).not.toBe(before);
    expect((await citizen.authApi.me()).email).toBe(email);

    const other = make('Citizen', memoryStorage());
    await expect(other.session.signIn({ email, password: 'secret-123' })).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    await expect(other.session.signIn({ email, password })).resolves.toMatchObject({ email });
    await other.session.signOut();
  });

  it('FR-004 the field app rejects the citizen before a session is issued', async () => {
    const fieldStorage = memoryStorage();
    const field = make('Field Unit Representative', fieldStorage);
    const requests: (string | undefined)[] = [];
    field.api.http.interceptors.request.use((config) => {
      requests.push(config.url);
      return config;
    });
    await field.session.bootstrap();

    await expect(field.session.signIn({ email, password })).rejects.toMatchObject({
      status: 403,
      code: 'account_not_allowed_for_application',
    });

    expect(field.session.store.getState()).toEqual({
      status: 'signedOut',
      reason: null,
    });
    expect(fieldStorage.value).toBeNull();
    expect(field.session.getAccessToken()).toBeNull();
    expect(requests).toEqual(['/auth/login']);
  });

  it('FR-003 logout revokes the refresh token and kills the access token at once', async () => {
    const access = citizen.session.getAccessToken() as string;
    const refresh = storage.value as string;

    await citizen.session.signOut();

    expect(citizen.session.store.getState().status).toBe('signedOut');
    expect(storage.value).toBeNull();
    const meError = await apiErrorOf(rawClient(access).request('get', '/me'));
    expect(meError.status).toBe(401);
    const refreshError = await apiErrorOf(citizen.authApi.refresh(refresh));
    expect(refreshError.status).toBe(401);
  });
});
