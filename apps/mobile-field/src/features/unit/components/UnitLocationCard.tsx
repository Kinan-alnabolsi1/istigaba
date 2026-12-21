// Unit location (design 09): "Unit location · updated 22:58", coordinates (Latin digits) and
// "Update location now". The time and coordinates come only from the server's FieldUnit (the read
// or a PATCH 200), never from the device fix, so a point is shown as sent only after the server
// confirmed it; a unit without a fix says "never" (TB-S7-2). No map tile until a dev build with
// MapLibre (plan §7.4). Permission, fix and send failures: no design.
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, Crosshair, FormMessage, Num, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { formatDay, formatTime, isSameDay } from '../../../lib/dates';
import { useMessageText } from '../../../lib/messages';
import { LocationError, openAppSettings } from '../../../services/location';
import type { FieldUnit } from '../api/unit.api';
import type { LocationPhase } from '../hooks/useUnit';

function LocationProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const text = useMessageText();
  if (error instanceof LocationError) {
    if (error.kind === 'denied') {
      return (
        <View className="gap-2">
          <FormMessage tone="info" message={t('mobile:unit.locationDenied')} />
          <Button variant="outline" label={t('common:retry')} onPress={onRetry} />
        </View>
      );
    }
    if (error.kind === 'blocked') {
      return (
        <View className="gap-2">
          <FormMessage tone="info" message={t('mobile:unit.locationBlocked')} />
          <Button
            variant="outline"
            label={t('mobile:permissions.openSettings')}
            onPress={() => void openAppSettings()}
          />
        </View>
      );
    }
    return (
      <FormMessage
        tone="info"
        message={t(
          error.kind === 'timeout'
            ? 'mobile:unit.locationTimeout'
            : 'mobile:unit.locationUnavailable',
        )}
      />
    );
  }
  const message = toFormErrors(error, 'other').form ?? { key: 'errors:unknown_error' };
  return (
    <FormMessage tone="danger" title={t('mobile:unit.locationFailed')} message={text(message)} />
  );
}

export function UnitLocationCard({
  unit,
  phase,
  error,
  onUpdate,
}: {
  unit: FieldUnit | undefined;
  phase: LocationPhase;
  error: unknown;
  onUpdate: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const point = unit?.location ?? null;
  const updatedAt = unit?.location_updated_at ?? null;
  const working = phase !== 'idle';

  const time = updatedAt
    ? isSameDay(new Date(updatedAt), new Date())
      ? formatTime(updatedAt, lang)
      : `${formatDay(updatedAt, lang)} ${formatTime(updatedAt, lang)}`
    : null;

  return (
    <View testID="unit-location-card" className="gap-3 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-start gap-2">
        <Crosshair size={20} color={tokens.foreground} strokeWidth={2} />
        <View className="flex-1 gap-0.5">
          <Text variant="body" weight={700} className="text-start">
            {time ? t('mobile:unit.locationUpdated', { time }) : t('mobile:unit.locationTitle')}
          </Text>
          {point ? (
            <Num className="text-start" style={{ color: tokens['text-secondary'] }}>
              {/* LRI … PDI keeps "lat, lng" LTR in Arabic (Android ignores writingDirection). Local:
                  missions already imports this feature, so importing its formatter would cycle. */}
              {`\u2066${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}\u2069`}
            </Num>
          ) : unit ? (
            // The server has no fix for this unit (no "never" before the read has answered).
            <Text
              variant="caption"
              className="text-start"
              style={{ color: tokens['text-secondary'] }}
            >
              {t('mobile:unit.locationNever')}
            </Text>
          ) : null}
        </View>
      </View>
      <Button
        variant="outline"
        icon={Crosshair}
        label={t('mobile:unit.updateLocation')}
        onPress={onUpdate}
        loading={working}
      />
      {working ? (
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {t(phase === 'locating' ? 'mobile:unit.locating' : 'mobile:unit.sendingLocation')}
        </Text>
      ) : null}
      {!working && error ? <LocationProblem error={error} onRetry={onUpdate} /> : null}
    </View>
  );
}
