// FR-004 roles & permissions (design Admin p05) and FR-036 settings + report types (p06).
import { resources } from '@istigaba/i18n';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLanguageStore } from '../src/stores/language.store';
import { renderSignedIn } from './admin-fixtures';

const ar = resources.ar.web.admin;
let mock: MockAdapter;

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => {
  mock.restore();
  cleanup();
});

const PERMISSIONS = [
  { id: 1, code: 'report.view', description: null },
  { id: 11, code: 'field_unit.view', description: null },
  { id: 12, code: 'field_unit.manage', description: null },
  { id: 16, code: 'user.manage', description: null },
  { id: 20, code: 'identity.reveal', description: null },
];

describe('FR-004 roles & permissions', () => {
  beforeEach(async () => {
    mock = renderSignedIn('/roles', (http) => {
      http.onGet('/admin/permissions').reply(200, { data: PERMISSIONS });
    });
    // Session restore and both role queries must finish before the editor is interactive.
    await screen.findByRole('region', { name: ar.roles.official }, { timeout: 4000 });
  });

  it('FR-004 shows the four roles and the selected role’s permissions from the API only', () => {
    const roles = within(screen.getByRole('region', { name: ar.roles.official }));
    expect(roles.getAllByRole('button')).toHaveLength(4);
    for (const role of ['admin', 'dispatcher', 'field', 'citizen'] as const) {
      expect(
        roles.getByRole('button', {
          name: new RegExp(ar.roleNames[role]),
          pressed: role === 'admin',
        }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole('heading', {
        name: ar.roles.editorTitle.replace('{{role}}', ar.roleNames.admin),
      }),
    ).toBeInTheDocument();

    const boxes = screen.getAllByRole('checkbox');
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuemax', String(PERMISSIONS.length));
    expect(boxes).toHaveLength(PERMISSIONS.length);
    expect(screen.getByRole('checkbox', { name: /user\.manage/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /report\.view/ })).not.toBeChecked();
    expect(screen.getByText(ar.roles.sensitiveWarning)).toBeInTheDocument();
  });

  it('FR-004 save sends the full permission id set for the selected role', async () => {
    const bodies: unknown[] = [];
    mock.onPut('/admin/roles/2/permissions').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [200, { id: 2, name: 'Dispatcher', description: null, permissions: [] }];
    });

    await userEvent.click(
      await screen.findByRole('button', { name: new RegExp(ar.roleNames.dispatcher) }),
    );
    expect(screen.getByRole('checkbox', { name: /report\.view/ })).toBeChecked();
    expect(screen.getByRole('button', { name: ar.roles.save })).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox', { name: /field_unit\.manage/ }));
    await userEvent.click(screen.getByRole('button', { name: ar.roles.save }));

    await waitFor(() => expect(bodies).toEqual([{ permission_ids: [1, 11, 12] }]));
  });

  it('FR-004 discard restores the saved set', async () => {
    await userEvent.click(await screen.findByRole('checkbox', { name: /identity\.reveal/ }));
    expect(screen.getByRole('checkbox', { name: /identity\.reveal/ })).not.toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: ar.roles.discard }));
    expect(screen.getByRole('checkbox', { name: /identity\.reveal/ })).toBeChecked();
  });
});

const SETTINGS = [
  {
    key: 'alert_max_radius_m',
    value: '50000',
    description: 'DB TEXT ONE',
    updated_by: null,
    updated_at: '2026-12-01T10:00:00Z',
  },
  {
    key: 'location_freshness_minutes',
    value: '15',
    description: 'DB TEXT TWO',
    updated_by: null,
    updated_at: '2026-12-01T10:00:00Z',
  },
  {
    key: 'sos_cancel_timeout_seconds',
    value: '5',
    description: 'DB TEXT THREE',
    updated_by: { id: 'a', full_name: 'Nader Qasem' },
    updated_at: '2026-10-02T11:14:00Z',
  },
];

const TYPES = [
  { id: 1, category: 'الطوارئ المدنية', name: 'حريق', responsible_authority: 'الدفاع المدني' },
  { id: 2, category: 'البلاغات الأمنية', name: 'سرقة', responsible_authority: 'الشرطة' },
  {
    id: 13,
    category: 'طوارئ عامة',
    name: 'SOS عام',
    responsible_authority: 'غرفة العمليات / الطوارئ العامة',
  },
];

