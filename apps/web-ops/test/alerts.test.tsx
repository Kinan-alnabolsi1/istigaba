import { it, expect, afterEach } from 'vitest';
import { resources } from '@istigaba/i18n';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/app/App';
import { REFRESH_TOKEN_KEY, me, pair, resetApp } from './helpers';

const url = '/operations/alerts';
const row = {
  id: 'a1',
  title: 'Test alert',
  hazard_description: '<b>Test</b>',
  radius_m: 800,
  center: { latitude: 33.5, longitude: 36.3 },
  created_by: { id: 'op', full_name: 'Operator' },
  created_at: '2026-12-25T12:10:00Z',
};
let mock: ReturnType<typeof resetApp>;
function start(permissions: string[]) {
  mock = resetApp('/alerts');
  sessionStorage.setItem(REFRESH_TOKEN_KEY, 'refresh');
  mock.onPost('/auth/refresh').reply(200, pair(1));
  mock.onGet('/me').reply(200, me('Dispatcher', { permissions }));
  mock.onGet('/operations/reports').reply(200, { data: [], meta: { total: 0 } });
  mock.onGet(url).reply(200, { data: [row], meta: { total: 1, page: 1, per_page: 10 } });
  mock.onGet(url + '/a1').reply(200, row);
  mock.onPost(url).reply(201, { alert: row, recipient_count: 5 });
  render(<App />);
}
afterEach(() => mock.restore());
it('FR-027 NFR-007 shows a safe history and an authorized detail without send access', async () => {
  start(['alert.view']);
  const item = await screen.findByText(row.title);
  expect(screen.getByText(row.hazard_description)).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  await userEvent.click(item);
  await waitFor(() => expect(mock.history.get.some((r) => r.url === url + '/a1')).toBe(true));
  expect(await screen.findByRole('dialog')).toBeVisible();
});
it('FR-027 NFR-010 validates and confirms the circle once, independent of history permission', async () => {
  start(['alert.send']);
  const t = resources.ar.web.ops.alerts;
  const input = await screen.findByLabelText(t.title);
  const send = screen.getByRole('button', { name: t.send });
  expect(send).toBeDisabled();
  for (const [label, value] of [
    [t.description, 'Exercise'],
    [t.latitude, '33.5'],
    [t.longitude, '36.3'],
    [t.radius, '800'],
  ] as const)
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.change(input, { target: { value: ' Test alert ' } });
  await userEvent.click(send);
  expect(mock.history.post.filter((r) => r.url === url)).toHaveLength(0);
  await userEvent.click(await screen.findByRole('button', { name: t.confirm }));
  await screen.findByText(t.queued.replace('{{total}}', '5'));
  expect(mock.history.get.some((r) => r.url === url)).toBe(false);
  expect(JSON.parse(mock.history.post.find((r) => r.url === url)!.data)).toEqual({
    title: 'Test alert',
    hazard_description: 'Exercise',
    center: row.center,
    radius_m: 800,
  });
});
