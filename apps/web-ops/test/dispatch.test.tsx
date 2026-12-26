import { resources } from '@istigaba/i18n';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type MockAdapter from 'axios-mock-adapter';
import L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { distanceKm, suggestedUnitTypes } from '../src/features/dispatch/lib/units';
import { useLanguageStore } from '../src/stores/language.store';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

const ar = resources.ar;
let mock: MockAdapter;

const ID = '7d1c2b8e-6d1e-4a77-8a52-2a3f9d6c1e10';
const theft = { id: 7, category: 'البلاغات الأمنية', name: 'نشاط مشبوه' };
const ALL = [
  'report.view',
  'report.review',
  'report.edit',
  'report.close',
  'report.assign',
  'field_unit.view',
];

const UNITS = [
  {
    id: 1,
    name: 'شرطة باب توما 4',
    unit_type: 'شرطة',
    availability: 'available',
    location: { latitude: 33.514, longitude: 36.318 },
    location_updated_at: '2026-12-10T22:59:00Z',
  },
  {
    id: 2,
    name: 'شرطة البرامكة 3',
    unit_type: 'شرطة',
    availability: 'offline',
    location: { latitude: 33.51, longitude: 36.29 },
    location_updated_at: '2026-12-10T21:12:00Z',
  },
  {
    id: 3,
    name: 'شرطة ساروجة 2',
    unit_type: 'شرطة',
    availability: 'busy',
    location: { latitude: 33.52, longitude: 36.3 },
    location_updated_at: '2026-12-10T22:58:00Z',
  },
  {
    id: 4,
    name: 'إسعاف المواساة 2',
    unit_type: 'إسعاف',
    availability: 'available',
    location: null,
    location_updated_at: null,
  },
];

