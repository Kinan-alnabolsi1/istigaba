// "Location attached" + coordinates, or "No location" (owner decision 7, design 05; no design for
// the line itself, needs review). It reads only `CitizenReport.location`, the contract field for the
// coordinates sent with the report: an address (`location_text`) or a description never decides it.
// The list summary has no location field (gap S5-G3), so My reports and the home active-report
// card do not use it yet (Q4); they can once the contract adds one.
import { CircleAlert, MapPin, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { CitizenReport } from '../api/myReports.api';
import { formatPoint } from '../format';

export function LocationStatusLine({ location }: { location: CitizenReport['location'] }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const point = location ?? null;
  const title = point ? t('mobile:reports.location.attached') : t('mobile:reports.location.none');
  const coordinates = point ? formatPoint(point) : null;
  const Icon = point ? MapPin : CircleAlert;
  return (
    <View
      testID={point ? 'report-location-attached' : 'report-location-none'}
      accessible
      accessibilityLabel={coordinates ? `${title}. ${coordinates}` : title}
      className="flex-row items-center gap-1.5"
    >
      <Icon size={16} color={tokens['text-secondary']} strokeWidth={2} />
      <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {title}
      </Text>
      {coordinates ? (
        <Text
          variant="body"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {coordinates}
        </Text>
      ) : null}
    </View>
  );
}
