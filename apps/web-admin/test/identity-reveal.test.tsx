// FR-037 identity reveal screens (design Admin p09-p11, docs/plans/S4.md §3): the reason and the statement
// are required before anything is sent, the body is `{ reason }` only, the identity is shown once and is gone
// from the page and from browser storage after "Hide and close" (H1).
import { resources } from '@istigaba/i18n';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { useLanguageStore } from '../src/stores/language.store';
import { ROLES, UNITS } from './admin-fixtures';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

const ar = resources.ar.web.admin;
const rv = ar.identityReveal;
const REPORT = 'd0e4417a-91aa-4e0b-b6c2-5f0d3a9e1c44';
const REASON = 'الاشتباه ببلاغ كاذب متكرر بطلب مكتوب من رئيس المناوبة.';
const IDENTITY = {
  report_id: REPORT,
  reporter: {
    id: '4b7e2c19-0a6d-4f31-8e55-c2d91f7a3b60',
    full_name: 'وسيم برهوم',
    email: 'wasim.barhoum@example.com',
    phone: '+963933000114',
  },
  revealed_at: '2026-11-16T21:41:07Z',
  audit_log_id: 48213,
};
const HISTORY = {
  data: [
    {
      id: 48100,
      actor: { id: '7d1c2b8e-3f4a-4c55-9a11-0e5c6a1b2c3d', full_name: 'Dana Haddad' },
      action: 'identity.reveal',
      entity_type: 'report',
      entity_id: '19c4e0a7-1111-4111-8111-111111111111',
      old_value: null,
      new_value: null,
      reason: 'تهديد مباشر ورد في نص البلاغ.',
      ip_address: '10.20.4.17',
      created_at: '2026-11-02T08:26:00Z',
    },
  ],
  meta: { page: 1, per_page: 5, total: 1 },
};

let mock: MockAdapter;

function renderAs(permissions: string[], path = '/identity-reveal'): MockAdapter {
  const m = resetApp(path);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
  m.onPost('/auth/refresh').reply(200, pair(1));
  m.onGet('/me').reply(200, me(undefined, { permissions }));
  m.onGet('/admin/roles').reply(200, { data: ROLES });
  m.onGet('/field-units').reply(200, { data: UNITS });
  render(<App />);
  return m;
}

async function openConfirmation() {
  await userEvent.type(await screen.findByLabelText(rv.request.reportId), REPORT);
  await userEvent.click(screen.getByRole('button', { name: rv.request.continue }));
  return screen.findByRole('dialog');
}

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => {
  mock.restore();
  cleanup();
});