function detail(overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
    source: 'manual',
    report_type: theft,
    reporter: { is_anonymous: true, display_name: 'Anonymous Reporter' },
    severity: 'medium',
    priority_score: 261.5,
    status: 'under_review',
    administrative_area: 'Bab Touma',
    location: { latitude: 33.5136, longitude: 36.317 },
    location_text: null,
    waiting_seconds: 60,
    created_at: '2026-12-10T18:05:00Z',
    description: 'A man is watching the school entrance.',
    close_reason: null,
    closed_by: null,
    closed_at: null,
    timeline: [
      {
        status: 'received',
        changed_at: '2026-12-10T18:05:00Z',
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

function assignment(id: string, unit: (typeof UNITS)[number], status = 'assigned') {
  return {
    id,
    report_id: ID,
    field_unit: { id: unit.id, name: unit.name, unit_type: unit.unit_type },
    assigned_by: { id: 'd-1', full_name: 'ليلى حداد' },
    mission_status: status,
    is_active: status !== 'cancelled',
    assigned_at: '2026-12-10T19:00:00Z',
    en_route_at: status === 'en_route' ? '2026-12-10T19:05:00Z' : null,
    on_site_at: null,
    completed_at: null,
    cancelled_at: status === 'cancelled' ? '2026-12-10T19:10:00Z' : null,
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
  mock.onGet('/report-types').reply(200, { data: [{ ...theft, responsible_authority: 'الشرطة' }] });
  mock.onGet('/field-units').reply(200, { data: UNITS });
}

beforeEach(() => useLanguageStore.getState().setLanguage('ar'));
afterEach(() => mock?.restore());

describe('S7-D17 unit matching helpers', () => {
  it('FR-026 maps a suggested authority to the unit types that serve it', () => {
    const types = ['شرطة', 'دفاع مدني', 'إسعاف', 'مرور'];
    expect(suggestedUnitTypes('الشرطة', types)).toEqual(['شرطة']);
    expect(suggestedUnitTypes('الدفاع المدني', types)).toEqual(['دفاع مدني']);
    expect(suggestedUnitTypes('المرور والإسعاف', types)).toEqual(['إسعاف', 'مرور']);
    expect(suggestedUnitTypes('الإسعاف / الصحة', types)).toEqual(['إسعاف']);
    expect(suggestedUnitTypes(null, types)).toEqual([]);
  });

  it('FR-021 measures great-circle distance in kilometres', () => {
    expect(
      distanceKm({ latitude: 33.5, longitude: 36.3 }, { latitude: 33.5, longitude: 36.3 }),
    ).toBe(0);
    expect(
      distanceKm({ latitude: 33.5, longitude: 36.3 }, { latitude: 33.6, longitude: 36.3 }),
    ).toBeCloseTo(11.12, 1);
  });
});

describe('FR-026 assign a report to a field unit (design p06)', () => {
  it('FR-026 lists the suggested units nearest first, disables offline ones and assigns the chosen unit', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    mock.onPost(`/operations/reports/${ID}/assignments`).reply(201, {
      assignment: assignment('a-1', UNITS[0]!),
      cancelled_assignment: null,
      report_status: 'assigned',
    });
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.assign }));
    const dialog = await screen.findByRole('dialog');
    const radios = await within(dialog).findAllByRole('radio');
    // Suggested authority الشرطة → only the three police units, nearest first; the ambulance is filtered out.
    expect(radios).toHaveLength(3);
    expect(within(dialog).queryByText('إسعاف المواساة 2')).not.toBeInTheDocument();
    const offline = within(dialog)
      .getByText('شرطة البرامكة 3')
      .closest('label')!
      .querySelector('input')!;
    expect(offline).toBeDisabled();
    // Each radio is announced by its unit name (found in the browser check).
    expect(within(dialog).getByRole('radio', { name: 'شرطة البرامكة 3' })).toBe(offline);

    await userEvent.click(within(dialog).getByText('شرطة باب توما 4'));
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: ar.web.ops.dispatch.submit.replace('{{unit}}', 'شرطة باب توما 4'),
      }),
    );

    await waitFor(() =>
      expect(
        mock.history.post.find((r) => r.url === `/operations/reports/${ID}/assignments`)?.data,
      ).toBe(JSON.stringify({ field_unit_id: 1 })),
    );
    expect(
      await screen.findByText(
        ar.web.ops.actions.assignedNotice.replace('{{unit}}', 'شرطة باب توما 4'),
      ),
    ).toBeInTheDocument();
    // Full App render with real user events: 2.7–4.8 s on CI runners (5.05 s once), well under 1 s locally.
  }, 15_000);

  it('FR-026 the unit type filter can show every unit', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.assign }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findAllByRole('radio');

    await userEvent.selectOptions(within(dialog).getByLabelText(ar.web.ops.dispatch.unitType), '');

    expect(within(dialog).getAllByRole('radio')).toHaveLength(4);
  });

  it('FR-026 a 409 shows the localized code message', async () => {
    signedInAt(`/reports/${ID}`);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    mock
      .onPost(`/operations/reports/${ID}/assignments`)
      .reply(409, { code: 'active_assignment_exists', message: 'x', request_id: 'r' });
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.assign }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(await within(dialog).findByText('شرطة باب توما 4'));
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: ar.web.ops.dispatch.submit.replace('{{unit}}', 'شرطة باب توما 4'),
      }),
    );

    expect(await within(dialog).findByText(ar.errors.active_assignment_exists)).toBeInTheDocument();
  });

  it('FR-026 NFR-007 no assign button without report.assign or outside under_review', async () => {
    signedInAt(`/reports/${ID}`, ['report.view', 'report.close']);
    mock.onGet(`/operations/reports/${ID}`).reply(200, detail());
    render(<App />);
    await screen.findByText('A man is watching the school entrance.');
    expect(
      screen.queryByRole('button', { name: ar.web.ops.actions.assign }),
    ).not.toBeInTheDocument();
  });
});

