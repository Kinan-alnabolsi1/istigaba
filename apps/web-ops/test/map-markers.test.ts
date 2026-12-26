import { describe, expect, it } from 'vitest';
import {
  categoryIcon,
  reportMarkerIcon,
  reportMarkerZIndex,
  unitMarkerIcon,
} from '../src/components/map';
import { Car, CircleAlert, Flame, HeartPulse, Shield, Siren } from 'lucide-react';

describe('FR-019 FR-021 map markers (DESIGN_TOKENS §10.2, §10.3)', () => {
  it('FR-019 FR-021 reuses unchanged marker icons between zooms without sharing selection or counts', () => {
    const pin = reportMarkerIcon('الطوارئ المدنية', 'high', false);
    expect(reportMarkerIcon('الطوارئ المدنية', 'high', false)).toBe(pin);
    expect(reportMarkerIcon('الطوارئ المدنية', 'high', true)).not.toBe(pin);
    expect(reportMarkerIcon('الطوارئ المدنية', 'high', false, undefined, 2)).not.toBe(pin);
    expect(unitMarkerIcon('available')).toBe(unitMarkerIcon('available'));
    expect(unitMarkerIcon('available')).not.toBe(unitMarkerIcon('busy'));
  });

  it('FR-019 picks the report icon from the seeded category, with a neutral fallback', () => {
    expect(categoryIcon('الطوارئ المدنية')).toBe(Flame);
    expect(categoryIcon('الحوادث المرورية')).toBe(Car);
    expect(categoryIcon('البلاغات الأمنية')).toBe(Shield);
    expect(categoryIcon('المخاطر الصحية')).toBe(HeartPulse);
    expect(categoryIcon('طوارئ عامة')).toBe(Siren);
    expect(categoryIcon('renamed category')).toBe(CircleAlert);
  });

  it('FR-019 renders distinct hazard symbols and safely handles unknown categories', () => {
    expect(
      String(reportMarkerIcon('الطوارئ المدنية', null, false, 'تسرب غاز').options.html),
    ).toContain('lucide-wind');
    expect(String(reportMarkerIcon('الطوارئ المدنية', null, false, 'حريق').options.html)).toContain(
      'lucide-flame',
    );
    expect(categoryIcon('constructor')).toBe(CircleAlert);
  });

  it('FR-019 keeps severity (fill class and size) apart from selection (ring class)', () => {
    const critical = reportMarkerIcon('الطوارئ المدنية', 'critical', false).options;
    expect(critical.className).toBe('ist-marker ist-marker--critical');
    expect(critical.iconSize).toEqual([34, 34]);
    const selected = reportMarkerIcon('الحوادث المرورية', null, true).options;
    expect(selected.className).toBe('ist-marker ist-marker--none is-selected');
    expect(selected.iconSize).toEqual([30, 30]);
    expect(String(selected.html)).toContain('<svg');
  });

  it('FR-006 FR-019 stacks a critical report (SOS) above high, other reports and units; the selection stays on top', () => {
    const units = 0; // unit markers keep Leaflet's default offset
    expect(reportMarkerZIndex('critical', false)).toBeGreaterThan(
      reportMarkerZIndex('high', false),
    );
    expect(reportMarkerZIndex('high', false)).toBeGreaterThan(reportMarkerZIndex(null, false));
    expect(reportMarkerZIndex('critical', false)).toBeGreaterThan(units);
    expect(reportMarkerZIndex('low', true)).toBeGreaterThan(reportMarkerZIndex('critical', false));
  });

  it('FR-021 draws field units as availability-coloured squares, never as report circles', () => {
    const unit = unitMarkerIcon('busy').options;
    expect(unit.className).toBe('ist-unit ist-unit--busy');
    expect(unit.iconSize).toEqual([28, 28]);
  });
});

it('FR-019 groups close incidents at national scale, preserves priority and separates local views', async () => {
  const { groupReports } = await import('../src/features/map/components/groupReports');
  const points = [
    { id: 'fire', location: { latitude: 33.5108, longitude: 36.273 }, severity: 'low' },
    { id: 'gas', location: { latitude: 33.516, longitude: 36.253 }, severity: 'critical' },
    { id: 'traffic', location: { latitude: 33.503, longitude: 36.265 }, severity: null },
    { id: 'other', location: { latitude: 36.2, longitude: 37.1 }, severity: 'high' },
  ] as const;
  const groups = groupReports(points, 7);
  expect(groups).toHaveLength(2);
  expect(groups[0]?.lead.id).toBe('gas');
  expect(groups[0]?.items).toHaveLength(3);
  expect(groups.flatMap((g) => g.items.map((p) => p.id)).sort()).toEqual([
    'fire',
    'gas',
    'other',
    'traffic',
  ]);
  expect(groupReports(points, 15)).toHaveLength(4);
  expect(groupReports([], 7)).toEqual([]);
});
