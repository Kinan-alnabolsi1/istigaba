// Unit tab (S7 P5a, FR-021, design 09): unit card, availability radio cards, unit location card and
// the operations-map note.
// S7-G1 is open: there is no field read of the unit, so opening this screen sends no request. The
// availability and location shown are only what the server returned to a PATCH in this session;
// before that nothing is preselected and the unit card has no availability chip (owner Q9). The
// chip and the preselection on open are P5b. No map tile until a dev build with MapLibre.
// The unknown-state notice and every busy/failure state have no design (needs review).
import { toFormErrors } from '@istigaba/mobile-auth';
import { FormMessage, Info, Shield, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { auth } from '../../../lib/api';
import { useMessageText } from '../../../lib/messages';
import { AvailabilityPicker } from '../components/AvailabilityPicker';
import { UnitLocationCard } from '../components/UnitLocationCard';
import { useSetAvailability, useUnitState, useUpdateLocationNow } from '../hooks/useUnit';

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
    </View>
  );
}

export function UnitScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const unit = useUnitState();
  const availability = useSetAvailability();
  const location = useUpdateLocationNow();
  const availabilityError = availability.error
    ? (toFormErrors(availability.error, 'other').form ?? { key: 'errors:unknown_error' })
    : null;

  return (
    <View className="flex-1 bg-background">
      <AppBar title={t('mobile:unit.title')} />
      <ScrollView contentContainerClassName="gap-4 p-4">
        <UnitCard />
        <AvailabilityPicker
          confirmed={unit?.availability}
          pending={availability.pending}
          onChange={availability.set}
        />
        {!unit ? <FormMessage tone="info" message={t('mobile:unit.availabilityUnknown')} /> : null}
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
