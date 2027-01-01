// FR-034 user management screens (design Admin p02-p04). The API is mocked; requests are checked for the
// exact query/body the contract expects.
import { resources } from '@istigaba/i18n';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLanguageStore } from '../src/stores/language.store';
import { SELF, adminUser, renderSignedIn, usersPage } from './admin-fixtures';

const ar = resources.ar.web.admin;
const en = resources.en.web.admin;
let mock: MockAdapter;

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => {
  mock.restore();
  cleanup();
});

const LAYLA = adminUser();
const REEM = adminUser({
  id: '22222222-2222-4222-8222-222222222222',
  full_name: 'Reem Al-Hasan',
  email: 'reem@example.com',
  role: { id: 3, name: 'Field Unit Representative' },
  field_unit: { id: 7, name: 'شرطة ساروجة 2', unit_type: 'شرطة' },
});
const FADI = adminUser({
  id: '33333333-3333-4333-8333-333333333333',
  full_name: 'Fadi Nasr',
  email: 'fadi@example.com',
  is_active: false,
});

function openUsers(data = [SELF, LAYLA, REEM, FADI]) {
  const queries: Record<string, unknown>[] = [];
  mock = renderSignedIn('/users');
  mock.onGet('/admin/users').reply((config) => {
    queries.push({ ...(config.params as Record<string, unknown>) });
    return [200, usersPage(data, 12)];
  });
  return queries;
}

async function rowOf(name: string) {
  const table = await screen.findByRole('table');
  return (await within(table).findByText(name)).closest('tr') as HTMLElement;
}

describe('FR-034 users list', () => {
  it('FR-034 reviews the displayed revision of a citizen only after explicit approval', async () => {
    const t = resources.ar.common.identity;
    const citizen = adminUser({ role: { id: 1, name: 'Citizen' } });
    openUsers([citizen]);
    const url = '/admin/users/' + citizen.id + '/identity';
    mock.onGet(url).reply(200, {
      status: 'pending',
      revision: 4,
      id_front: 'YQ==',
      id_back: 'Yg==',
      portrait: null,
    });
    mock.onPost(url).reply(204);
    const row = await rowOf(citizen.full_name);
    expect(mock.history.get.some((x) => x.url === url)).toBe(false);
    await userEvent.click(within(row).getByRole('button', { name: t.review }));
    expect(await screen.findByAltText(t.front)).toBeInTheDocument();
    expect(screen.getByAltText(t.back)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.approve }));
    await waitFor(() => expect(mock.history.post.some((x) => x.url === url)).toBe(true));
    expect(JSON.parse(mock.history.post.find((x) => x.url === url)!.data)).toEqual({
      decision: 'approved',
      revision: 4,
    });
  });
  it('FR-034 lists users with role pills, status with icon and text, and a summary', async () => {
    openUsers();

    const layla = await rowOf('Layla Haddad');
    expect(screen.getByRole('table', { name: ar.users.title })).toBeVisible();
    expect(within(layla).getByText(ar.roleNames.dispatcher)).toBeInTheDocument();
    expect(within(layla).getByText(ar.users.active)).toBeInTheDocument();
    expect(within(await rowOf('Reem Al-Hasan')).getByText('شرطة ساروجة 2')).toBeInTheDocument();
    expect(within(await rowOf('Fadi Nasr')).getByText(ar.users.deactivated)).toBeInTheDocument();
    expect(screen.getByText('عرض 1–10 من 12 مستخدماً')).toBeInTheDocument();
  });

  it('FR-034 filters map to listUsers query parameters', async () => {
    const queries = openUsers();
    await rowOf('Layla Haddad');

    await userEvent.selectOptions(screen.getByLabelText(ar.users.role), String(2));
    await userEvent.selectOptions(screen.getByLabelText(ar.users.status), 'false');
    await userEvent.type(screen.getByLabelText(ar.users.search), 'sara');

    await waitFor(() =>
      expect(queries.at(-1)).toEqual({
        page: 1,
        per_page: 10,
        role_id: 2,
        is_active: false,
        search: 'sara',
      }),
    );

    await userEvent.click(screen.getByRole('button', { name: ar.users.clear }));
    await waitFor(() => expect(queries.at(-1)).toEqual({ page: 1, per_page: 10 }));
  });

  it('FR-034 the next page requests page 2', async () => {
    const queries = openUsers();
    await rowOf('Layla Haddad');

    await userEvent.click(screen.getByRole('button', { name: ar.next }));

    await waitFor(() => expect(queries.at(-1)).toMatchObject({ page: 2 }));
  });

  it('FR-034 the own row has no deactivate action; others do, and inactive users can be reactivated', async () => {
    openUsers();

    const self = await rowOf('Dana Haddad');
    expect(within(self).getByText(ar.users.you)).toBeInTheDocument();
    expect(within(self).queryByRole('button', { name: ar.users.deactivate })).toBeNull();
    expect(
      within(await rowOf('Layla Haddad')).getByRole('button', { name: ar.users.deactivate }),
    ).toBeInTheDocument();
    expect(
      within(await rowOf('Fadi Nasr')).getByRole('button', { name: ar.users.reactivate }),
    ).toBeInTheDocument();
  });

  it('NFR-022 the page renders in English', async () => {
    useLanguageStore.getState().setLanguage('en');
    openUsers();

    expect(await screen.findByRole('heading', { name: en.users.title })).toBeInTheDocument();
    expect(await screen.findByText('Showing 1–10 of 12 users')).toBeInTheDocument();
  });
});

