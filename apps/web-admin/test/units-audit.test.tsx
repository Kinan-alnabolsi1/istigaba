// FR-021 / D-37 field units (design Admin p07) and FR-035 audit log (p08).
import { resources } from '@istigaba/i18n';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLanguageStore } from '../src/stores/language.store';
import { UNITS, renderSignedIn } from './admin-fixtures';

const ar = resources.ar.web.admin;
let mock: MockAdapter;

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => {
  mock.restore();
  cleanup();
});

describe('FR-021 D-37 field units', () => {
  beforeEach(() => {
    mock = renderSignedIn('/field-units');
  });

  it('FR-021 lists units with availability as icon and text, and maps filters to query parameters', async () => {
    const queries: unknown[] = [];
    mock.onGet('/field-units').reply((config) => {
      queries.push({ ...(config.params as Record<string, unknown>) });
      return [200, { data: UNITS }];
    });
    const table = await screen.findByRole('table');
    expect(within(table).getByText(ar.fieldUnits.availabilityLabels.busy)).toBeInTheDocument();
    const coordinates = within(table).getByText('33.5158, 36.2987');
    expect(coordinates).toHaveAttribute('dir', 'ltr');
    expect(coordinates).toHaveAccessibleDescription(ar.fieldUnits.coordinateOrder);
    expect(within(table).getAllByRole('time')[0]).toHaveAttribute(
      'datetime',
      UNITS[0]!.location_updated_at,
    );

    await userEvent.selectOptions(screen.getByLabelText(ar.fieldUnits.availability), 'busy');
    // The filter and the create form share the Arabic label; the filter comes first on the page.
    await userEvent.selectOptions(
      screen.getAllByLabelText(ar.fieldUnits.unitType)[0] as HTMLElement,
      'شرطة',
    );

    await waitFor(() =>
      expect(queries).toContainEqual({ availability: 'busy', unit_type: 'شرطة' }),
    );
  });

  it('D-37 latitude without longitude is refused on the client; a full location is sent as numbers', async () => {
    const bodies: unknown[] = [];
    mock.onPost('/admin/field-units').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [201, UNITS[0]];
    });
    const name = await screen.findByLabelText(ar.fieldUnits.name);
    const panel = name.closest('form') as HTMLElement;

    await userEvent.type(name, 'إسعاف المزة 4');
    await userEvent.type(within(panel).getByLabelText(ar.fieldUnits.latitude), '33.5008');
    await userEvent.click(within(panel).getByRole('button', { name: ar.fieldUnits.create }));
    expect(await within(panel).findByText(ar.fieldUnits.bothOrNeither)).toBeInTheDocument();
    expect(bodies).toEqual([]);

    await userEvent.type(within(panel).getByLabelText(ar.fieldUnits.longitude), '36.2455');
    await userEvent.click(
      within(panel).getByRole('radio', { name: ar.fieldUnits.availabilityLabels.offline }),
    );
    await userEvent.click(within(panel).getByRole('button', { name: ar.fieldUnits.create }));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          name: 'إسعاف المزة 4',
          unit_type: 'شرطة',
          availability: 'offline',
          location: { latitude: 33.5008, longitude: 36.2455 },
        },
      ]),
    );
  });

  it('D-37 Q13 the edit dialog keeps an unknown stored unit_type and sends only changed fields', async () => {
    const bodies: unknown[] = [];
    mock.onPatch('/admin/field-units/8').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [200, { ...UNITS[1], availability: 'busy' }];
    });

    await userEvent.click(
      await screen.findByRole('button', {
        name: ar.fieldUnits.edit.replace('{{name}}', 'حرس الحدود 1'),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: ar.fieldUnits.editTitle });
    expect(within(dialog).getByLabelText(ar.fieldUnits.type)).toHaveValue('حرس الحدود');

    await userEvent.selectOptions(
      within(dialog).getByLabelText(ar.fieldUnits.availabilityField),
      'busy',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: ar.fieldUnits.save }));

    await waitFor(() => expect(bodies).toEqual([{ availability: 'busy' }]));
  });
});

const ENTRIES = [
  {
    id: 48213,
    actor: { id: '11111111-1111-4111-8111-111111111111', full_name: 'Nader Qasem' },
    action: 'user.update',
    entity_type: 'user',
    entity_id: 'd0e4417a-91aa-4e0b-b6c2-5f0d3a9e1c44',
    old_value: { role: 'Dispatcher' },
    new_value: { role: 'Citizen', fields: ['email'] },
    reason: null,
    ip_address: '10.20.4.17',
    created_at: '2026-11-16T20:41:07Z',
  },
  {
    id: 48212,
    actor: null,
    action: 'auth.lockout',
    entity_type: 'login_identifier',
    entity_id: null,
    old_value: null,
    new_value: null,
    reason: null,
    ip_address: null,
    created_at: '2026-11-16T19:00:00Z',
  },
];

