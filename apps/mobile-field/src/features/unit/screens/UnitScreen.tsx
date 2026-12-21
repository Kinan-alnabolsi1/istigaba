// Unit tab (S7 P5a + TB-S7-2, FR-021, design 09): unit card with the availability chip, availability
// radio cards, unit location card and the operations-map note. The state comes from the read
// (getMyFieldUnit), refetched on foreground, tab focus and pull-to-refresh, and from PATCH answers.
// No map tile until a dev build with MapLibre. Loading, the read error, the no-unit notice (403) and
// every busy/failure state have no design (needs review).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Info, Shield, Text, useTokens } from '@istigaba/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { auth } from '../../../lib/api';
import { useMessageText } from '../../../lib/messages';
import { AvailabilityPicker } from '../components/AvailabilityPicker';
import { UnitAvailabilityChip } from '../components/UnitAvailabilityChip';
import { UnitLocationCard } from '../components/UnitLocationCard';
import {
  isNoUnit,
  useRefetchUnitOnFocus,
  useSetAvailability,
  useUnit,
  useUpdateLocationNow,
} from '../hooks/useUnit';

function UnitCard() {
  const tokens = useTokens();
  const unit = auth.useMe().data?.field_unit ?? null;
  if (!unit) return null;
  return (
    <View className="flex-row items-center gap-3 rounded-lg border border-border bg-card p-4">
      {/* Proposed in the plan: one generic icon until a unit type → icon list exists. */}
      <View className="h-12 w-12 items-center justify-center rounded-md bg-primary">
        <Shield size={24} color={tokens['primary-foreground']} strokeWidth={2} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text variant="body-lg" weight={700} className="text-start">
          {unit.name}
        </Text>
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {unit.unit_type}
        </Text>
      </View>
      <UnitAvailabilityChip />
    </View>
  );
}

export function UnitScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const read = useUnit();
  const unit = read.data;
  const availability = useSetAvailability();
  const location = useUpdateLocationNow();
  const [pulling, setPulling] = useState(false);
  useRefetchUnitOnFocus();

  const noUnit = !unit && isNoUnit(read.error);
  const readFailed = !unit && read.isError && !noUnit;
  const availabilityError = availability.error
    ? (toFormErrors(availability.error, 'other').form ?? { key: 'errors:unknown_error' })
    : null;

  const refresh = async () => {
    setPulling(true);
    try {
      await read.refetch();
    } finally {
      setPulling(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <AppBar title={t('mobile:unit.title')} />
      <ScrollView
        testID="unit-scroll"
        contentContainerClassName="gap-4 p-4"
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refresh()} />}
      >
        <UnitCard />
        {noUnit ? (
          <FormMessage tone="info" message={t('mobile:unit.noUnit')} />
        ) : (
          <>
            {read.isPending ? (
              <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
                {t('mobile:unit.loading')}
              </Text>
            ) : null}
            {readFailed ? (
              <View className="gap-3">
                <FormMessage
                  tone="danger"
                  title={t('mobile:unit.loadError')}
                  message={text(
                    toFormErrors(read.error, 'other').form ?? { key: 'errors:unknown_error' },
                  )}
                />
                <Button
                  variant="outline"
                  label={t('common:retry')}
                  onPress={() => void read.refetch()}
                />
              </View>
            ) : null}
            <AvailabilityPicker
              confirmed={unit?.availability}
              pending={availability.pending}
              locked={read.isPending}
              onChange={availability.set}
            />
            {availabilityError && !availability.pending ? (
              <FormMessage
                tone="danger"
                title={t('mobile:unit.availabilityFailed')}
                message={text(availabilityError)}
              />
            ) : null}
            <UnitLocationCard
              unit={unit}
              phase={location.phase}
              error={location.error}
              onUpdate={location.run}
            />
          </>
        )}
        <View className="flex-row items-start gap-2">
          <Info size={18} color={tokens['text-secondary']} strokeWidth={2} />
          <Text
            variant="caption"
            className="flex-1 text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:unit.mapNote')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