describe('FR-037 identity reveal', () => {
  it('FR-037 the restricted nav item is shown only with identity.reveal', async () => {
    mock = renderAs(['user.manage'], '/users');
    mock.onGet('/admin/users').reply(200, { data: [], meta: { page: 1, per_page: 10, total: 0 } });
    expect(await screen.findByRole('link', { name: ar.nav.users })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: ar.nav.identityReveal })).not.toBeInTheDocument();
    cleanup();
    mock.restore();

    mock = renderAs(['identity.reveal', 'audit.view'], '/users');
    mock.onGet('/admin/users').reply(200, { data: [], meta: { page: 1, per_page: 10, total: 0 } });
    expect(await screen.findByRole('link', { name: ar.nav.identityReveal })).toHaveAttribute(
      'href',
      '/identity-reveal',
    );
    expect(screen.getByText(ar.nav.restrictedArea)).toBeInTheDocument();
  });

  it('FR-037 a malformed report id is refused on the client and nothing is sent', async () => {
    mock = renderAs(['identity.reveal']);
    const posts: unknown[] = [];
    mock.onPost(/reporter-identity\/reveal$/).reply((c) => (posts.push(c.data), [200, IDENTITY]));

    await userEvent.type(await screen.findByLabelText(rv.request.reportId), 'abc');
    await userEvent.click(screen.getByRole('button', { name: rv.request.continue }));

    expect(await screen.findByText(rv.request.reportIdInvalid)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(posts).toEqual([]);
  });

  it('FR-037 the reveal needs a non-blank reason and the ticked statement; the IP is recorded by the server', async () => {
    mock = renderAs(['identity.reveal']);
    const posts: unknown[] = [];
    mock.onPost(/reporter-identity\/reveal$/).reply((c) => (posts.push(c.data), [200, IDENTITY]));
    const dialog = await openConfirmation();

    expect(within(dialog).getByText(rv.confirm.ipValue)).toBeInTheDocument();
    expect(within(dialog).getByText(REPORT)).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(rv.confirm.reason), '   ');
    await userEvent.click(within(dialog).getByRole('button', { name: rv.confirm.submit }));
    expect(await within(dialog).findByText(rv.confirm.reasonRequired)).toBeInTheDocument();
    expect(within(dialog).getByText(rv.confirm.acknowledgeRequired)).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(rv.confirm.reason), REASON);
    await userEvent.click(within(dialog).getByRole('button', { name: rv.confirm.submit }));
    expect(within(dialog).getByText(rv.confirm.acknowledgeRequired)).toBeInTheDocument();
    expect(posts).toEqual([]);
  });

  it('FR-037 a reason over 1000 characters is refused on the client', async () => {
    mock = renderAs(['identity.reveal']);
    const posts: unknown[] = [];
    mock.onPost(/reporter-identity\/reveal$/).reply((c) => (posts.push(c.data), [200, IDENTITY]));
    const dialog = await openConfirmation();

    const reason = within(dialog).getByLabelText(rv.confirm.reason);
    await userEvent.click(reason);
    await userEvent.paste('ع'.repeat(1001));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: rv.confirm.acknowledge }));
    await userEvent.click(within(dialog).getByRole('button', { name: rv.confirm.submit }));

    expect(
      await within(dialog).findByText(rv.confirm.reasonTooLong.replace('{{max}}', '1000')),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('1001 / 1000')).toBeInTheDocument();
    expect(posts).toEqual([]);
  });

  it('FR-037 H1 reveals once with body { reason }, shows the identity and drops it on Hide and close', async () => {
    mock = renderAs(['identity.reveal', 'audit.view']);
    const posts: { url: string | undefined; body: unknown }[] = [];
    const historyQueries: unknown[] = [];
    mock.onGet('/admin/audit-logs').reply((c) => {
      historyQueries.push(c.params);
      return [200, HISTORY];
    });
    mock.onPost(/reporter-identity\/reveal$/).reply((c) => {
      posts.push({ url: c.url, body: JSON.parse(String(c.data)) });
      return [200, IDENTITY];
    });

    expect(await screen.findByText('تهديد مباشر ورد في نص البلاغ.')).toBeInTheDocument();
    const dialog = await openConfirmation();
    await userEvent.type(within(dialog).getByLabelText(rv.confirm.reason), `  ${REASON}  `);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: rv.confirm.acknowledge }));
    await userEvent.click(within(dialog).getByRole('button', { name: rv.confirm.submit }));

    expect(await screen.findByText(IDENTITY.reporter.full_name)).toBeInTheDocument();
    expect(posts).toEqual([
      { url: `/admin/reports/${REPORT}/reporter-identity/reveal`, body: { reason: REASON } },
    ]);
    expect(screen.getByText(IDENTITY.reporter.email)).toBeInTheDocument();
    expect(screen.getByText(IDENTITY.reporter.phone)).toBeInTheDocument();
    expect(screen.getByText('#48213')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: rv.result.viewAudit })).toHaveAttribute(
      'href',
      `/audit-logs?action=identity.reveal&entity_id=${REPORT}`,
    );
    expect(historyQueries[0]).toMatchObject({ action: 'identity.reveal', per_page: 5 });

    await userEvent.click(screen.getByRole('button', { name: rv.result.hide }));

    expect(await screen.findByLabelText(rv.request.reportId)).toHaveValue('');
    const page = document.body.textContent ?? '';
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    for (const value of Object.values(IDENTITY.reporter)) {
      expect(page).not.toContain(value);
      expect(stored).not.toContain(value);
    }
  });

  it('FR-037 a 409 report_not_anonymous is shown localized and nothing is revealed', async () => {
    mock = renderAs(['identity.reveal']);
    mock.onPost(/reporter-identity\/reveal$/).reply(409, {
      code: 'report_not_anonymous',
      message: 'x',
      request_id: 'r-1',
    });
    const dialog = await openConfirmation();
    await userEvent.type(within(dialog).getByLabelText(rv.confirm.reason), REASON);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: rv.confirm.acknowledge }));
    await userEvent.click(within(dialog).getByRole('button', { name: rv.confirm.submit }));

    expect(
      await within(dialog).findByText(resources.ar.errors.report_not_anonymous),
    ).toBeInTheDocument();
    expect(screen.queryByText(rv.result.title)).not.toBeInTheDocument();
  });

  it('FR-035 FR-037 the audit log opens with the action and entity id from the link', async () => {
    mock = renderAs(
      ['audit.view', 'identity.reveal'],
      `/audit-logs?action=identity.reveal&entity_id=${REPORT}`,
    );
    const queries: unknown[] = [];
    mock.onGet('/admin/users').reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
    mock.onGet('/admin/audit-logs').reply((c) => {
      queries.push(c.params);
      return [200, HISTORY];
    });

    await waitFor(() =>
      expect(queries).toContainEqual(
        expect.objectContaining({ action: 'identity.reveal', entity_id: REPORT }),
      ),
    );
    expect(screen.getByLabelText(ar.audit.entityId)).toHaveValue(REPORT);
  });
  it('NFR-022 FR-037 the disclosure page renders in English with the server-recorded IP note', async () => {
    useLanguageStore.getState().setLanguage('en');
    mock = renderAs(['identity.reveal']);
    const en = resources.en.web.admin.identityReveal;
    expect(await screen.findByText(en.request.title)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(en.request.reportId), REPORT);
    await userEvent.click(screen.getByRole('button', { name: en.request.continue }));
    expect(await screen.findByText(en.confirm.ipValue)).toBeInTheDocument();
  });
});