describe('FR-034 create user', () => {
  async function openCreate() {
    openUsers();
    await rowOf('Layla Haddad');
    await userEvent.click(screen.getByRole('link', { name: ar.users.newUser }));
    return screen.findByRole('dialog', { name: ar.users.create.title });
  }

  async function fillBasics(dialog: HTMLElement, password = 'initial-pass') {
    await userEvent.type(within(dialog).getByLabelText(ar.users.create.fullName), 'Yazan Maarouf');
    await userEvent.type(within(dialog).getByLabelText(ar.users.create.email), 'yazan@example.com');
    await userEvent.type(within(dialog).getByLabelText(ar.users.create.password), password);
  }

  it('FR-034 lists create-user roles in reference 03 order with Dispatcher selected', async () => {
    const dialog = await openCreate();
    const roles = within(dialog).getAllByRole<HTMLInputElement>('radio');

    expect(roles.map((role) => role.value)).toEqual([
      'Dispatcher',
      'Field Unit Representative',
      'System Administrator',
      'Citizen',
    ]);
    expect(within(dialog).getByRole('radio', { name: ar.roleNames.dispatcher })).toBeChecked();
  });

  it('FR-034 a Dispatcher is created without field_unit_id and with phone null', async () => {
    const dialog = await openCreate();
    const bodies: unknown[] = [];
    mock.onPost('/admin/users').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [201, adminUser()];
    });

    await userEvent.click(within(dialog).getByRole('radio', { name: ar.roleNames.dispatcher }));
    expect(within(dialog).queryByLabelText(ar.users.create.fieldUnit)).toBeNull();
    await fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.create.submit }));

    await waitFor(() =>
      expect(bodies).toEqual([
        {
          role_id: 2,
          full_name: 'Yazan Maarouf',
          email: 'yazan@example.com',
          phone: null,
          password: 'initial-pass',
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('FR-034 a Field Unit Representative needs a unit before anything is sent', async () => {
    const dialog = await openCreate();
    const bodies: unknown[] = [];
    mock.onPost('/admin/users').reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [201, adminUser()];
    });

    await userEvent.click(within(dialog).getByRole('radio', { name: ar.roleNames.field }));
    await fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.create.submit }));

    expect(await within(dialog).findByText(resources.ar.validation.required)).toBeInTheDocument();
    expect(bodies).toEqual([]);

    await userEvent.selectOptions(within(dialog).getByLabelText(ar.users.create.fieldUnit), '7');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.create.submit }));
    await waitFor(() => expect(bodies).toMatchObject([{ role_id: 3, field_unit_id: 7 }]));
  });

  it('D-06 a simple 8-character password passes; 7 characters shows validation:passwordMin', async () => {
    const dialog = await openCreate();
    mock.onPost('/admin/users').reply(201, adminUser());

    await fillBasics(dialog, 'abcdefg');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.create.submit }));
    expect(
      await within(dialog).findByText(resources.ar.validation.passwordMin),
    ).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(ar.users.create.password), 'h');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.create.submit }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('FR-034 a 409 email_taken is shown on the email field', async () => {
    const dialog = await openCreate();
    mock.onPost('/admin/users').reply(409, { code: 'email_taken', message: 'x', request_id: 'r' });

    await fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.create.submit }));

    expect(await within(dialog).findByText(resources.ar.errors.email_taken)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(ar.users.create.email)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});

