// Small location preview for the report details card (design p04/p05): the same basemap and marker as
// the live map, centred on the incident, without panning or zooming.
import type L from 'leaflet';
import { Marker } from 'react-leaflet';
import { BaseMap } from './BaseMap';
import { labelMarker, type MarkerSeverity, reportMarkerIcon } from './markerIcons';

export interface MapPreviewProps {
  latitude: number;
  longitude: number;
  category: string;
  typeName: string;
  severity: MarkerSeverity | null;
  label: string;
}

export function MapPreview({
  latitude,
  longitude,
  category,
  typeName,
  severity,
  label,
}: MapPreviewProps) {
  return (
    <BaseMap
      center={[latitude, longitude]}
      zoom={15}
      label={label}
      interactive={false}
      className="h-48"
    >
      <Marker
        position={[latitude, longitude]}
        icon={reportMarkerIcon(category, severity, false, typeName)}
        keyboard={false}
        interactive={false}
        eventHandlers={{ add: (e) => labelMarker(e.target as L.Marker, label) }}
      />
    </BaseMap>
  );
}
