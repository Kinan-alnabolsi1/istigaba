// Location consent (D-15): the server clears the stored location when consent is revoked.
// While consent is on, ForegroundLocationUpdates sends the device location (FR-027, S3 T8).
import { toFormErrors } from '@istigaba/mobile-auth';
import { FormMessage, MapPin, SettingsRow, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Switch } from 'react-native';
import { auth } from '../../../lib/api';
import { useMessageText } from '../../../lib/messages';

export function LocationConsentRow({ value }: { value: boolean }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const consent = auth.useLocationConsent();
  const shown = consent.isPending && consent.variables !== undefined ? consent.variables : value;
  const label = t('mobile:profile.locationConsentTitle');
  const error = consent.error ? toFormErrors(consent.error, 'other').form : null;

  return (
    <SettingsRow
      icon={MapPin}
      title={label}
      subtitle={t('mobile:profile.locationConsentBody')}
      footer={error ? <FormMessage tone="danger" message={text(error)} /> : null}
      trailing={
        <Switch
          accessibilityLabel={label}
          accessibilityRole="switch"
          accessibilityState={{ checked: shown, disabled: consent.isPending }}
          testID="location-consent"
          value={shown}
          onValueChange={(next) => consent.mutate(next)}
          disabled={consent.isPending}
          // Same switch colours as the packages/ui SwitchRow (DESIGN_TOKENS.md toggle tokens).
          trackColor={{ false: tokens['toggle-off'], true: tokens['toggle-on'] }}
          thumbColor={tokens['text-on-chrome']}
        />
      }
    />
  );
}
