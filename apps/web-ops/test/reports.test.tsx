import { resources } from '@istigaba/i18n';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  function attachedLayers(layers: unknown[]) {
    return layers.filter(
      (layer): layer is L.TileLayer =>
        layer instanceof L.TileLayer && !!layer.getContainer()?.isConnected,
    );
  }

  it('FR-019 keeps incomplete tiles hidden and allows retry after a tile failure', async () => {
    signedInAt('/');
    const add = vi.spyOn(L.TileLayer.prototype, 'onAdd');
    try {
      mock
        .onGet('/operations/reports')
        .reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
      render(<App />);
      await waitFor(() => expect(attachedLayers(add.mock.contexts).length).toBeGreaterThan(0));
      const initial = attachedLayers(add.mock.contexts);
      act(() => {
        initial[0]?.fire('tileerror');
        for (const layer of initial) layer.fire('load');
      });
      const frame = document.querySelector('.ist-map') as HTMLElement;
      expect(frame.querySelector('[inert] .leaflet-container')).toBeInTheDocument();
      await userEvent.click(within(frame).getByRole('button', { name: ar.common.retry }));
      await waitFor(() => expect(attachedLayers(add.mock.contexts)[0]).not.toBe(initial[0]));
      expect(frame).toHaveAttribute('aria-busy', 'true');
      act(() => {
        for (const layer of attachedLayers(add.mock.contexts)) layer.fire('load');
      });
      await waitFor(() => expect(frame.querySelector('[inert]')).toBeNull());
    } finally {
      add.mockRestore();
    }
  });

  it('FR-019 masks the first map until every layer loads and does not hide it on zoom', async () => {
    signedInAt('/');
    const add = vi.spyOn(L.TileLayer.prototype, 'onAdd');
    try {
      mock
        .onGet('/operations/reports')
        .reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
      render(<App />);
      await screen.findByRole('button', { name: ar.web.ops.map.expand });
      await waitFor(() => expect(add.mock.contexts.length).toBeGreaterThan(0));
      const frame = document.querySelector('.ist-map');
      expect(frame).toHaveAttribute('aria-busy', 'true');
      const layers = attachedLayers(add.mock.contexts);
      expect(layers.length).toBeGreaterThan(0);
      for (const layer of layers) {
        expect(frame).toHaveAttribute('aria-busy', 'true');
        act(() => {
          layer.fire('load');
        });
      }
      await waitFor(() => expect(frame).toHaveAttribute('aria-busy', 'false'));
      act(() => {
        layers[0]?.fire('loading');
      });
      expect(frame).toHaveAttribute('aria-busy', 'false');
    } finally {
      add.mockRestore();
    }
  });

  it('FR-019 opens directly on Syria and only frames incoming incidents on request', async () => {
    signedInAt('/');
    const fit = vi.spyOn(L.Map.prototype, 'fitBounds');
    const add = vi.spyOn(L.TileLayer.prototype, 'onAdd');
    try {
      const location = { latitude: 33.51, longitude: 36.29 };
      mock.onGet('/operations/reports/map').reply(200, { data: [summary(ID_A, { location })] });
      mock.onGet('/operations/reports').reply(200, {
        data: [],
        meta: { page: 1, per_page: 100, total: 0 },
      });
      render(<App />);
      const frame = await screen.findByRole('button', { name: ar.web.ops.map.fit });
      await waitFor(() => expect(frame).toBeEnabled());
      expect(fit).toHaveBeenCalledTimes(1);
      const country = fit.mock.calls[0]![0];
      const bounds = country instanceof L.LatLngBounds ? country : L.latLngBounds(country);
      expect(
        bounds.contains([
          [32.4, 35.8],
          [37.3, 42.3],
        ]),
      ).toBe(true);
      await userEvent.click(frame);
      expect(fit.mock.calls[1]?.[0]).toEqual([[33.51, 36.29]]);
      await userEvent.click(screen.getByRole('button', { name: ar.web.ops.map.syria }));
      expect(fit.mock.calls[2]?.[0]).toEqual(country);
      expect(add.mock.contexts.length).toBeGreaterThan(0);
      for (const layer of add.mock.contexts) {
        expect(layer).toMatchObject({ options: { updateWhenZooming: false, noWrap: true } });
      }
    } finally {
      fit.mockRestore();
      add.mockRestore();
    }
  });

  it('FR-019 provides a national overview and a wider incident workspace with a single map', async () => {
    signedInAt('/');
    mock
      .onGet('/operations/reports')
      .reply(200, { data: [], meta: { page: 1, per_page: 100, total: 0 } });
    render(<App />);
    const expand = await screen.findByRole('button', { name: ar.web.ops.map.expand });
    await userEvent.click(expand);
    expect(screen.getByRole('button', { name: ar.web.ops.map.restore })).toBeVisible();
    expect(screen.getByRole('button', { name: ar.web.ops.map.syria })).toBeVisible();
    expect(document.querySelectorAll('.leaflet-container')).toHaveLength(1);
    expect(screen.getByRole('button', { name: ar.web.ops.map.fit })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(expand).toHaveAttribute('aria-pressed', 'false');
  });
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

    expect(screen.getByRole('table', { name: ar.web.ops.list.title })).toBeVisible();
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

  it('FR-023 FR-009 displays only the confirmed anonymous extraction alongside current edits', async () => {
    signedInAt(`/reports/${ID_A}`);
    mock.onGet(`/operations/reports/${ID_A}`).reply(
      200,
      detail({
        source: 'ai_bot',
        reporter: ANON,
        severity: 'medium',
        ai_extraction: {
          input_mode: 'voice',
          extracted_type: { ...type, name: 'تسرّب غاز' },
          extracted_severity: 'high',
          extracted_location_text: 'بجانب المدرسة',
          extracted_description: 'الرائحة من المستودع',
          input_text: 'hidden-input',
          transcript: 'hidden-transcript',
          reporter_id: 'hidden-id',
          nlp_model_version: 'hidden-model',
        },
      }),
    );
    render(<App />);
    const panel = await screen.findByRole('region', { name: 'بيانات المساعد عند التأكيد' });
    for (const value of [
      'تسجيل صوتي',
      'تسرّب غاز',
      ar.reports.severity.high,
      'بجانب المدرسة',
      'الرائحة من المستودع',
    ]) {
      expect(panel).toHaveTextContent(value);
    }
    expect(screen.getByText('Smoke near the bakery.')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('hidden-');
  });

  it('FR-023 FR-009 opens the status and identified history only on request', async () => {
    signedInAt(`/reports/${ID_A}`);
    const url = `/operations/reports/${ID_A}`;
    mock.onGet(url).reply(200, detail({}));
    mock.onGet(url + '/citizen').reply(200, {
      full_name: 'Sara Ahmad',
      phone: null,
      status: 'approved',
      portrait: null,
      revision: 1,
      has_more: false,
      reports: [],
    });
    render(<App />);
    const open = await screen.findByRole('button', { name: ar.common.identity.profile });
    expect(mock.history.get.some((x) => x.url === url + '/citizen')).toBe(false);
    await userEvent.click(open);
    expect(await screen.findByText(ar.common.identity.approved)).toBeInTheDocument();
    expect(screen.getByText(ar.common.identity.history)).toBeInTheDocument();
  });

  it('FR-023 handles a sparse text extraction without repeating unchanged descriptions', async () => {
    useLanguageStore.getState().setLanguage('en');
    signedInAt(`/reports/${ID_A}`);
    mock.onGet(`/operations/reports/${ID_A}`).reply(
      200,
      detail({
        source: 'ai_bot',
        ai_extraction: {
          input_mode: 'text',
          extracted_type: null,
          extracted_severity: null,
          extracted_description: 'Smoke near the bakery.',
        },
      }),
    );
    render(<App />);
    const panel = await screen.findByRole('region', { name: 'Assistant details at confirmation' });
    expect(panel).toHaveTextContent('Text');
    expect(panel).not.toHaveTextContent('Smoke near the bakery.');
    expect(panel).not.toHaveTextContent(/null|undefined/i);
    expect(screen.getAllByText('Smoke near the bakery.')).toHaveLength(1);
  });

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
    expect(
      screen.queryByRole('region', { name: 'بيانات المساعد عند التأكيد' }),
    ).not.toBeInTheDocument();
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