describe('FR-036 settings and report types', () => {
  beforeEach(() => {
    mock = renderSignedIn('/settings');
    mock.onGet('/admin/settings').reply(200, { data: SETTINGS });
    mock.onGet('/report-types').reply(200, { data: TYPES });
  });

  it('FR-036 setting card text comes from i18n by key, not from the database description', async () => {
    expect(
      await screen.findByRole('heading', {
        name: ar.settings.keys.sos_cancel_timeout_seconds.title,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: ar.settings.keys.alert_max_radius_m.title }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/DB TEXT/)).toBeNull();
  });

  it('FR-036 an out-of-range value is refused on the client; a valid one is sent as a string', async () => {
    const bodies: unknown[] = [];
    mock.onPut('/admin/settings/sos_cancel_timeout_seconds').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [200, { ...SETTINGS[2], value: '10' }];
    });
    const input = await screen.findByLabelText(ar.settings.keys.sos_cancel_timeout_seconds.unit);
    const card = input.closest('form') as HTMLElement;

    await userEvent.clear(input);
    await userEvent.type(input, '2');
    await userEvent.click(within(card).getByRole('button', { name: ar.settings.save }));
    expect(bodies).toEqual([]);

    await userEvent.clear(input);
    await userEvent.type(input, '10');
    await userEvent.click(within(card).getByRole('button', { name: ar.settings.save }));
    await waitFor(() => expect(bodies).toEqual([{ value: '10' }]));
  });

  it('FR-036 D-25 the SOS row is protected and not editable; other rows are', async () => {
    const table = await screen.findByRole('table');
    const sosRow = within(table).getByText('SOS عام').closest('tr') as HTMLElement;
    const fireRow = within(table).getByText('حريق').closest('tr') as HTMLElement;

    expect(within(sosRow).getByText(ar.reportTypes.protected)).toBeInTheDocument();
    expect(within(sosRow).queryByRole('button')).toBeNull();
    expect(
      within(fireRow).getByRole('button', {
        name: ar.reportTypes.edit.replace('{{name}}', 'حريق'),
      }),
    ).toBeInTheDocument();
  });

  it('FR-036 adding a type in a new category sends the typed category', async () => {
    const bodies: unknown[] = [];
    mock.onPost('/admin/report-types').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [
        201,
        { id: 20, category: 'أخرى', name: 'انزلاق تربة', responsible_authority: 'الدفاع المدني' },
      ];
    });

    await userEvent.selectOptions(await screen.findByLabelText(ar.reportTypes.category), '__new__');
    await userEvent.type(screen.getByLabelText(ar.reportTypes.newCategoryName), 'أخرى');
    await userEvent.type(screen.getByLabelText(ar.reportTypes.name), 'انزلاق تربة');
    await userEvent.type(screen.getByLabelText(ar.reportTypes.authority), 'الدفاع المدني');
    await userEvent.click(screen.getByRole('button', { name: ar.reportTypes.add }));

    await waitFor(() =>
      expect(bodies).toEqual([
        { category: 'أخرى', name: 'انزلاق تربة', responsible_authority: 'الدفاع المدني' },
      ]),
    );
  });

  it('FR-036 409 report_type_taken and protected_report_type are shown localized', async () => {
    mock
      .onPost('/admin/report-types')
      .replyOnce(409, { code: 'report_type_taken', message: 'x', request_id: 'r' })
      .onPost('/admin/report-types')
      .replyOnce(409, { code: 'protected_report_type', message: 'x', request_id: 'r' });

    await userEvent.type(await screen.findByLabelText(ar.reportTypes.name), 'حريق');
    await userEvent.type(screen.getByLabelText(ar.reportTypes.authority), 'الدفاع المدني');
    await userEvent.click(screen.getByRole('button', { name: ar.reportTypes.add }));
    expect(await screen.findByText(resources.ar.errors.report_type_taken)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: ar.reportTypes.add }));
    expect(await screen.findByText(resources.ar.errors.protected_report_type)).toBeInTheDocument();
  });
});
