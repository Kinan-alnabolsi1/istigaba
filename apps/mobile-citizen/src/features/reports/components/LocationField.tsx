// Current GPS point (FR-007, S3 decision 3: no map until an EAS dev build). Permission is explained in
// the app before the system prompt (Q2); when it is blocked, the report can still be sent.
import { Button, Crosshair, FormMessage, MapPin, Text, useTokens } from '@istigaba/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, View } from 'react-native';
import {
  getCurrentPosition,
  getLocationPermission,
  LocationError,
  requestLocationPermission,
  type GeoPoint,
} from '../../../services/location';

type Problem = 'denied' | 'unavailable' | null;

const LRM = '‎';

export function LocationField({
  value,
  onChange,
  error,
}: {
  value: GeoPoint | null;
  onChange: (point: GeoPoint | null) => void;
  error?: string | undefined;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  /** Shows the localized explanation; resolves true when the user chooses to continue. */
  const explain = () =>
    new Promise<boolean>((resolve) => {
      Alert.alert(t('mobile:permissions.location.title'), t('mobile:permissions.location.body'), [
        { text: t('mobile:permissions.notNow'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('mobile:permissions.continue'), onPress: () => resolve(true) },
      ]);
    });

  const attachCurrentLocation = async () => {
    setProblem(null);
    let permission = await getLocationPermission();
    if (permission === 'undetermined' || permission === 'denied') {
      if (!(await explain())) return;
      permission = await requestLocationPermission();
    }
    if (permission !== 'granted') {
      setProblem('denied');
      return;
    }
    setLocating(true);
    try {
      onChange(await getCurrentPosition());
    } catch (e) {
      setProblem(e instanceof LocationError && e.kind === 'denied' ? 'denied' : 'unavailable');
    } finally {
      setLocating(false);
    }
  };

  return (
    <View className="gap-1.5">
      <Text variant="label" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:reports.form.location')}
      </Text>
      <View className="gap-3 rounded-lg border border-border bg-card p-4">
        {value ? (
          <View className="flex-row items-center gap-3">
            <MapPin size={20} color={tokens['callout-success-fg']} strokeWidth={2} />
            <View className="flex-1">
              <Text variant="body" weight={600} className="text-start">
                {t('mobile:reports.form.locationAttached')}
              </Text>
              <Text
                variant="caption"
                className="text-start"
                style={{ color: tokens['text-secondary'] }}
              >
                {`${LRM}${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}`}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('mobile:reports.form.removeLocation')}
              onPress={() => onChange(null)}
              hitSlop={8}
              className="min-h-11 justify-center"
            >
              <Text variant="label" weight={600} style={{ color: tokens['danger-text'] }}>
                {t('mobile:reports.form.removeLocation')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Button
            variant="outline"
            icon={Crosshair}
            label={t('mobile:reports.form.myCurrentLocation')}
            onPress={() => void attachCurrentLocation()}
            loading={locating}
          />
        )}
        {locating ? (
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:reports.form.locating')}
          </Text>
        ) : null}
        {problem === 'denied' ? (
          <View className="gap-2">
            <FormMessage tone="info" message={t('mobile:permissions.location.denied')} />
            <Button
              variant="outline"
              label={t('mobile:permissions.openSettings')}
              onPress={() => void Linking.openSettings()}
            />
          </View>
        ) : null}
        {problem === 'unavailable' ? (
          <FormMessage tone="info" message={t('mobile:reports.form.locationUnavailable')} />
        ) : null}
        {error ? (
          <Text variant="caption" className="text-start" style={{ color: tokens['danger-text'] }}>
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
