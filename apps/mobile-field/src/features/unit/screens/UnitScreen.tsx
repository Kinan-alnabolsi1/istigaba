// Unit tab (S7 P1, owner Q1: the tab bar has Missions, Unit, Notifications, Account). Only the navy
// app bar and a short notice for now: availability and location arrive in P5a, and the unit's
// current state needs a field read from Track A (S7-G1). No request is sent from this screen yet.
// No design for this interim state (needs review); design 09 is the target of P5a/P5b.
import { FormMessage } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppBar } from '../../../components/AppBar';

export function UnitScreen() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 bg-background">
      <AppBar title={t('mobile:unit.title')} />
      <View className="p-4">
        <FormMessage tone="info" message={t('mobile:unit.notYet')} />
      </View>
    </View>
  );
}
