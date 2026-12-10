import { resources } from '@istigaba/i18n';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import {
  buildUpdate,
  closeReasonError,
  editValuesOf,
} from '../src/features/reports/lib/workflowForms';
import { useLanguageStore } from '../src/stores/language.store';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

const ar = resources.ar;
const en = resources.en;
let mock: MockAdapter;

const ID = '0b9f2c4a-6d1e-4a77-8a52-2a3f9d6c1e10';
const fire = { id: 1, category: 'الطوارئ المدنية', name: 'حريق' };
const theft = { id: 6, category: 'البلاغات الأمنية', name: 'سرقة' };
const ALL = ['report.view', 'report.review', 'report.edit', 'report.close'];

function detail(overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
    source: 'manual',
    report_type: fire,
    reporter: { is_anonymous: true, display_name: 'Anonymous Reporter' },
    severity: 'medium',
    priority_score: 285,
    status: 'received',
    administrative_area: 'Bab Touma',
    location: { latitude: 33.5136, longitude: 36.317 },
    location_text: 'Near the square',
    waiting_seconds: 60,
    created_at: '2026-12-10T10:00:00Z',
    description: 'Smoke near the bakery.',
    close_reason: null,
    closed_by: null,
    closed_at: null,
    timeline: [
      {
        status: 'received',
        changed_at: '2026-12-10T10:00:00Z',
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

function signedInAt(path: string, permissions: string[] = ALL) {
  mock = resetApp(path);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
  mock.onPost('/auth/refresh').reply(200, pair(1));
  mock.onGet('/me').reply(200, me('Dispatcher', { permissions }));
  mock.onGet('/operations/reports/map').reply(200, { data: [] });
  mock
    .onGet('/operations/reports')
    .reply(200, { data: [], meta: { page: 1, per_page: 100, total: 3 } });
  mock
    .onGet('/me/notifications')
    .reply(200, { data: [], meta: { page: 1, per_page: 20, total: 0, unread_count: 0 } });
  mock.onGet('/report-types').reply((config) => [
    200,
    {
      data:
        (config.params as { purpose?: string } | undefined)?.purpose === 'manual_report'
          ? [
              { ...fire, responsible_authority: 'الدفاع المدني' },
              { ...theft, responsible_authority: 'الشرطة' },
            ]
          : [{ ...fire, responsible_authority: 'الدفاع المدني' }],
    },
  ]);
}

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => mock.restore());

describe('FR-023 start review', () => {
  it('FR-023 starts the review of a received report and shows the new status', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    mock.onPost(`/operations/reports/${ID}/review`).reply(200, detail({ status: 'under_review' }));
    render(<App />);

    await userEvent.click(
      await screen.findByRole('button', { name: ar.web.ops.actions.startReview }),
    );

    expect(await screen.findByText(ar.web.ops.actions.reviewStarted)).toBeInTheDocument();
    expect(mock.history.post.some((r) => r.url === `/operations/reports/${ID}/review`)).toBe(true);
  });

  it('FR-023 NFR-007 hides the actions without permissions and on a closed report', async () => {
    signedInAt(`/reports/${ID}`, ['report.view']);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    render(<App />);
    await screen.findByText('Smoke near the bakery.');
    expect(
      screen.queryByRole('button', { name: ar.web.ops.actions.startReview }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: ar.web.ops.actions.edit })).not.toBeInTheDocument();
  });

  it('FR-028 a closed report shows no action', async () => {
    signedInAt(`/reports/${ID}`);
    mock
      .onGet(`/operations/reports/${ID}`)
      .reply(200, detail({ status: 'closed', close_reason: 'مكرر' }));
    render(<App />);
    await screen.findByText('Smoke near the bakery.');
    expect(screen.queryByRole('group', { name: ar.web.ops.actions.label })).not.toBeInTheDocument();
  });

  it('FR-023 a 409 shows the localized conflict message', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    mock
      .onPost(`/operations/reports/${ID}/review`)
      .reply(409, { code: 'invalid_state_transition', message: 'x', request_id: 'r' });
    render(<App />);
    await userEvent.click(
      await screen.findByRole('button', { name: ar.web.ops.actions.startReview }),
    );
    expect(await screen.findByText(ar.web.ops.actions.conflict)).toBeInTheDocument();
  });
});

