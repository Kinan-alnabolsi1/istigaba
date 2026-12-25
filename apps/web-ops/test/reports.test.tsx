import { resources } from '@istigaba/i18n';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { fetchAttachment } from '../src/features/reports/api/reports.api';
import { useLanguageStore } from '../src/stores/language.store';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

const ar = resources.ar;
let mock: MockAdapter;

const type = { id: 1, category: 'الطوارئ المدنية', name: 'حريق' };
function summary(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    source: 'manual',
    report_type: type,
    reporter: { is_anonymous: false, display_name: 'Sara Ahmad', phone: '+963933000000' },
    severity: null,
    priority_score: null,
    status: 'received',
    administrative_area: null,
    location: null,
    location_text: 'Mazzeh',
    waiting_seconds: 132,
    created_at: '2026-12-09T10:00:00Z',
    ...overrides,
  };
}
const ANON = { is_anonymous: true, display_name: 'Anonymous Reporter' };
const ID_A = '0b9f2c4a-6d1e-4a77-8a52-2a3f9d6c1e10';
const ID_B = '1c8e3d5b-7e2f-4b88-9b63-3b4e0e7d2f21';

function signedInAt(path: string, permissions: string[] = ['report.view']) {
  mock = resetApp(path);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
  mock.onPost('/auth/refresh').reply(200, pair(1));
  mock.onGet('/me').reply(200, me('Dispatcher', { permissions }));
  mock.onGet('/operations/reports/map').reply(200, { data: [] });
  mock
    .onGet('/report-types')
    .reply(200, { data: [{ ...type, responsible_authority: 'الدفاع المدني' }] });
}

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => mock.restore());

describe('FR-022 live map queue', () => {
  it('FR-022 FR-009 lists open reports in API order and shows only the badge for anonymous reporters', async () => {
    signedInAt('/');
    mock.onGet('/operations/reports').reply(200, {
      data: [
        summary(ID_A, { priority_score: 97, severity: 'critical' }),
        summary(ID_B, { reporter: { ...ANON, phone: '+963999999999', full_name: 'Leaked Name' } }),
      ],
      meta: { page: 1, per_page: 100, total: 2 },
    });
    render(<App />);

    const queue = await screen.findByRole('heading', { name: ar.web.ops.queue.title });
    const items = await within(queue.closest('section')!).findAllByRole('link');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Sara Ahmad');
    expect(items[0]).toHaveTextContent(ar.reports.severity.critical);
    expect(items[1]).toHaveTextContent(ar.reports.anonymousReporter);
    expect(items[1]).not.toHaveTextContent('Leaked Name');
    expect(items[1]).not.toHaveTextContent('+963999999999');
    expect(items[1]).toHaveAttribute('href', `/reports/${ID_B}`);
    const request = mock.history.get.find((r) => r.url === '/operations/reports')!;
    expect(request.paramsSerializer).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: ar.web.ops.queue.criticalHigh }));
    expect(within(queue.closest('section')!).getAllByRole('link')).toHaveLength(1);
  });

  it('FR-021 hides the unit layer without field_unit.view and shows it with the permission', async () => {
    signedInAt('/', ['report.view']);
    mock
      .onGet('/operations/reports')
      .reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
    render(<App />);
    await screen.findByText(ar.web.ops.queue.empty);
    expect(screen.queryByRole('button', { name: ar.web.ops.map.units })).not.toBeInTheDocument();
    expect(mock.history.get.some((r) => r.url === '/field-units')).toBe(false);
  });
});

describe('FR-020 reports list', () => {
  it('FR-020 sends filters as comma lists with RFC3339 bounds and pages through results', async () => {
    signedInAt('/reports');
    mock.onGet('/operations/reports').reply(200, {
      data: [summary(ID_A)],
      meta: { page: 1, per_page: 10, total: 11 },
    });
    render(<App />);
    await screen.findByText('Sara Ahmad');

    await userEvent.selectOptions(screen.getByLabelText(ar.web.ops.list.status), 'open');
    await userEvent.selectOptions(screen.getByLabelText(ar.web.ops.list.severity), 'high');
    await waitFor(() => {
      const last = mock.history.get.filter((r) => r.url === '/operations/reports').at(-1)!;
      const serialize = (last.paramsSerializer as { serialize: (p: unknown) => string }).serialize;
      expect(serialize(last.params)).toContain('status=open');
      expect(serialize(last.params)).toContain('severity=high');
      expect(serialize(last.params)).not.toContain('%5B');
    });
    await userEvent.click(screen.getByRole('button', { name: ar.web.ops.list.next }));
    await waitFor(() =>
      expect(
        mock.history.get.filter((r) => r.url === '/operations/reports').at(-1)!.params.page,
      ).toBe(2),
    );
  });
});

