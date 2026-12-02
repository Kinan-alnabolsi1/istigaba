// Test doubles for the session controller: in-memory secure storage and a scripted auth API.
import { ApiError } from '@istigaba/api-client';
import type { AuthApi, CurrentUser, SecureStorage, TokenPair } from '../src';

export function memoryStorage(initial?: string): SecureStorage & { value: string | null } {
  const s = {
    value: initial ?? null,
    get: async () => s.value,
    set: async (_key: 'refresh_token', v: string) => {
      s.value = v;
    },
    remove: async () => {
      s.value = null;
    },
  };
  return s;
}

let counter = 0;
export function pair(): TokenPair {
  counter += 1;
  return {
    access_token: `access-${counter}`,
    refresh_token: `refresh-${counter}`,
    token_type: 'Bearer',
    expires_in: 900,
  };
}

export function user(role: CurrentUser['role'] = 'Citizen'): CurrentUser {
  return {
    id: '7d1c2b8e-3f4a-4c55-9a11-0e5c6a1b2c3d',
    full_name: 'Sara Ahmad',
    email: 'sara@example.com',
    phone: '+963900000000',
    role,
    field_unit: null,
    permissions: [],
    is_active: true,
    location_consent: false,
  };
}

export const networkError = (): ApiError =>
  new ApiError({ status: 0, code: 'network_error', message: 'Network error', request_id: null });

export const httpError = (status: number, code: string): ApiError =>
  new ApiError({ status, code, message: code, request_id: 'req-1' });

type Calls = { [K in keyof AuthApi]: unknown[][] };

/** Auth API whose methods resolve with sensible defaults; override any method per test. */
export function fakeAuthApi(overrides: Partial<AuthApi> = {}): AuthApi & { calls: Calls } {
  const calls: Calls = {
    login: [],
    register: [],
    refresh: [],
    logout: [],
    me: [],
    updateProfile: [],
    changePassword: [],
    setLocationConsent: [],
  };
  const base: AuthApi = {
    login: async () => pair(),
    register: async () => user(),
    refresh: async () => pair(),
    logout: async () => undefined,
    me: async () => user(),
    updateProfile: async () => user(),
    changePassword: async () => pair(),
    setLocationConsent: async () => undefined,
  };
  const impl = { ...base, ...overrides };
  const wrapped = {} as AuthApi;
  for (const key of Object.keys(impl) as (keyof AuthApi)[]) {
    (wrapped as unknown as Record<string, (...args: unknown[]) => unknown>)[key] = (
      ...args: unknown[]
    ) => {
      calls[key].push(args);
      return (impl[key] as (...a: unknown[]) => unknown)(...args);
    };
  }
  return Object.assign(wrapped, { calls });
}
