// S10 P0: pure helpers (FR-012; plan §5.5): page merge and de-duplication, the next-page rule, the
// page-shape check and the radius split.
import {
  isAlertsPage,
  mergeAlertPages,
  nextAlertsPage,
  radiusParts,
} from '../src/features/area-alerts/format';
import { alertsPage, areaAlert, FIRE, FLOOD, GAS } from './area-alerts-fixtures';

describe('FR-012 mergeAlertPages', () => {
  it('FR-012 keeps server order (newest first) and never re-sorts', () => {
    // Deliberately not in date order: the client trusts the server's order.
    expect(mergeAlertPages([alertsPage([FLOOD, GAS, FIRE])]).map((a) => a.id)).toEqual([
      FLOOD.id,
      GAS.id,
      FIRE.id,
    ]);
  });

  it('FR-012 an alert repeated on a shifted next page appears once, at its first position', () => {
    const first = alertsPage([GAS, FIRE], 1, 3, 2);
    const shifted = alertsPage([{ ...FIRE, title: 'changed' }, FLOOD], 2, 3, 2);
    const rows = mergeAlertPages([first, shifted]);
    expect(rows.map((a) => a.id)).toEqual([GAS.id, FIRE.id, FLOOD.id]);
    expect(rows[1]?.title).toBe(FIRE.title);
  });

  it('FR-012 invalid rows are dropped, valid rows around them stay', () => {
    const rows = mergeAlertPages([alertsPage([GAS, { ...FIRE, id: 'bad' }, null, FLOOD])]);
    expect(rows.map((a) => a.id)).toEqual([GAS.id, FLOOD.id]);
  });

  it('FR-012 pages without a data array are skipped', () => {
    expect(mergeAlertPages([undefined, { meta: {} } as never, alertsPage([GAS])])).toEqual([GAS]);
  });
});

describe('FR-012 nextAlertsPage', () => {
  it('FR-012 a next page exists only while page * per_page < total', () => {
    expect(nextAlertsPage(alertsPage([], 1, 41, 20))).toBe(2);
    expect(nextAlertsPage(alertsPage([], 2, 41, 20))).toBe(3);
    expect(nextAlertsPage(alertsPage([], 3, 41, 20))).toBeUndefined();
    expect(nextAlertsPage(alertsPage([], 2, 40, 20))).toBeUndefined();
  });

  it('FR-012 Prism-style meta zeros mean no next page (S10-G7)', () => {
    expect(nextAlertsPage(alertsPage([areaAlert(1)], 0, 0, 0))).toBeUndefined();
  });
});

describe('FR-012 isAlertsPage', () => {
  it('FR-012 accepts the contract page and rejects other bodies', () => {
    expect(isAlertsPage(alertsPage([GAS]))).toBe(true);
    expect(isAlertsPage(alertsPage([]))).toBe(true);
    expect(isAlertsPage(null)).toBe(false);
    expect(isAlertsPage('<html>')).toBe(false);
    expect(isAlertsPage({ data: [] })).toBe(false);
    expect(isAlertsPage({ data: {}, meta: { page: 1, per_page: 20, total: 0 } })).toBe(false);
    expect(isAlertsPage({ data: [], meta: { page: '1', per_page: 20, total: 0 } })).toBe(false);
  });
});

describe('FR-012 radiusParts', () => {
  it.each([
    [1, { unit: 'm', value: '1' }],
    [500, { unit: 'm', value: '500' }],
    [999, { unit: 'm', value: '999' }],
    [1000, { unit: 'km', value: '1' }],
    [2500, { unit: 'km', value: '2.5' }],
    [12340, { unit: 'km', value: '12.3' }],
    [50000, { unit: 'km', value: '50' }],
  ])('FR-012 %d m → %j', (radius, parts) => {
    expect(radiusParts(radius)).toEqual(parts);
  });

  it.each([0, -5, 1.5, Number.NaN])('FR-012 %d hides the radius line', (radius) => {
    expect(radiusParts(radius)).toBeNull();
  });
});
