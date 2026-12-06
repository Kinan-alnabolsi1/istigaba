// Location panel on the SOS screen (design 06, `sos-panel`). Only the "Location found" state has a
// design page. The other states (locating, access off, unavailable) are built from the same panel
// with an icon and text and no check mark: no design, needs review (plan "Design pages").
// No place name (no reverse geocoding, S3 D3): coordinates only, Latin digits, LRM.
import { Check, CircleAlert, MapPin, Text, useTokens, type LucideIcon } from '@istigaba/ui';
import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { GeoPoint } from '../../../services/location';
import type { SosLocationStatus } from '../hooks/useSosLocation';

const LRM = '‎';

/** "33.5024, 36.2493" as in page 06: four decimals, always left to right. */
export function formatSosPoint(point: GeoPoint): string {
  return `${LRM}${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`;
}

export function LocationPanel({ status }: { status: SosLocationStatus }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const fg = tokens['sos-foreground'];

  let title: string;
  let detail: string | null;
  let Icon: LucideIcon | null = MapPin;
  switch (status.kind) {
    case 'found':
      title = t('mobile:sos.location.found');
      detail = formatSosPoint(status.point);
      break;
    case 'locating':
      title = t('mobile:sos.location.locating');
      detail = null;
      Icon = null;
      break;
    case 'off':
      title = t('mobile:sos.location.off');
      detail = t('mobile:sos.location.withoutLocation');
      Icon = CircleAlert;
      break;
    case 'unavailable':
      title = t('mobile:sos.location.unavailable');
      detail = t('mobile:sos.location.withoutLocation');
      Icon = CircleAlert;
      break;
  }

  return (
    <View
      testID={`sos-location-${status.kind}`}
      accessible
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      className="w-full flex-row items-center gap-3 rounded-xl px-4 py-3.5"
      style={{ backgroundColor: tokens['sos-panel'] }}
    >
      {Icon ? (
        <Icon size={22} color={fg} strokeWidth={2} />
      ) : (
        <ActivityIndicator size="small" color={fg} />
      )}
      <View className="flex-1 gap-0.5">
        <Text variant="title-sm" className="text-start" style={{ color: fg }}>
          {title}
        </Text>
        {detail ? (
          <Text variant="body" className="text-start" style={{ color: fg }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {status.kind === 'found' ? <Check size={22} color={fg} strokeWidth={2} /> : null}
    </View>
  );
}
