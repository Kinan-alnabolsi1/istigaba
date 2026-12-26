import { useEffect, useMemo } from 'react';
import { Circle, CircleMarker, Marker, useMapEvents } from 'react-leaflet';
import { divIcon, latLng } from 'leaflet';
import { useTranslation } from 'react-i18next';
import { BaseMap } from '../../../components/map';

interface Selection {
  latitude: number;
  longitude: number;
  radius: number;
}
interface Props {
  area: Selection | null;
  onSelect?: (lat: number, lng: number) => void;
  onRadius?: (meters: number) => void;
}
function Drawing({ area, onSelect, onRadius }: Props) {
  const { t } = useTranslation();
  const map = useMapEvents({
    click(e) {
      const point = e.latlng.wrap();
      onSelect?.(point.lat, point.lng);
    },
  });
  const lat = area?.latitude,
    lng = area?.longitude,
    r = area?.radius;
  useEffect(() => {
    if (lat !== undefined && lng !== undefined && r)
      map.fitBounds(latLng(lat, lng).toBounds(r * 2.6), { animate: false, maxZoom: 17 });
  }, [lat, lng, r, map]);
  const icon = useMemo(
    () =>
      divIcon({
        className: 'rounded-full bg-background border-4 border-destructive shadow-sm',
        iconSize: [20, 20],
      }),
    [],
  );
  if (!area) return null;
  const center = latLng(area.latitude, area.longitude);
  const edge = area.latitude > 0 ? -1 : 1;
  const handle = latLng(area.latitude + (edge * area.radius) / 111195, area.longitude);
  return (
    <>
      <Circle
        center={center}
        radius={area.radius}
        pathOptions={{
          color: 'var(--destructive)',
          weight: 2,
          dashArray: '6 4',
          fillOpacity: 0.16,
        }}
      />
      <CircleMarker
        center={center}
        radius={6}
        pathOptions={{
          color: 'var(--background)',
          fillColor: 'var(--destructive)',
          fillOpacity: 1,
          weight: 2,
        }}
      />
      {onRadius && (
        <Marker
          draggable
          position={handle}
          icon={icon}
          title={t('web:ops.alerts.radius')}
          eventHandlers={{
            dragend(e) {
              onRadius(
                Math.min(50000, Math.max(1, Math.round(center.distanceTo(e.target.getLatLng())))),
              );
            },
          }}
        />
      )}
    </>
  );
}
export function AlertCircle(props: Props) {
  const { t } = useTranslation();
  return (
    <BaseMap
      label={t('web:ops.alerts.area')}
      className="min-h-72 h-full"
      overlay={
        props.area && (
          <span className="absolute top-3 start-3 z-[450] rounded-md border bg-card text-card-foreground px-3 py-2 text-xs font-bold">
            {t('web:ops.alerts.range', { value: props.area.radius })}
          </span>
        )
      }
    >
      <Drawing {...props} />
    </BaseMap>
  );
}