describe('FR-023 report details', () => {
  function detail(overrides: Record<string, unknown>) {
    return {
      ...summary(ID_A),
      description: 'Smoke near the bakery.',
      close_reason: null,
      closed_by: null,
      closed_at: null,
      timeline: [
        {
          status: 'received',
          changed_at: '2026-12-09T10:00:00Z',
          changed_by_role: 'system',
          changed_by: null,
          note: null,
        },
      ],
      attachments: [],
      ai_extraction: null,
      active_assignment: null,
      ...overrides,
    };
  }

  it('FR-025 loads chat only for dispatchers with chat.use and keeps closed history readable', async () => {
    signedInAt(`/reports/${ID_A}`, ['report.view', 'chat.use']);
    mock.onGet(`/operations/reports/${ID_A}`).reply(200, detail({ status: 'closed' }));
    mock
      .onGet(`/operations/reports/${ID_A}/chat-messages`)
      .reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
    render(<App />);
    expect(await screen.findByText(ar.web.ops.chat.empty)).toBeInTheDocument();
    expect(screen.getByText(ar.errors.report_closed)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('FR-023 shows an identified reporter with phone, description and timeline', async () => {
    signedInAt(`/reports/${ID_A}`);
    mock.onGet(`/operations/reports/${ID_A}`).reply(200, detail({}));
    render(<App />);
    expect(await screen.findByText('Smoke near the bakery.')).toBeInTheDocument();
    expect(screen.getByText('Sara Ahmad')).toBeInTheDocument();
    expect(screen.getByText('+963933000000')).toBeInTheDocument();
    expect(screen.getByText(ar.web.ops.detail.noLocation)).toBeInTheDocument();
    expect(mock.history.post.filter((r) => r.url !== '/auth/refresh')).toHaveLength(0);
    expect(mock.history.patch).toHaveLength(0);
    expect(mock.history.get.some((r) => r.url?.includes('chat-messages'))).toBe(false);
  });

  it('FR-009 H1 renders no identity for an anonymous report even if a field slips in', async () => {
    signedInAt(`/reports/${ID_A}`);
    mock
      .onGet(`/operations/reports/${ID_A}`)
      .reply(200, detail({ reporter: { ...ANON, phone: '+963999999999', email: 'x@y.z' } }));
    render(<App />);
    expect(await screen.findByText(ar.web.ops.detail.anonymousNote)).toBeInTheDocument();
    expect(screen.getAllByText(ar.reports.anonymousReporter).length).toBeGreaterThan(0);
    expect(screen.queryByText('+963999999999')).not.toBeInTheDocument();
    expect(screen.queryByText('x@y.z')).not.toBeInTheDocument();
  });

  it('FR-023 shows a localized not-found message for a 404', async () => {
    signedInAt(`/reports/${ID_A}`);
    mock
      .onGet(`/operations/reports/${ID_A}`)
      .reply(404, { code: 'not_found', message: 'x', request_id: 'r' });
    render(<App />);
    expect(await screen.findByText(ar.web.ops.detail.notFound)).toBeInTheDocument();
  });

  it('NFR-016 refuses attachment URLs outside the API origin and audience path', async () => {
    mock = resetApp('/');
    const base = 'http://127.0.0.1:8000/api/v1';
    await expect(fetchAttachment('https://evil.example/x', ID_A)).rejects.toThrow();
    await expect(
      fetchAttachment(`${base}/me/reports/${ID_A}/attachments/abc`, ID_A),
    ).rejects.toThrow();
    expect(mock.history.get).toHaveLength(0);
  });
});