describe('FR-024 edit report data', () => {
  it('FR-024 sends only the changed fields', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    mock
      .onPatch(`/operations/reports/${ID}`)
      .reply(200, detail({ severity: 'high', priority_score: 385 }));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.edit }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.reports.severity.high }));
    expect(
      within(dialog).getByText(
        ar.web.ops.edit.previous.replace('{{value}}', ar.reports.severity.medium),
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: ar.web.ops.edit.save }));

    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(String(mock.history.patch[0]!.data))).toEqual({ severity: 'high' });
    expect(await screen.findByText(ar.web.ops.actions.saved)).toBeInTheDocument();
  });

  it('FR-024 refuses to save without a change and validates coordinates', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.edit }));
    const dialog = await screen.findByRole('dialog');

    await userEvent.click(within(dialog).getByRole('button', { name: ar.web.ops.edit.save }));
    expect(within(dialog).getByText(ar.web.ops.edit.noChanges)).toBeInTheDocument();

    const latitude = within(dialog).getByLabelText(ar.web.ops.edit.latitude);
    await userEvent.clear(latitude);
    await userEvent.type(latitude, '95');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.web.ops.edit.save }));
    expect(within(dialog).getByText(ar.web.ops.edit.latitudeRange)).toBeInTheDocument();
    expect(mock.history.patch).toHaveLength(0);
  });

  it('FR-024 D-28 a 409 report_closed is explained', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    mock
      .onPatch(`/operations/reports/${ID}`)
      .reply(409, { code: 'report_closed', message: 'x', request_id: 'r' });
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.edit }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.reports.severity.low }));
    await userEvent.click(within(dialog).getByRole('button', { name: ar.web.ops.edit.save }));
    expect(await within(dialog).findByText(ar.web.ops.actions.closedReadOnly)).toBeInTheDocument();
  });
});

describe('FR-028 close report', () => {
  it('FR-028 requires a reason, fills it from a common reason and closes', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail({ status: 'under_review' }));
    mock
      .onPost(`/operations/reports/${ID}/close`)
      .reply(200, detail({ status: 'closed', close_reason: 'مكرر' }));
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.close }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.web.ops.close.submit }));
    expect(within(dialog).getByText(ar.web.ops.close.required)).toBeInTheDocument();
    expect(mock.history.post.some((r) => r.url?.endsWith('/close'))).toBe(false);

    await userEvent.click(
      within(dialog).getByRole('button', { name: ar.web.ops.close.reasons.duplicate }),
    );
    expect(
      within(dialog).getByRole('button', { name: ar.web.ops.close.reasons.duplicate }),
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(dialog).getByRole('button', { name: ar.web.ops.close.submit }));

    await waitFor(() =>
      expect(mock.history.post.some((r) => r.url === `/operations/reports/${ID}/close`)).toBe(true),
    );
    const body = JSON.parse(String(mock.history.post.find((r) => r.url?.endsWith('/close'))!.data));
    expect(body).toEqual({ close_reason: ar.web.ops.close.reasons.duplicate });
    expect(await screen.findByText(ar.web.ops.actions.closed)).toBeInTheDocument();
  });
});

describe('FR-011 notification centre', () => {
  it('FR-011 shows the unread count, lists notifications and marks one read', async () => {
    signedInAt('/reports');
    mock.onGet('/me/notifications').reply(200, {
      data: [
        {
          id: 'n-1',
          type: 'status_update',
          report_id: ID,
          alert_id: null,
          title: 'بلاغك قيد المراجعة',
          body: null,
          is_read: false,
          created_at: '2026-12-10T10:00:00Z',
        },
      ],
      meta: { page: 1, per_page: 20, total: 1, unread_count: 1 },
    });
    mock.onPost('/me/notifications/n-1/read').reply(204);
    render(<App />);

    const bell = await screen.findByRole('button', {
      name: ar.web.ops.notifications.openUnread.replace('{{count}}', '1'),
    });
    await userEvent.click(bell);
    const panel = screen.getByRole('region', { name: ar.web.ops.notifications.title });
    expect(within(panel).getByText(ar.web.ops.notifications.unread)).toBeInTheDocument();
    await userEvent.click(within(panel).getByText('بلاغك قيد المراجعة'));
    await waitFor(() =>
      expect(mock.history.post.some((r) => r.url === '/me/notifications/n-1/read')).toBe(true),
    );
  });

  it('S6-D20 the sidebar shows the number of open reports', async () => {
    signedInAt('/reports');
    render(<App />);
    const nav = await screen.findByRole('link', { name: new RegExp(ar.web.ops.nav.reports) });
    await waitFor(() => expect(nav).toHaveTextContent('3'));
  });
});

describe('FR-024 FR-028 form rules', () => {
  it('FR-024 builds a body of changed fields, clears emptied texts and pairs coordinates', () => {
    const initial = editValuesOf(detail() as never);
    expect(buildUpdate(initial, { ...initial, locationText: '  ' }).body).toEqual({
      location_text: '',
    });
    expect(buildUpdate(initial, { ...initial, reportTypeId: '6' }).body).toEqual({
      report_type_id: 6,
    });
    expect(buildUpdate(initial, { ...initial, latitude: '' }).errors).toEqual({
      latitude: 'bothCoordinates',
    });
    expect(buildUpdate(initial, { ...initial, latitude: '33.6', longitude: '36.2' }).body).toEqual({
      location: { latitude: 33.6, longitude: 36.2 },
    });
    expect(buildUpdate(initial, { ...initial, description: 'أ'.repeat(4001) }).errors).toEqual({
      description: 'tooLong',
    });
    expect(buildUpdate(initial, initial).errors).toEqual({ form: 'noChanges' });
  });

  it('FR-028 a reason is required, trimmed and at most 1000 characters', () => {
    expect(closeReasonError('   ')).toBe('required');
    expect(closeReasonError('س'.repeat(1000))).toBeNull();
    expect(closeReasonError('س'.repeat(1001))).toBe('tooLong');
    expect(en.web.ops.close.reasons.false).toBe('False report');
  });
});
