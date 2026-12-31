// Shared fixtures for the S2 admin screen tests: a signed-in System Administrator (session restored
// from a stored refresh token, as on reload) and contract-shaped API data.
import { render } from '@testing-library/react';
import type MockAdapter from 'axios-mock-adapter';
import { App } from '../src/app/App';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

export const SELF_ID = '7d1c2b8e-3f4a-4c55-9a11-0e5c6a1b2c3d';

export const ROLES = [
  { id: 1, name: 'Citizen', description: null, permissions: [] },
  {
    id: 2,
    name: 'Dispatcher',
    description: null,
    permissions: [
      { id: 1, code: 'report.view', description: null },
      { id: 11, code: 'field_unit.view', description: null },
    ],
  },
  { id: 3, name: 'Field Unit Representative', description: null, permissions: [] },
  {
    id: 4,
    name: 'System Administrator',
    description: null,
    permissions: [
      { id: 11, code: 'field_unit.view', description: null },
      { id: 16, code: 'user.manage', description: null },
      { id: 20, code: 'identity.reveal', description: null },
    ],
  },
];

export const UNITS = [
  {
    id: 7,
    name: 'شرطة ساروجة 2',
    unit_type: 'شرطة',
    availability: 'busy',
    location: { latitude: 33.5158, longitude: 36.2987 },
    location_updated_at: '2026-12-01T20:58:00Z',
  },
  {
    id: 8,
    name: 'حرس الحدود 1',
    unit_type: 'حرس الحدود',
    availability: 'offline',
    location: null,
    location_updated_at: null,
  },
];

export function adminUser(overrides: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    role: { id: 2, name: 'Dispatcher' },
    field_unit: null,
    full_name: 'Layla Haddad',
    email: 'layla@example.com',
    phone: '+963911000014',
    is_active: true,
    location_consent: false,
    created_at: '2025-09-03T10:00:00Z',
    updated_at: null,
    ...overrides,
  };
}

export const SELF = adminUser({
  id: SELF_ID,
  role: { id: 4, name: 'System Administrator' },
  full_name: 'Dana Haddad',
  email: 'dana@example.com',
});

export function usersPage(data: unknown[], total = data.length, page = 1) {
  return { data, meta: { page, per_page: 10, total } };
}

/** Restores a signed-in administrator at `path` and renders the app; returns the HTTP mock. */
export function renderSignedIn(path: string, configure?: (mock: MockAdapter) => void): MockAdapter {
  const mock = resetApp(path);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
  mock.onPost('/auth/refresh').reply(200, pair(1));
  mock.onGet('/me').reply(200, me());
  mock.onGet('/admin/roles').reply(200, { data: ROLES });
  mock.onGet('/field-units').reply(200, { data: UNITS });
  configure?.(mock);
  render(<App />);
  return mock;
}
