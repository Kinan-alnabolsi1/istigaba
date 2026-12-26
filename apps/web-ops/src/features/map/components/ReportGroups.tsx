import type { Schema } from '@istigaba/api-types';
import type L from 'leaflet';
import { useState, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker, useMapEvent } from 'react-leaflet';
import { labelMarker, reportMarkerIcon, reportMarkerZIndex } from '../../../components/map';
import { groupReports, MAX_GROUP_ZOOM } from './groupReports';

type Point = Schema<'MapReportPoint'>;
export function ReportGroups({
  points,
  selectedId,
  children,
}: {
  points: Point[];
  selectedId: string | undefined;
  children: (p: Point) => ReactNode;
}) {
  const { t } = useTranslation();
  const [level, setLevel] = useState<number>();
  const map = useMapEvent('zoomend', () => {
    // At street level Leaflet can reposition individual markers without a React render.
    const zoom = map.getZoom();
    setLevel(zoom > MAX_GROUP_ZOOM ? MAX_GROUP_ZOOM + 1 : zoom);
  });
  const zoom = level ?? map.getZoom();
  const groups = useMemo(() => groupReports(points, zoom), [points, zoom]);
  return groups.map(({ lead, items }) => {
    if (items.length === 1) return children(lead);
    const selected = items.some((p) => p.id === selectedId);
    const label = t('web:ops.map.group', {
      total: items.length,
      severity: t(`reports:severity.${lead.severity ?? 'unclassified'}`),
    });
    return (
      <Marker
        key={'group-' + lead.id + '-' + label}
        title={label}
        position={[lead.location.latitude, lead.location.longitude]}
        icon={reportMarkerIcon(
          lead.report_type.category,
          lead.severity,
          selected,
          lead.report_type.name,
          items.length,
        )}
        zIndexOffset={reportMarkerZIndex(lead.severity, selected)}
        eventHandlers={{
          add: (e) => labelMarker(e.target as L.Marker, label),
          click: () => {
            const positions = items.map((p): [number, number] => [
              p.location.latitude,
              p.location.longitude,
            ]);
            map.fitBounds(positions, { padding: [48, 48], maxZoom: 17, animate: false });
          },
        }}
      />
    );
  });
}
