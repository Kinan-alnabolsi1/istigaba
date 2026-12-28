// Incident location (design 03, 04, 05): address text, coordinates (Latin digits) and "Directions",
// which opens the system maps app (owner Q4). No map tile until a dev build with MapLibre (plan §7.4).
// Without coordinates there is no Directions button; without any location the card is not drawn.
import { Button, FormMessage, MapPin, Send, Text, useTokens } from '@istigaba/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { openDirections } from '../../../services/external-links';
import { textDirection } from '../../../lib/textDirection';
import type { MissionDetail } from '../api/missions.api';
import { formatCoordinates, presentText } from '../format';

export function LocationCard({ report }: { report: MissionDetail['report'] }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const [failed, setFailed] = useState(false);
  const address = presentText(report.location_text);
  const point = report.location ?? null;
  if (!address && !point) return null;

  const directions = async () => {
    if (!point) return;
    setFailed(false);
    setFailed(!(await openDirections(point)));
  };

  return (
    <View
      testID="mission-location-card"
      className="gap-3 rounded-lg border border-border bg-card p-4"
    >
      <View className="flex-row items-start gap-2">
        <MapPin size={20} color={tokens['danger-text']} strokeWidth={2} />
        <View className="flex-1 gap-0.5">
          {address ? (
            <Text
              variant="body"
              weight={700}
              className="text-start"
              style={{ writingDirection: textDirection(address) }}
            >
              {address}
            </Text>
          ) : null}
          {point ? (
            <Text
              variant="caption"
              className="text-start"
              style={{ color: tokens['text-secondary'], writingDirection: 'ltr' }}
            >
              {formatCoordinates(point)}
            </Text>
          ) : null}
        </View>
      </View>
      {point ? (
        <Button
          label={t('mobile:missions.detail.directions')}
          icon={Send}
          onPress={() => void directions()}
        />
      ) : null}
      {failed ? (
        <FormMessage tone="danger" message={t('mobile:missions.detail.directionsFailed')} />
      ) : null}
    </View>
  );
}