describe('FR-035 audit log', () => {
  function openAudit() {
    const requests: { method: string; params: unknown }[] = [];
    mock = renderSignedIn('/audit-logs');
    mock.onGet('/admin/users').reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
    mock.onGet('/admin/audit-logs').reply((config) => {
      requests.push({
        method: config.method ?? '',
        params: { ...(config.params as Record<string, unknown>) },
      });
      return [200, { data: ENTRIES, meta: { page: 1, per_page: 4, total: 2 } }];
    });
    return requests;
  }

  it('FR-035 requests four audit entries per page and handles a shorter last page', async () => {
    mock = renderSignedIn('/audit-logs');
    mock.onGet('/admin/users').reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
    mock.onGet('/admin/audit-logs').reply(({ params }) => {
      const { page, per_page } = params as { page: number; per_page: number };
      const rows = Array.from({ length: 6 }, (_, i) => ({ ...ENTRIES[0], id: 100 + i }));
      return [
        200,
        {
          data: rows.slice((page - 1) * per_page, page * per_page),
          meta: { page, per_page, total: rows.length },
        },
      ];
    });
    const rowCount = () => document.querySelectorAll('tbody tr').length;
    await screen.findByRole('table');
    expect(rowCount()).toBe(4);
    await userEvent.click(screen.getByRole('button', { name: ar.next }));
    await waitFor(() => expect(rowCount()).toBe(2));
    expect(screen.getByRole('button', { name: ar.next })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: ar.previous }));
    await waitFor(() => expect(rowCount()).toBe(4));
  });

  it('FR-035 filters map to listAuditLogs query parameters', async () => {
    const requests = openAudit();
    await screen.findByRole('table');

    await userEvent.selectOptions(screen.getByLabelText(ar.audit.action), 'user.disable');
    await userEvent.selectOptions(screen.getByLabelText(ar.audit.entityType), 'user');
    await userEvent.type(screen.getByLabelText(ar.audit.entityId), 'u-2');

    await waitFor(() =>
      expect(requests.at(-1)?.params).toEqual({
        page: 1,
        per_page: 4,
        action: 'user.disable',
        entity_type: 'user',
        entity_id: 'u-2',
      }),
    );
  });

  it('FR-035 clicking an actor filters by that actor', async () => {
    const requests = openAudit();

    await userEvent.click(await screen.findByRole('button', { name: 'Nader Qasem' }));

    await waitFor(() =>
      expect(requests.at(-1)?.params).toMatchObject({
        actor_id: '11111111-1111-4111-8111-111111111111',
      }),
    );
  });

  it('FR-035 selecting an entry shows its details with old and new values', async () => {
    openAudit();
    await screen.findByRole('table');
    expect(screen.getByText(ar.audit.pick)).toBeInTheDocument();

    const row = screen.getByText('user · #D0E4417A').closest('tr') as HTMLElement;
    await userEvent.click(within(row).getAllByRole('button')[0] as HTMLElement);

    expect(await screen.findByText('#48213')).toBeInTheDocument();
    expect(screen.getByText('10.20.4.17')).toBeInTheDocument();
    expect(screen.getByText(/"role": "Citizen"/)).toBeInTheDocument();
    expect(screen.getByText(ar.audit.system)).toBeInTheDocument();
  });

  it('FR-035 H4 the page is read-only: it issues GET requests only', async () => {
    const methods: string[] = [];
    mock = renderSignedIn('/audit-logs');
    mock.onAny().reply((config) => {
      methods.push(`${config.method ?? ''} ${config.url ?? ''}`);
      if (config.url === '/admin/audit-logs') {
        return [200, { data: ENTRIES, meta: { page: 1, per_page: 4, total: 2 } }];
      }
      return [200, { data: [], meta: { page: 1, per_page: 100, total: 0 } }];
    });
    const table = await screen.findByRole('table');
    await userEvent.click(within(table).getAllByRole('button')[0] as HTMLElement);
    await userEvent.selectOptions(screen.getByLabelText(ar.audit.action), 'user.create');

    await waitFor(() =>
      expect(methods.some((m) => m.startsWith('get /admin/audit-logs'))).toBe(true),
    );
    expect(methods.filter((m) => !m.startsWith('get '))).toEqual([]);
  });
});