describe('FR-034 edit, deactivate, reactivate', () => {
  it('FR-034 edit sends only the changed fields', async () => {
    openUsers();
    const bodies: unknown[] = [];
    mock.onPatch(`/admin/users/${LAYLA.id}`).reply((config) => {
      bodies.push(JSON.parse(String(config.data)));
      return [200, LAYLA];
    });

    await userEvent.click(
      within(await rowOf('Layla Haddad')).getByRole('button', {
        name: ar.users.editUser.replace('{{name}}', 'Layla Haddad'),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: ar.users.edit.title });
    const name = within(dialog).getByLabelText(ar.users.create.fullName);
    await userEvent.clear(name);
    await userEvent.type(name, 'Layla H.');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.users.edit.submit }));

    await waitFor(() => expect(bodies).toEqual([{ full_name: 'Layla H.' }]));
  });

  it('FR-034 the own account cannot change role or unit in the edit dialog', async () => {
    openUsers();

    await userEvent.click(
      within(await rowOf('Dana Haddad')).getByRole('button', {
        name: ar.users.editUser.replace('{{name}}', 'Dana Haddad'),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: ar.users.edit.title });

    for (const radio of within(dialog).getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(within(dialog).getByText(ar.users.edit.ownLocked)).toBeInTheDocument();
  });

  it('FR-034 deactivation is sent only after confirmation', async () => {
    openUsers();
    let calls = 0;
    mock.onPost(`/admin/users/${REEM.id}/deactivate`).reply(() => {
      calls += 1;
      return [200, { ...REEM, is_active: false }];
    });

    await userEvent.click(
      within(await rowOf('Reem Al-Hasan')).getByRole('button', { name: ar.users.deactivate }),
    );
    const dialog = await screen.findByRole('dialog', { name: ar.users.deactivateDialog.title });
    expect(
      within(dialog).getByText(
        ar.users.deactivateDialog.unitLine.replace('{{unit}}', 'شرطة ساروجة 2'),
      ),
    ).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole('button', { name: ar.users.deactivateDialog.back }),
    );
    expect(calls).toBe(0);

    await userEvent.click(
      within(await rowOf('Reem Al-Hasan')).getByRole('button', { name: ar.users.deactivate }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: ar.users.deactivateDialog.confirm,
      }),
    );
    await waitFor(() => expect(calls).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('FR-034 a 409 on deactivation stays in the dialog, localized', async () => {
    openUsers();
    mock
      .onPost(`/admin/users/${LAYLA.id}/deactivate`)
      .reply(409, { code: 'invalid_state_transition', message: 'x', request_id: 'r' });

    await userEvent.click(
      within(await rowOf('Layla Haddad')).getByRole('button', { name: ar.users.deactivate }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: ar.users.deactivateDialog.confirm }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      resources.ar.errors.invalid_state_transition,
    );
  });

  it('FR-034 reactivate calls the endpoint directly', async () => {
    openUsers();
    let calls = 0;
    mock.onPost(`/admin/users/${FADI.id}/reactivate`).reply(() => {
      calls += 1;
      return [200, { ...FADI, is_active: true }];
    });

    await userEvent.click(
      within(await rowOf('Fadi Nasr')).getByRole('button', { name: ar.users.reactivate }),
    );

    await waitFor(() => expect(calls).toBe(1));
  });
});