describe('FR-026 D-01 reassign and the assignment card', () => {
  it('D-01 reassigns with the current unit disabled and an optional note', async () => {
    signedInAt(`/reports/${ID}`);
    const active = assignment('a-1', UNITS[0]!, 'en_route');
    mock.onGet(`/operations/reports/${ID}`).reply(
      200,
      detail({
        status: 'en_route',
        active_assignment: { id: 'a-1', field_unit: active.field_unit, mission_status: 'en_route' },
      }),
    );
    mock.onGet(`/operations/reports/${ID}/assignments`).reply(200, { data: [active] });
    mock.onGet(`/operations/reports/${ID}/field-actions`).reply(200, { data: [] });
    mock.onPost(`/operations/reports/${ID}/assignments/active/reassign`).reply(201, {
      assignment: assignment('a-2', UNITS[2]!),
      cancelled_assignment: assignment('a-1', UNITS[0]!, 'cancelled'),
      report_status: 'assigned',
    });
    render(<App />);

    // Card: active unit, mission badge (text, not colour only), stage times.
    expect(await screen.findAllByText(ar.web.ops.mission.en_route)).not.toHaveLength(0);
    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.reassign }));
    const dialog = await screen.findByRole('dialog');
    const current = (await within(dialog).findByText('شرطة باب توما 4'))
      .closest('label')!
      .querySelector('input')!;
    expect(current).toBeDisabled();
    await userEvent.click(within(dialog).getByText('شرطة ساروجة 2'));
    await userEvent.type(within(dialog).getByLabelText(ar.web.ops.dispatch.note), 'Closer unit');
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: ar.web.ops.dispatch.submitReassign.replace('{{unit}}', 'شرطة ساروجة 2'),
      }),
    );

    await waitFor(() =>
      expect(
        mock.history.post.find((r) => r.url?.endsWith('/assignments/active/reassign'))?.data,
      ).toBe(JSON.stringify({ field_unit_id: 3, note: 'Closer unit' })),
    );
  });

  it('FR-033 shows the field action reports of the report', async () => {
    signedInAt(`/reports/${ID}`);
    const done = assignment('a-1', UNITS[0]!, 'mission_completed');
    mock.onGet(`/operations/reports/${ID}`).reply(
      200,
      detail({
        status: 'mission_completed',
        active_assignment: {
          id: 'a-1',
          field_unit: done.field_unit,
          mission_status: 'mission_completed',
        },
      }),
    );
    mock.onGet(`/operations/reports/${ID}/assignments`).reply(200, { data: [done] });
    mock.onGet(`/operations/reports/${ID}/field-actions`).reply(200, {
      data: [
        {
          id: 'f-1',
          assignment_id: 'a-1',
          submitted_by: { id: 'r-1', full_name: 'ريم الحسن' },
          action_taken: 'The site was checked.',
          attachment_download_url: null,
          submitted_at: '2026-12-10T20:00:00Z',
        },
      ],
    });
    render(<App />);

    expect(await screen.findByText('The site was checked.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: ar.web.ops.actions.reassign }),
    ).not.toBeInTheDocument();
  });

  it('D-03 the close dialog warns that the active mission will be cancelled', async () => {
    signedInAt(`/reports/${ID}`);
    const active = assignment('a-1', UNITS[0]!, 'assigned');
    mock.onGet(`/operations/reports/${ID}`).reply(
      200,
      detail({
        status: 'assigned',
        active_assignment: { id: 'a-1', field_unit: active.field_unit, mission_status: 'assigned' },
      }),
    );
    mock.onGet(`/operations/reports/${ID}/assignments`).reply(200, { data: [active] });
    mock.onGet(`/operations/reports/${ID}/field-actions`).reply(200, { data: [] });
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: ar.web.ops.actions.close }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        ar.web.ops.close.activeAssignment.replace('{{unit}}', 'شرطة باب توما 4'),
      ),
    ).toBeInTheDocument();
  });
});

describe('FR-021 field units page (design p09)', () => {
  it('FR-021 starts over Syria even with a distant unit and frames filtered units only on demand', async () => {
    signedInAt('/field-units');
    const fit = vi.spyOn(L.Map.prototype, 'fitBounds');
    try {
      mock.onGet('/field-units').reply(200, {
        data: [...UNITS, { ...UNITS[0], id: 5, location: { latitude: 0, longitude: 0 } }],
      });
      render(<App />);
      await screen.findByText('شرطة البرامكة 3');
      await userEvent.selectOptions(
        screen.getByLabelText(ar.web.ops.fieldUnits.availability),
        'offline',
      );
      expect(fit).toHaveBeenCalledTimes(1);
      const initial = fit.mock.calls[0]![0];
      const bounds = initial instanceof L.LatLngBounds ? initial : L.latLngBounds(initial);
      expect(bounds.contains([0, 0])).toBe(false);
      expect(
        bounds.contains([
          [32.4, 35.8],
          [37.3, 42.3],
        ]),
      ).toBe(true);
      await userEvent.click(screen.getByRole('button', { name: ar.web.ops.map.fit }));
      expect(fit.mock.calls[1]?.[0]).toEqual([[33.51, 36.29]]);
    } finally {
      fit.mockRestore();
    }
  });

  it('FR-021 counts units by availability and filters the table', async () => {
    signedInAt('/field-units');
    render(<App />);

    const summary = await screen.findByRole('list', { name: ar.web.ops.fieldUnits.summaryLabel });
    await screen.findByText('شرطة البرامكة 3');
    const items = within(summary).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual([
      `2${ar.web.ops.availability.available}`,
      `1${ar.web.ops.availability.busy}`,
      `1${ar.web.ops.availability.offline}`,
    ]);
    expect(await screen.findAllByRole('row')).toHaveLength(1 + 4);

    await userEvent.selectOptions(
      screen.getByLabelText(ar.web.ops.fieldUnits.availability),
      'offline',
    );
    expect(screen.getAllByRole('row')).toHaveLength(1 + 1);
    expect(screen.getByText('شرطة البرامكة 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: ar.web.ops.nav.fieldUnits })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
