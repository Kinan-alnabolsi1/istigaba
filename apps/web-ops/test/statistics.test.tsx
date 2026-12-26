import { it, expect, afterEach, vi } from 'vitest';
import { resources } from '@istigaba/i18n';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/app/App';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

const base = '/operations/statistics/';
const url = '/operations/exports';
let mock: ReturnType<typeof resetApp>;
const cells = [
  { center: { latitude: 33.51, longitude: 36.24 }, count: 2 },
  { center: { latitude: 33.52, longitude: 36.25 }, count: 8 },
];
it('FR-029 keeps counts intact at both scales and uses five relative shade bands', async () => {
  const { groupCells, heatLevel } = await import('../src/features/statistics/components/heatScale');
  expect([1, 2, 3, 4, 5].map((n) => heatLevel(n, 5))).toEqual([1, 2, 3, 4, 5]);
  expect(groupCells(cells, 6).map((g) => g.count)).toEqual([10]);
  expect(groupCells(cells, 15).map((g) => g.count)).toEqual([2, 8]);
});
function start(permissions: string[], points: typeof cells = []) {
  mock = resetApp('/statistics');
  sessionStorage.setItem(REFRESH_TOKEN_KEY, 'refresh');
  mock.onPost('/auth/refresh').reply(200, pair(1));
  mock.onGet('/me').reply(200, me('Dispatcher', { permissions }));
  mock.onGet('/operations/reports').reply(200, { data: [], meta: { total: 0 } });
  mock.onGet(base + 'overview').reply(200, {
    total_reports: 15,
    avg_response_time_seconds: 102,
    confirmation_rate: null,
    by_status: { closed: 3, received: 12 },
    by_category: { تمرين: 15 },
    by_severity: { critical: 15 },
    by_source: { manual: 15 },
  });
  mock.onGet(base + 'heatmap').reply(200, { cells: points, cell_size_m: 500 });
  render(<App />);
}
afterEach(() => {
  mock?.restore();
  vi.restoreAllMocks();
});
it('FR-029 NFR-018 ranks mapped cells by count and supports keyboard focus and reset', async () => {
  start(['statistics.view'], cells);
  await screen.findByText('1:42');
  const top = screen.getByRole('button', { name: /33\.5200/ });
  expect(screen.getByRole('button', { name: resources.ar.web.ops.map.streets })).toBeVisible();
  const next = screen.getByRole('button', { name: /33\.5100/ });
  expect(top.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(top).toHaveTextContent('8');
  expect(screen.getByText(/البلاغات على الخريطة/)).toHaveTextContent('10');
  expect(screen.getByText('10 من 15 على الخريطة')).toBeVisible();
  expect(screen.getByText('80%')).toBeVisible();
  top.focus();
  await userEvent.keyboard('{Enter}');
  expect(top).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('button', { name: 'عرض كل الخلايا' }));
  expect(top).toHaveAttribute('aria-pressed', 'false');
  expect(mock.history.get.filter((r) => r.url === base + 'heatmap')).toHaveLength(1);
});
it('FR-030 exposes export choices on demand and blocks unapplied filter changes', async () => {
  start(['statistics.view', 'report.export']);
  const t = resources.ar.web.ops.stats;
  await screen.findByText('1:42');
  const toggle = screen.getByRole('button', { name: t.export });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(toggle);
  const download = screen.getByRole('button', { name: t.download });
  expect(download).toBeEnabled();
  await userEvent.type(screen.getByLabelText(t.area), 'A');
  expect(download).toBeDisabled();
  expect(screen.getByText(t.pending)).toBeVisible();
});
it('FR-029 NFR-007 NFR-018 distinguishes unavailable rate, applies UTC filters and hides denied export', async () => {
  start(['statistics.view']);
  expect(await screen.findByText('1:42')).toBeVisible();
  const t = resources.ar.web.ops.stats;
  expect(screen.getByText(t.reason)).toBeVisible();
  expect(screen.queryByText(t.download)).toBeNull();
  fireEvent.change(screen.getByLabelText(t.from), { target: { value: '2026-12-15' } });
  await userEvent.click(screen.getByRole('button', { name: t.apply }));
  await waitFor(() =>
    expect(
      mock.history.get.filter(
        (r) => r.url?.startsWith(base) && r.params?.from === '2026-12-15T00:00:00Z',
      ),
    ).toHaveLength(2),
  );
});
it('FR-030 NFR-007 downloads the filtered workbook independently, discards the object URL', async () => {
  start(['report.export']);
  const t = resources.ar.web.ops.stats;
  mock.onGet(url).reply(
    200,
    new Blob(['PK'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  await userEvent.type(await screen.findByLabelText(t.area), 'A');
  await userEvent.click(screen.getByLabelText(t.reports));
  await userEvent.click(screen.getByLabelText(t.xlsx));
  await userEvent.click(screen.getByRole('button', { name: t.download }));
  await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:test'));
  expect(mock.history.get.find((r) => r.url === url)?.params).toMatchObject({
    dataset: 'reports',
    format: 'xlsx',
    administrative_area: 'A',
  });
  expect(mock.history.get.some((r) => r.url?.startsWith(base))).toBe(false);
});
it('FR-030 NFR-011 surfaces quota failures without automatic resubmission', async () => {
  start(['report.export']);
  mock.onGet(url).reply(429, { code: 'rate_limited' }, { 'retry-after': '20' });
  const t = resources.ar.web.ops.stats;
  const button = await screen.findByRole('button', { name: t.download });
  await userEvent.click(button);
  expect(await screen.findByText(t.quota)).toBeVisible();
  expect(mock.history.get.filter((r) => r.url === url)).toHaveLength(1);
});
